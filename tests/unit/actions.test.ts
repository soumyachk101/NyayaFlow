/**
 * [INPUT]: Exercises the action planner and simulated handoff with local domain records.
 * [OUTPUT]: Covers official channel routing, review gates, script accuracy and idempotent device receipts.
 * [POS]: Protects the action board's choices before review and after a case revision.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { planActions, simulateHandoff } from "@/lib/actions";
import { confirmReview, createCase, editCaseKind, type CaseRecord, type Transaction } from "@/lib/domain";

function draft(kind: CaseRecord["kind"]) { return createCase(kind, "test-catalog"); }
function ids(record: CaseRecord) { return planActions(record).actions.map(item => item.id); }
function payment(status: "pending" | "failed"): Transaction {
  const unknown = { value: null, refs: [], status: "unknown" } as const;
  return {
    id: "T1", currency: "INR", direction: { value: "outgoing", refs: [], status: "user_entered" },
    reference: { value: "0000123", refs: [], status: "user_entered" },
    status: { value: status, refs: [], status: "user_entered" },
    amountPaise: { value: 99001, refs: [], status: "user_entered" },
    occurredAt: { ...unknown, refs: [] }, recipientVpa: { ...unknown, refs: [] }, recipientAccountMasked: { ...unknown, refs: [] },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("local help actions", () => {
  it("offers immediate help before review on every route and keeps pure domestic assistance separate", () => {
    for (const kind of ["unknown", "mixed", "cyber_extortion", "digital_arrest", "domestic_crisis", "financial_fraud"] as const) {
      expect(planActions(draft(kind)).actions[0]).toMatchObject({ id: "CALL_112", href: "tel:112" });
    }
    expect(ids(draft("domestic_crisis"))).toEqual(["CALL_112", "OPEN_NCW"]);
    expect(ids(draft("mixed"))).toEqual(expect.arrayContaining(["OPEN_NCW", "CALL_1930", "CONTACT_OWN_BANK", "OPEN_NCRP"]));
    expect(ids(draft("unknown"))).toEqual(["CALL_112"]);
    expect(planActions(draft("domestic_crisis")).callScript).toBe("");
  });

  it("routes unpaid extortion to NCRP and local police, and a pending debit to the bank as well", () => {
    const record = draft("cyber_extortion");
    expect(ids(record)).toEqual(["CALL_112", "OPEN_NCRP"]);
    expect(ids({ ...record, transactions: [payment("failed")] })).not.toContain("CALL_1930");
    const pending = { ...record, extractionMode: "replay" as const, transactions: [payment("pending")] };
    expect(planActions(pending).callScript).not.toContain("0000123");
    const plan = planActions(confirmReview(pending));
    expect(plan.actions.find(item => item.id === "CALL_1930")?.href).toBe("tel:1930");
    expect(plan.callScript).toContain("0000123");
    expect(plan.callScript).toContain("INR 990.01");
    expect(plan.callScript).toContain("pending");
    expect(plan.callScript).toContain("REPLAY");
  });

  it("uses fixed destinations even with an untrusted URL in a reported signal", () => {
    const record = draft("mixed");
    record.signals = [{ code: "physical_danger", refs: [], description: "https://example.invalid/report" }];
    expect(planActions(record).actions.flatMap(action => action.href ? [action.href] : [])).toEqual([
      "tel:112", "https://ncwapps.nic.in/", "tel:1930", "https://cybercrime.gov.in/",
    ]);
    expect(planActions(record).actions[0].id).toBe("CALL_112");
  });

  it("reuses the first local receipt per case, revision and action without contacting anyone", () => {
    const network = vi.fn(() => { throw new Error("Unexpected network call"); });
    vi.stubGlobal("fetch", network);
    const record = confirmReview(draft("digital_arrest"));
    const first = simulateHandoff(record, "CALL_1930");
    expect(first).toEqual({ id: expect.stringMatching(/^SIM-/), status: "simulated",
      caseRevision: record.revision, createdAt: expect.stringMatching(/^\d{4}-/) });
    expect(simulateHandoff(structuredClone(record), "CALL_1930")).toEqual(first);
    expect(simulateHandoff(record, "CONTACT_OWN_BANK").id).not.toBe(first.id);
    expect(simulateHandoff(confirmReview(draft("digital_arrest")), "CALL_1930").id).not.toBe(first.id);
    const changed = editCaseKind(record, "financial_fraud");
    expect(() => simulateHandoff(changed, "CALL_1930")).toThrow(/review/i);
    expect(simulateHandoff(confirmReview(changed), "CALL_1930").id).not.toBe(first.id);
    expect(() => simulateHandoff(record, "https://example.invalid/")).toThrow(/unavailable/i);
    expect(() => simulateHandoff({ ...record, conflicts: ["unresolved reference"] }, "CALL_1930")).toThrow(/review/i);
    expect(network).not.toHaveBeenCalled();
  });
});
