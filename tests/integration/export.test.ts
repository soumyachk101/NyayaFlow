/**
 * [INPUT]: Builds packets from synthetic reviewed cases, local originals and capture events.
 * [OUTPUT]: Covers reviewed bank and reporting details in downloaded JSON and PDFs, pagination, ZIP integrity and stale review.
 * [POS]: Exercises the public packet builder with the domain, current legal catalog and independent verifier.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { strFromU8, unzipSync } from "fflate";
import { PDFDocument, PDFPage } from "pdf-lib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmReview, createCase, editCaseKind, setReportingDetail, type Fact, type Transaction } from "@/lib/domain";
import { captureEvidence, recordCapture, recordReview, verifyZip } from "@/lib/evidence";
import { buildPacket } from "@/lib/exports";
import { CATALOG_VERSION, evaluateLegal } from "@/lib/legal";

const note = "मुझे धमकी मिली।";
const source = { evidenceId: "E1", locator: "text:lines 1-1", excerpt: note };
const bankSource = { evidenceId: "E1", locator: "text:lines 2-2", excerpt: "Demo Bank" };
function fact<T>(value: T): Fact<T> { return { value, status: "user_confirmed", refs: [source] }; }
function unknown<T>(): Fact<T> { return { value: null, status: "unknown", refs: [] }; }

function transfer(id: string, direction: "outgoing" | "incoming", status: "success" | "pending"): Transaction {
  return {
    id, currency: "INR", amountPaise: fact(status === "pending" ? 12345 : 54321),
    reference: fact("00012345000" + id.slice(1)), direction: fact(direction), status: fact(status),
    occurredAt: unknown(), recipientVpa: unknown(), recipientAccountMasked: unknown(),
  };
}

async function sample() {
  const selected = new File([note + "\nDemo Bank"], "note.txt", { type: "text/plain" });
  const omitted = new File(["original outside the selection"], "private.txt", { type: "text/plain" });
  const evidence = await Promise.all([captureEvidence("E1", selected), captureEvidence("E2", omitted)]);
  const record = confirmReview({
    ...createCase("digital_arrest", CATALOG_VERSION), evidence, extractionMode: "replay",
    transactions: [
      { ...transfer("T1", "outgoing", "success"), displayedBank: { value: "Demo Bank", refs: [bankSource], status: "extracted" } },
      transfer("T2", "outgoing", "pending"), transfer("T3", "incoming", "success"),
    ],
    events: [
      { id: "A", description: fact(note), occurredAt: unknown<string>() },
      { id: "B", description: fact("Someone demanded money."), occurredAt: fact("2026-11-25T10:20:00+05:30") },
    ], missing: ["Identity of the person who called"],
  });
  return {
    record, selected, originals: new Map([["E1", selected], ["E2", omitted]]),
    events: [...evidence.map(recordCapture), recordReview(["E1", "E2"])],
  };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("local download packet", () => {
  it("preserves reviewed facts, statuses and exact selected bytes in a verifiable offline packet", async () => {
    const network = vi.fn(() => { throw new Error("Unexpected network call"); });
    vi.stubGlobal("fetch", network);
    const { record, originals, selected, events } = await sample();
    const packet = await buildPacket(record, originals, ["E1"], events);
    expect(packet.domesticDraft).toBeNull();
    const reviewed = JSON.parse(await packet.caseJson.text());
    expect(reviewed).toMatchObject({
      caseId: record.caseId, revision: record.revision, reviewComplete: true, modeLabel: "REPLAY",
      legalCandidates: evaluateLegal(record), catalogVersion: CATALOG_VERSION, confirmedOutgoingPaise: 54321,
    });
    expect(reviewed.events[0].description).toEqual(fact(note));
    const bank = JSON.parse(await packet.bankJson!.text());
    expect(bank).toMatchObject({ schemaVersion: "nyayaflow.bank-handoff.v1", status: "draft_not_submitted",
      caseId: record.caseId, revision: record.revision, officialChannel: "1930", modeLabel: "REPLAY",
      confirmedOutgoingPaise: 54321, safeContact: null, originatingBank: null, paymentMethod: null });
    expect(bank.transactions).toHaveLength(2);
    expect(reviewed.transactions[0].displayedBank).toEqual({ value: "Demo Bank", status: "user_confirmed", refs: [bankSource] });
    expect(bank.transactions[0]).toMatchObject({
      reference: "000123450001", displayedBank: "Demo Bank",
      provenance: { displayedBank: { status: "user_confirmed", refs: [bankSource] } },
    });
    expect(bank.transactions[1]).toMatchObject({
      reference: "000123450002", amountPaise: 12345, status: "pending", occurredAt: null, displayedBank: null,
      provenance: { reference: { status: "user_confirmed", refs: [source] } },
    });
    expect(bank.reportedFacts.map((event: { id: string }) => event.id)).toEqual(["B", "A"]);
    expect(bank.missingFields).toContain("T2.occurredAt");
    expect(bank.evidenceRefs).toContainEqual({ id: "E2", sha256: record.evidence[1].sha256, attached: false });
    const archive = unzipSync(new Uint8Array(await packet.evidenceZip.arrayBuffer()));
    expect(Object.keys(archive).sort()).toEqual([
      "README.txt", "bank-handoff.json", "case.json", "complaint-draft.pdf", "evidence-manifest.json", "evidence/E1.txt",
    ]);
    expect(archive["evidence/E1.txt"]).toEqual(new Uint8Array(await selected.arrayBuffer()));
    expect(strFromU8(archive["evidence-manifest.json"])).toEqual(await packet.manifestJson.text());
    expect(strFromU8(archive["case.json"])).toEqual(await packet.caseJson.text());
    const manifest = JSON.parse(await packet.manifestJson.text());
    expect(manifest.entries).toHaveLength(1);
    expect(manifest.events.at(-1)).toMatchObject({ action: "export", evidenceIds: ["E1"], timeSource: "device_unverified" });
    expect((await verifyZip(packet.evidenceZip)).items).toMatchObject([{ path: "evidence/E1.txt", status: "match" }]);
    expect(network).not.toHaveBeenCalled();
  });

  it("exports the user-confirmed originating bank separately from the displayed bank and requires fresh review", async () => {
    const { record, originals, events } = await sample();
    const bankEdited = setReportingDetail(record, "originatingBank", "My Sending Bank");
    await expect(buildPacket(bankEdited, originals, [], events)).rejects.toThrow(/review/i);
    const methodEdited = setReportingDetail(bankEdited, "paymentMethod", "UPI");
    const reviewed = confirmReview(setReportingDetail(methodEdited, "safeContact", "Written replies only"));
    const drawText = vi.spyOn(PDFPage.prototype, "drawText");
    const packet = await buildPacket(reviewed, originals, [], events);
    const handoff = JSON.parse(await packet.bankJson!.text());
    expect(handoff).toMatchObject({ originatingBank: "My Sending Bank", paymentMethod: "UPI", safeContact: "Written replies only" });
    expect(handoff.transactions[0].displayedBank).toBe("Demo Bank");
    for (const field of ["Originating bank", "Payment method", "Safe contact (optional)"]) expect(handoff.missingFields).not.toContain(field);
    const text = drawText.mock.calls.map(([line]) => line).join(" ");
    for (const value of ["My Sending Bank", "UPI", "Written replies only", "Demo Bank", "Signature: ___", "Date: ___"]) {
      expect(text).toContain(value);
    }
  });

  it("fails closed on stale review or catalog, untrusted fields, bad selection, or replaced originals", async () => {
    const { record, originals, selected, events } = await sample();
    await expect(buildPacket(editCaseKind(record, "mixed"), originals, [], events)).rejects.toThrow(/review/i);
    await expect(buildPacket({ ...record, catalogVersion: "retired" }, originals, [], events)).rejects.toThrow(/catalog/i);
    const forged = { ...record, legalCandidates: [{ ruleId: "injected" }] };
    await expect(buildPacket(forged, originals, [], events)).rejects.toThrow();
    const unreviewed = structuredClone(record);
    unreviewed.events[0].description.status = "extracted";
    await expect(buildPacket(unreviewed, originals, [], events)).rejects.toThrow(/review/i);
    const unreviewedBank = structuredClone(record);
    unreviewedBank.transactions[0].displayedBank!.status = "extracted";
    await expect(buildPacket(unreviewedBank, originals, [], events)).rejects.toThrow(/review/i);
    await expect(buildPacket(record, originals, ["E3"], events)).rejects.toThrow();
    await expect(buildPacket(record, originals, ["E1", "E1"], events)).rejects.toThrow();
    await expect(buildPacket(record, new Map(), ["E1"], events)).rejects.toThrow(/missing/i);
    const swapped = new File([new Uint8Array(selected.size)], selected.name, { type: selected.type });
    await expect(buildPacket(record, new Map([["E1", swapped]]), ["E1"], events)).rejects.toThrow(/digest/i);
  });

  it("renders paginated complaint pages and a separate optional domestic draft with no originals required", async () => {
    const getText = vi.spyOn(PDFPage.prototype, "drawText");
    const record = confirmReview({
      ...createCase("domestic_crisis", CATALOG_VERSION),
      reportingDetails: { safeContact: "Please write only", relationship: "Live-in partner",
        reportedConduct: "My partner kept my wages.", requestedRelief: "Help accessing my earnings." },
      events: Array.from({ length: 35 }, (_, i) => ({
        id: "A" + i, description: { value: `Statement ${i}. ${note}`, status: "user_entered" as const, refs: [] },
        occurredAt: unknown<string>(),
      })),
    });
    const packet = await buildPacket(record, new Map(), [], []);
    expect(packet.bankJson).toBeNull();
    const pdf = await PDFDocument.load(await packet.complaintPdf.arrayBuffer());
    expect(pdf.getTitle()).toBe("Draft complaint / request for recording information under applicable law");
    expect(pdf.getPageCount()).toBeGreaterThan(1);
    const domestic = await PDFDocument.load(await packet.domesticDraft!.arrayBuffer());
    expect(domestic.getTitle()).toContain("Domestic support");
    const text = getText.mock.calls.map(([line]) => line).join(" ");
    for (const expected of ["I report the following", "[see case.json]", "Zero FIR", "within three days",
      "safe contact preference", "Page 2 of", "NOT SUBMITTED"]) expect(text).toContain(expected);
    const domesticStart = text.indexOf("Domestic support / NCW complaint draft");
    expect(domesticStart).toBeGreaterThan(0);
    for (const expected of ["Please write only", "Live-in partner", "My partner kept my wages.",
      "Help accessing my earnings.", "Signature (optional): ___", "Date: ___"]) {
      expect(text.slice(domesticStart)).toContain(expected);
    }
    const policeText = text.slice(0, domesticStart);
    expect(policeText).toContain("Please write only");
    expect(packet.complaintPreview).toContain("BNSS 173(1)(ii)");
    expect(packet.complaintPreview).toContain("Official source checked");
    expect(packet.domesticPreview).not.toContain("BNSS 173");
    expect(policeText).not.toContain("Help accessing my earnings.");
    expect((await verifyZip(packet.evidenceZip)).items).toEqual([]);
  });
});
