/**
 * [INPUT]: Reads a reviewed case revision, selected original Files, custody events and the current legal catalog.
 * [OUTPUT]: Exports buildPacket and ExportPacket with local artifacts and PDF preview text.
 * [POS]: Binds archive members to capture digests before returning any download to the workspace.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { strToU8, zipSync } from "fflate";
import { hasCurrentReview, hasDomesticSupport, hasFinancialHelp } from "@/lib/actions";
import { CaseRecordSchema, confirmedOutgoingPaise, type CaseRecord } from "@/lib/domain";
import { buildManifest, recordExport, sha256, type CustodyEvent } from "@/lib/evidence";
import { CATALOG_VERSION, evaluateLegal } from "@/lib/legal";
import { bankAid, complaint, domesticComplaint } from "./drafts";

export type ExportPacket = {
  caseJson: Blob;
  bankJson: Blob | null;
  complaintPdf: Blob;
  complaintPreview: string;
  evidenceZip: Blob;
  manifestJson: Blob;
  domesticDraft: Blob | null;
  domesticPreview: string | null;
};

function jsonBlob(value: unknown): Blob {
  return new Blob([JSON.stringify(value, null, 2) + "\n"], { type: "application/json" });
}

export async function buildPacket(
  record: CaseRecord, originals: ReadonlyMap<string, File>, selectedIds: readonly string[], events: readonly CustodyEvent[],
): Promise<ExportPacket> {
  if (!hasCurrentReview(record)) throw new Error("Review the current case revision before preparing downloads.");
  if (record.catalogVersion !== CATALOG_VERSION) throw new Error("The legal catalog changed. Review the case with the current catalog.");
  const current = CaseRecordSchema.parse(record);
  const legalCandidates = evaluateLegal(current);
  const total = confirmedOutgoingPaise(current);
  const selection = [...selectedIds];
  const manifest = buildManifest(current, selection, [...events, recordExport(selection)]);
  const members: Record<string, Uint8Array> = {};
  for (const entry of manifest.entries) {
    const original = originals.get(entry.id);
    if (!original) throw new Error(`Selected original ${entry.id} is missing.`);
    if (original.size !== entry.size) throw new Error(`Selected original ${entry.id} has a different size.`);
    const bytes = await original.arrayBuffer();
    if (bytes.byteLength !== entry.size || await sha256(new Blob([bytes])) !== entry.sha256) {
      throw new Error(`Selected original ${entry.id} does not match its captured digest.`);
    }
    members[entry.path] = new Uint8Array(bytes);
  }

  const reviewedRecord = { ...current };
  // Superseded field values belong to the in-memory edit history.
  delete reviewedRecord.revisionHistory;
  const caseJson = jsonBlob({
    ...reviewedRecord, modeLabel: current.extractionMode.toUpperCase(), status: "draft_not_submitted",
    confirmedOutgoingPaise: total, selectedEvidenceIds: selection, legalCandidates,
  });
  const manifestJson = jsonBlob(manifest);
  const bankJson = hasFinancialHelp(current) ? jsonBlob(bankAid(current, total, selection)) : null;
  const { pdf: complaintPdf, preview: complaintPreview } = await complaint(current, manifest, legalCandidates, total);
  const domestic = hasDomesticSupport(current) ? await domesticComplaint(current, manifest) : null;

  members["README.txt"] = strToU8([
    "NyayaFlow local draft package", `Local case ${current.caseId}, revision ${current.revision}, ${current.extractionMode.toUpperCase()}`,
    "This package has not been submitted. You choose whether to share it.",
    "case.json contains the reviewed facts, original-language text, evidence metadata and possible legal provisions.",
    "Only the selected original files are in evidence/. Derived files have their own digest and parent ID.",
    "To verify, open the local verifier and choose this ZIP, or choose evidence-manifest.json and the listed files.",
    "A matching SHA-256 digest shows the bytes agree with the supplied manifest. It cannot establish authorship, authenticity, completeness or reliable time.",
    "Custody times come from the unverified device clock. An export event records local package preparation.",
  ].join("\n") + "\n");
  members["case.json"] = new Uint8Array(await caseJson.arrayBuffer());
  members["complaint-draft.pdf"] = new Uint8Array(await complaintPdf.arrayBuffer());
  members["evidence-manifest.json"] = new Uint8Array(await manifestJson.arrayBuffer());
  if (bankJson) members["bank-handoff.json"] = new Uint8Array(await bankJson.arrayBuffer());
  // STORE keeps even highly repetitive originals within the independent verifier's expansion limits.
  const bytes = zipSync(members, { level: 0 });
  if (record.revision !== current.revision || !hasCurrentReview(record) || record.catalogVersion !== CATALOG_VERSION) {
    throw new Error("The case changed during preparation. Review the current revision again.");
  }
  return {
    caseJson, bankJson, complaintPdf, complaintPreview, manifestJson,
    domesticDraft: domestic?.pdf ?? null, domesticPreview: domestic?.preview ?? null,
    evidenceZip: new Blob([new Uint8Array(bytes)], { type: "application/zip" }),
  };
}
