/**
 * [INPUT]: Uses evidence limits, capture API, pinned digests and generated recipes.
 * [OUTPUT]: Captures Files, identifies eligible synthetic evidence and resets derived case fields.
 * [POS]: CaseWorkspace keeps this evidence and its custody history in browser memory.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import supplied from "@/data/legal/synthetic-evidence.json";
import { createCase, type CaseRecord, type Evidence, type ValidatedExtraction } from "@/lib/domain";
import { captureEvidence, EvidenceError, recordCapture, recordHash, type CustodyEvent } from "@/lib/evidence";
import { limits } from "@/lib/evidence/manifest";
import { CATALOG_VERSION } from "@/lib/legal/catalog";
import type { SyntheticRecipe } from "@/lib/fixtures/generated";

type Original = { id: string; file: File };
export type Sample = { id: string; hashes: Map<string, string>; extraction: ValidatedExtraction };
export type Intake = {
  record: CaseRecord;
  originals: Map<string, File>;
  custody: CustodyEvent[];
  selected: string[];
  sample: Sample | null;
  generated: Map<string, { recipe: SyntheticRecipe; sha256: string }>;
};

export function newIntake(kind: CaseRecord["kind"]): Intake {
  return { record: createCase(kind, CATALOG_VERSION), originals: new Map(), custody: [], selected: [], sample: null, generated: new Map() };
}

export function clearResults(record: CaseRecord, evidence = record.evidence): CaseRecord {
  return {
    schemaVersion: record.schemaVersion, caseId: record.caseId, kind: record.kind, catalogVersion: record.catalogVersion,
    revision: record.revision + 1, evidence, reviewComplete: false, extractionMode: "manual",
    events: [], transactions: [], signals: [], missing: [], conflicts: [],
  };
}

const signatures = new Set(supplied.flatMap(sample => sample.evidence.map(file => `${file.mime}/${file.size}/${file.sha256}`)));
export function isSupplied(item: Evidence) {
  return signatures.has(`${item.mime}/${item.size}/${item.sha256}`);
}

export function isEligible(intake: Intake, item: Evidence) {
  return isSupplied(item) || intake.generated.get(item.id)?.sha256 === item.sha256;
}

export function intactSample(intake: Intake) {
  const { sample, selected, record } = intake;
  return !!sample && sample.hashes.size === record.evidence.length && selected.length === sample.hashes.size &&
    record.evidence.every(item => selected.includes(item.id) && sample.hashes.get(item.id) === item.sha256);
}

export async function capture(intake: Intake, originals: Original[], signal: AbortSignal): Promise<Intake> {
  if (intake.record.evidence.length + originals.length > limits.evidenceCount) throw new EvidenceError("Choose up to 8 evidence files per case.");
  const size = originals.reduce((total, entry) => total + entry.file.size, intake.record.evidence.reduce((total, item) => total + item.size, 0));
  if (size > limits.evidenceTotal) throw new EvidenceError("The selected evidence exceeds 12 MiB. Choose fewer files.");
  const captured = await Promise.all(originals.map(async ({ id, file }) => {
    signal.throwIfAborted();
    const evidence = await captureEvidence(id, file);
    signal.throwIfAborted();
    return { file, evidence, events: [recordCapture(evidence), recordHash(evidence)] };
  }));
  signal.throwIfAborted();
  const files = new Map(intake.originals);
  const evidence = [...intake.record.evidence];
  const selected = [...intake.selected];
  const custody = [...intake.custody];
  for (const item of captured) {
    files.set(item.evidence.id, item.file);
    evidence.push(item.evidence);
    custody.push(...item.events);
    if (isSupplied(item.evidence)) selected.push(item.evidence.id);
  }
  return { ...intake, originals: files, custody, selected, record: clearResults(intake.record, evidence) };
}
