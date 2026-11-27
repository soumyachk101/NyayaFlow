/**
 * [INPUT]: Synthetic provider values, local evidence and the public domain API.
 * [OUTPUT]: Regression cases for extraction, bank attribution, local reporting details, revisions and confirmed payment totals.
 * [POS]: Exercises review through the same functions used by the workspace and adapters.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { describe, expect, it } from "vitest";
import {
  applyExtraction, CaseRecordSchema, confirmedOutgoingPaise, confirmReview, createCase, editEventFact,
  editTransactionFact, providerJsonSchema, resolveTransactionConflict, setLegalFacts, setReportingDetail, validateExtraction,
  type CaseRecord, type Evidence, type Ref,
} from "@/lib/domain";

const ids = ["E1", "E2"];
const evidence: Evidence[] = ids.map(id => ({
  id, filename: id + ".png", mime: "image/png", size: 12, sha256: "a".repeat(64),
  capturedAt: "2026-11-25T12:00:00Z", timeSource: "device_unverified", sourceKind: "image",
}));

function fact<T>(value: T | null, evidenceId = "E1"): { value: T | null; refs: Ref[] } {
  return { value, refs: value === null ? [] : [{ evidenceId, locator: "image:whole", excerpt: String(value) }] };
}

function payment(source = "E1", reference: string | null = "00091") {
  return {
    currency: "INR", amountPaise: fact(2500, source), reference: fact(reference, source),
    recipientVpa: fact("001@demo", source), recipientAccountMasked: fact<string>(null),
    occurredAt: fact("2026-11-25 09:21 IST", source), status: fact("success", source), direction: fact("outgoing", source),
  };
}

function raw(...transactions: ReturnType<typeof payment>[]) {
  return {
    kind: "financial_fraud", transactions,
    events: [{ description: fact("A payment was reported."), occurredAt: { ...fact<string>(null), note: "Around noon" } }],
    signals: [], missing: [], conflicts: [],
  };
}

function emptyCase(): CaseRecord {
  return { ...createCase("unknown", "catalog-1"), evidence };
}

function extract(...payments: ReturnType<typeof payment>[]) {
  return applyExtraction(emptyCase(), validateExtraction(raw(...payments), ids), "replay");
}

describe("provider extraction", () => {
  it("assigns local IDs and provenance, preserves identifiers and leaves partial times unknown", () => {
    const data = validateExtraction(raw(payment()), ids);
    expect(data.kind).toBe("financial_fraud");
    expect(data.events[0].id).toBeTruthy();
    expect(data.events[0].occurredAt).toEqual({ value: null, refs: [], status: "unknown", note: "Around noon" });
    expect(data.transactions[0]).toMatchObject({
      reference: { value: "00091", status: "extracted" }, recipientVpa: { value: "001@demo" },
      recipientAccountMasked: { value: null, refs: [], status: "unknown" },
      occurredAt: { value: "2026-11-25T09:21+05:30" },
    });
    expect(Object.keys(providerJsonSchema.properties as object).sort()).toEqual(
      ["conflicts", "events", "kind", "missing", "signals", "transactions"],
    );
  });

  it("rejects invented provider fields at every level", () => {
    const row = payment();
    for (const invalid of [
      { ...raw(), legalFacts: [] }, { ...raw(), actions: [] }, { ...raw(), reviewComplete: true },
      { ...raw(), reportingDetails: { safeContact: "Contact preference" } },
      { ...raw(), events: [{ ...raw().events[0], id: "event-88" }] },
      { ...raw(), transactions: [{ ...row, legalCandidate: "made-up" }] },
      { ...raw(), transactions: [{ ...row, originatingBank: fact("My bank") }] },
      { ...raw(), transactions: [{ ...row, amountPaise: { ...row.amountPaise, status: "user_confirmed" } }] },
    ]) expect(() => validateExtraction(invalid, ids)).toThrow("Invalid extraction.");
  });

  it("accepts an omitted displayed bank and requires selected evidence for a supplied bank", () => {
    expect(validateExtraction(raw(payment()), ids).transactions[0].displayedBank).toBeUndefined();
    for (const displayedBank of [
      { value: "Demo Bank", refs: [] }, { value: null, refs: fact("Demo Bank").refs },
      fact("Demo Bank", "E3"), { ...fact("Demo Bank"), status: "user_confirmed" },
    ]) expect(() => validateExtraction({ ...raw(), transactions: [{ ...payment(), displayedBank }] }, ids)).toThrow();
  });

  it("requires selected sources for known values and no sources for unknown values", () => {
    const row = payment();
    for (const amountPaise of [
      { value: 2500, refs: [] }, { value: null, refs: row.amountPaise.refs }, fact(2500, "unselected"),
      { value: 2500, refs: [{ ...row.amountPaise.refs[0], locator: "" }] },
    ]) expect(() => validateExtraction(raw({ ...row, amountPaise }), ids)).toThrow();
    const signal = { code: "payment_demand", description: "Payment requested.", refs: fact("Demand", "E3").refs };
    expect(() => validateExtraction({ ...raw(), signals: [signal] }, ids)).toThrow();
    expect(() => validateExtraction(raw(), ["E1", "E1"])).toThrow();
  });

  it.each([-1, 0.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, "2500"])("rejects invalid paise %s", value => {
    expect(() => validateExtraction({ ...raw(), transactions: [{ ...payment(), amountPaise: fact(value) }] }, ids)).toThrow();
  });

  it("accepts zero and the largest safe integer, and rejects unsafe dates or identifiers", () => {
    for (const amount of [0, Number.MAX_SAFE_INTEGER]) {
      expect(validateExtraction(raw({ ...payment(), amountPaise: fact(amount) }), ids).transactions[0].amountPaise.value).toBe(amount);
    }
    for (const occurredAt of ["09:21", "2026-02-29", "2026-11-25T09:21"]) {
      expect(() => validateExtraction(raw({ ...payment(), occurredAt: fact(occurredAt) }), ids)).toThrow();
    }
    expect(() => validateExtraction(raw({ ...payment(), reference: fact("00\u200b91") }), ids)).toThrow();
  });

  it("enforces the provider row, reference and excerpt limits before merging", () => {
    const row = payment();
    const ref = row.amountPaise.refs[0];
    expect(() => validateExtraction(raw(...Array.from({ length: 31 }, () => row)), ids)).toThrow();
    expect(() => validateExtraction(raw({ ...row, amountPaise: { value: 2500, refs: Array.from({ length: 9 }, () => ref) } }), ids)).toThrow();
    expect(() => validateExtraction(raw({ ...row, amountPaise: { value: 2500, refs: [{ ...ref, excerpt: "x".repeat(301) }] } }), ids)).toThrow();
  });
});

describe("payment review", () => {
  it("merges bank evidence, archives a correction and never infers an originating bank", () => {
    const first = { ...payment(), displayedBank: fact("Demo Bank") };
    const second = { ...payment("E2"), displayedBank: fact("Demo Bank", "E2") };
    const reviewed = confirmReview(extract(first, second));
    const bank = reviewed.transactions[0].displayedBank;
    expect(bank).toEqual({ value: "Demo Bank", status: "user_confirmed", refs: [...first.displayedBank.refs, ...second.displayedBank.refs] });
    expect(reviewed.reportingDetails).toBeUndefined();
    const edited = editTransactionFact(reviewed, reviewed.transactions[0].id, "displayedBank", "Receipt Bank");
    expect(edited.reviewComplete).toBe(false);
    expect(edited.transactions[0].displayedBank).toEqual({ value: "Receipt Bank", refs: [], status: "user_entered" });
    expect(edited.revisionHistory).toContainEqual({
      revision: edited.revision, collection: "transactions", id: reviewed.transactions[0].id, field: "displayedBank", previous: bank,
    });
    const alternative = { ...second, displayedBank: fact("Receipt Bank", "E2") };
    const disputed = extract(first, alternative);
    expect(confirmReview(disputed).reviewComplete).toBe(false);
    const resolved = resolveTransactionConflict(disputed, "00091", disputed.transactions[1].id);
    expect(confirmReview(resolved).transactions[0].displayedBank).toEqual({
      ...fact("Receipt Bank", "E2"), status: "user_confirmed",
    });
  });

  it("combines corroborating sources once and counts only confirmed, unique successful outgoing transfers", () => {
    const record = extract(payment(), payment("E2"), payment("E1", "91"),
      { ...payment("E1", "pending"), status: fact("pending") }, { ...payment("E1", "failed"), status: fact("failed") },
      { ...payment("E1", "unknown"), status: fact<string>(null) },
      { ...payment("E1", "incoming"), direction: fact("incoming") }, payment("E1", null), payment("E2", null));
    expect(record.transactions).toHaveLength(8);
    expect(record.transactions[0].amountPaise.refs.map(ref => ref.evidenceId)).toEqual(ids);
    expect(confirmedOutgoingPaise(record)).toBe(0);
    const reviewed = confirmReview(record);
    expect(confirmedOutgoingPaise(reviewed)).toBe(5000);
    expect(confirmReview(reviewed)).toBe(reviewed);
  });

  it("keeps disputed values visible and preserves the rejected alternative in history", () => {
    const other = { ...payment("E2"), amountPaise: fact(3000, "E2"), status: fact<string>(null) };
    const record = extract(payment(), other);
    const [first, second] = record.transactions;
    expect(record.transactions).toHaveLength(2);
    expect(first.amountPaise.status).toBe("conflict");
    expect(second.amountPaise.status).toBe("conflict");
    expect(confirmReview(record).reviewComplete).toBe(false);
    expect(second.status).toEqual({ value: null, status: "unknown", refs: [] });
    const resolved = resolveTransactionConflict(record, "00091", second.id);
    expect(resolved.conflicts).toEqual([]);
    expect(resolved.transactions[0].reference.refs.map(ref => ref.evidenceId)).toEqual(ids);
    expect(resolved.transactions[0].amountPaise.refs).toEqual(other.amountPaise.refs);
    expect(resolved.revisionHistory).toContainEqual({
      revision: resolved.revision, collection: "transactions", id: first.id, field: "amountPaise", previous: first.amountPaise,
    });
    expect(confirmedOutgoingPaise(confirmReview(resolved))).toBe(0);
    const keepFirst = resolveTransactionConflict(record, "00091", first.id);
    expect(confirmedOutgoingPaise(confirmReview(keepFirst))).toBe(2500);
  });

  it("reconciles independently added rows and surfaces a status discrepancy before confirmation", () => {
    const first = extract(payment());
    const second = extract({ ...payment("E2"), status: fact("pending", "E2") }).transactions[0];
    const direct = { ...first, transactions: [...first.transactions, { ...second, id: "another-row" }] };
    const blocked = confirmReview(direct);
    expect(blocked.reviewComplete).toBe(false);
    expect(blocked.transactions.map(row => row.status.status)).toEqual(["conflict", "conflict"]);
    expect(blocked.conflicts).toHaveLength(1);
    const updated = editTransactionFact(blocked, first.transactions[0].id, "reference", "different");
    expect(updated.conflicts).toEqual([]);
    expect(confirmedOutgoingPaise(confirmReview(updated))).toBe(2500);
  });

  it("archives original evidence, invalidates review on edits and distinguishes a user report from a sourced correction", () => {
    const record = confirmReview(extract(payment()));
    const original = record.transactions[0];
    const edited = editTransactionFact(record, original.id, "amountPaise", 4900);
    expect(edited.reviewComplete).toBe(false);
    expect(edited.transactions[0].amountPaise).toEqual({ value: 4900, status: "user_entered", refs: [] });
    expect(edited.revisionHistory).toContainEqual({
      revision: edited.revision, collection: "transactions", id: original.id, field: "amountPaise", previous: original.amountPaise,
    });
    expect(confirmedOutgoingPaise(edited)).toBe(0);
    expect(confirmedOutgoingPaise(confirmReview(edited))).toBe(4900);
    expect(confirmedOutgoingPaise(record)).toBe(2500);
    const event = record.events[0];
    const description = fact("A second account reports a payment.", "E2");
    const changed = editEventFact(record, event.id, "description", description.value, description.refs);
    expect(changed.events[0].description).toEqual({ ...description, status: "user_confirmed" });
    expect(changed.revisionHistory).toContainEqual({
      revision: changed.revision, collection: "events", id: event.id, field: "description", previous: event.description,
    });
    expect(() => editEventFact(record, event.id, "description", "Correction", fact("Correction", "E3").refs)).toThrow();
    expect(() => editTransactionFact(record, original.id, "amountPaise", 0.5)).toThrow();
  });

  it("rejects forged review provenance, duplicate IDs and evidence outside the receiving case", () => {
    const data = validateExtraction(raw(payment()), ids);
    const row = data.transactions[0];
    const entered = { ...row, amountPaise: { value: 2500, status: "user_entered" as const, refs: [] } };
    expect(() => applyExtraction(emptyCase(), { ...data, transactions: [entered] }, "live")).toThrow();
    expect(() => applyExtraction(emptyCase(), { ...data, transactions: [row, row] }, "replay")).toThrow();
    expect(() => applyExtraction(createCase("unknown", "catalog-1"), data, "live")).toThrow();
  });

  it("refuses an imprecise aggregate even when both transfers fit in integer paise", () => {
    const record = extract({ ...payment(), amountPaise: fact(Number.MAX_SAFE_INTEGER) }, payment("E1", "91"));
    expect(() => confirmedOutgoingPaise(confirmReview(record))).toThrow(RangeError);
  });
});

describe("local reporting details", () => {
  it("invalidates review on entry, correction and removal and keeps private details out of the provider contract", () => {
    const reviewed = confirmReview(extract(payment()));
    const entered = setReportingDetail(reviewed, "safeContact", "  Written replies only  ");
    expect(entered).toMatchObject({ revision: reviewed.revision + 1, reviewComplete: false, reportingDetails: { safeContact: "Written replies only" } });
    const corrected = setReportingDetail(confirmReview(entered), "safeContact", "No calls");
    expect(corrected.reviewComplete).toBe(false);
    const reapplied = applyExtraction(corrected, validateExtraction(raw(payment()), ids), "live");
    expect(reapplied.reportingDetails).toEqual({ safeContact: "No calls" });
    const cleared = setReportingDetail(confirmReview(reapplied), "safeContact", null);
    expect(cleared.reviewComplete).toBe(false);
    expect(cleared.reportingDetails).toBeUndefined();
    const schema = JSON.stringify(providerJsonSchema);
    for (const key of ["reportingDetails", "safeContact", "originatingBank", "paymentMethod", "relationship", "reportedConduct", "requestedRelief"]) {
      expect(schema).not.toContain(`"${key}"`);
    }
  });
});

describe("incident-linked legal facts", () => {
  it("retains conduct IDs, explicit dates and confirmed reports, and archives them on a new extraction", () => {
    const record = confirmReview(extract(payment()));
    const sourced = { elementId: "demand", conductId: "call-1", date: "2026-11-25", refs: fact("Demand").refs, confirmed: false };
    const report = { elementId: "demand", conductId: "call-2", date: null, refs: [], confirmed: true };
    const changed = setLegalFacts(record, [sourced, report]);
    expect(changed.legalFacts).toEqual([sourced, report]);
    expect(changed.reviewComplete).toBe(false);
    expect(() => setLegalFacts(record, [{ ...sourced, refs: [] }])).toThrow();
    expect(() => setLegalFacts(record, [{ ...sourced, refs: fact("Demand", "E3").refs }])).toThrow();
    const replacement = applyExtraction(changed, validateExtraction({ ...raw(), events: [] }, ids), "live");
    expect(replacement.legalFacts).toBeUndefined();
    expect(replacement.revisionHistory).toContainEqual({
      revision: replacement.revision, collection: "legalFacts", previous: [sourced, report],
    });
    expect(CaseRecordSchema.safeParse({ ...replacement, evidence: [] }).success).toBe(false);
  });
});
