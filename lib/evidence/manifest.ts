/**
 * [INPUT]: Reads domain evidence metadata, selected IDs and recorded device events.
 * [OUTPUT]: Defines the version 1 manifest, custody events, limits and safe path rules.
 * [POS]: Shares one validation boundary between package creation and independent verification.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { z } from "zod";
import type { CaseRecord, Evidence } from "@/lib/domain";

const MiB = 1024 * 1024;
export const limits = {
  evidenceCount: 8,
  evidenceFile: 5 * MiB,
  evidenceTotal: 12 * MiB,
  manifest: 256 * 1024,
  archive: 24 * MiB,
  archiveEntries: 32,
  expandedTotal: 24 * MiB,
  compressionRatio: 200,
} as const;

export class EvidenceError extends Error {}

const formats = {
  "image/jpeg": ["image", "jpg"],
  "image/png": ["image", "png"],
  "image/webp": ["image", "webp"],
  "audio/wav": ["audio", "wav"],
  "audio/x-wav": ["audio", "wav"],
  "audio/wave": ["audio", "wav"],
  "audio/mpeg": ["audio", "mp3"],
  "audio/mp4": ["audio", "m4a"],
  "audio/webm": ["audio", "webm"],
  "text/plain": ["text", "txt"],
} as const;

export function evidenceFormat(mime: string) {
  const type = mime.toLowerCase().split(";")[0].trim();
  if (!Object.hasOwn(formats, type)) throw new EvidenceError("Unsupported evidence file type.");
  return formats[type as keyof typeof formats];
}

const identifier = z.string().max(80).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);
const utc = z.iso.datetime({ offset: false });
const hiddenCharacters = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

export function displayFilename(value: string) {
  const basename = value.split(/[\\/]/u).at(-1) ?? "";
  const clean = basename.replace(hiddenCharacters, "").trim().slice(0, 180);
  return !clean || clean === "." || clean === ".." ? "unnamed" : clean;
}

export function evidencePath(evidence: Pick<Evidence, "id" | "mime">): string {
  if (!identifier.safeParse(evidence.id).success) throw new EvidenceError("Invalid evidence ID.");
  return `evidence/${evidence.id}.${evidenceFormat(evidence.mime)[1]}`;
}

const eventSchema = z.strictObject({
  action: z.enum(["capture", "hash", "review", "export"]),
  actor: z.enum(["local_user", "app"]),
  at: utc,
  evidenceIds: z.array(identifier).max(limits.evidenceCount),
  timeSource: z.literal("device_unverified"),
});
export type CustodyEvent = z.infer<typeof eventSchema>;

const entrySchema = z.strictObject({
  id: identifier,
  path: z.string().min(1).max(120),
  filename: z.string().min(1).max(180).refine((name) => name === displayFilename(name)).optional(),
  size: z.number().int().min(0).max(limits.evidenceFile),
  sha256: z.string().length(64).regex(/^[0-9a-f]{64}$/),
  capturedAt: utc,
  sourceKind: z.enum(["image", "audio", "text"]),
  derivedFrom: identifier.optional(),
});
const extensions = { image: ["jpg", "jpeg", "png", "webp"], audio: ["mp3", "wav", "m4a", "mp4", "webm"], text: ["txt"] };

const manifestSchema = z.strictObject({
  schemaVersion: z.literal("1.0"),
  caseId: identifier,
  revision: z.number().int().nonnegative(),
  hashAlgorithm: z.literal("SHA-256"),
  timeSource: z.literal("device_unverified"),
  entries: z.array(entrySchema).max(limits.evidenceCount),
  events: z.array(eventSchema).max(512),
  limitations: z.array(z.string().min(1).max(500)).max(16),
});
export type EvidenceManifest = z.infer<typeof manifestSchema>;

export const hashComparisonLimit = "A match means the file has the byte length and SHA-256 digest recorded in the supplied manifest. Authorship, authenticity, completeness, capture time and legal admissibility require independent evidence or assessment. Someone with access to both the file and manifest can replace both.";

export function parseManifest(value: unknown): EvidenceManifest {
  const result = manifestSchema.safeParse(value);
  if (!result.success) throw new EvidenceError("Invalid manifest. Check its version, fields, sizes, dates and SHA-256 digests.");
  const manifest = result.data;
  const ids = new Set<string>();
  const paths = new Set<string>();
  let size = 0;
  for (const entry of manifest.entries) {
    if (!extensions[entry.sourceKind].some((ext) => entry.path === `evidence/${entry.id}.${ext}`)) {
      throw new EvidenceError("Invalid manifest. An evidence path is unsafe or has the wrong file type.");
    }
    const path = entry.path.toLowerCase();
    if (ids.has(entry.id) || paths.has(path)) throw new EvidenceError("Invalid manifest. Duplicate evidence ID or path.");
    if (entry.derivedFrom === entry.id) throw new EvidenceError("Invalid manifest. A file cannot be its own source.");
    ids.add(entry.id);
    paths.add(path);
    size += entry.size;
  }
  if (size > limits.evidenceTotal) throw new EvidenceError("Invalid manifest. Selected evidence exceeds 12 MiB.");
  for (const event of manifest.events) {
    if (new Set(event.evidenceIds).size !== event.evidenceIds.length || event.evidenceIds.some((id) => !ids.has(id))) {
      throw new EvidenceError("Invalid manifest. An event references duplicate or unlisted evidence.");
    }
  }
  return manifest;
}

export function buildManifest(record: Pick<CaseRecord, "caseId" | "revision" | "evidence">, selectedIds: readonly string[], events: readonly CustodyEvent[]): EvidenceManifest {
  const selected = new Set(selectedIds);
  if (selected.size !== selectedIds.length) throw new EvidenceError("Duplicate evidence selection.");
  const entries = record.evidence.filter((item) => selected.has(item.id)).map((item) => ({
    id: item.id,
    path: evidencePath(item),
    filename: displayFilename(item.filename),
    size: item.size,
    sha256: item.sha256.toLowerCase(),
    capturedAt: item.capturedAt,
    sourceKind: item.sourceKind,
    ...(item.derivedFrom ? { derivedFrom: item.derivedFrom } : {}),
  }));
  if (entries.length !== selected.size) throw new EvidenceError("Evidence selection contains an unknown or repeated ID.");
  const selectedEvents = events.flatMap((event) => {
    const evidenceIds = event.evidenceIds.filter((id) => selected.has(id));
    return evidenceIds.length || !event.evidenceIds.length ? [{ ...event, evidenceIds }] : [];
  });
  const manifest = parseManifest({
    schemaVersion: "1.0", caseId: record.caseId, revision: record.revision, hashAlgorithm: "SHA-256",
    timeSource: "device_unverified", entries, events: selectedEvents,
    limitations: [hashComparisonLimit],
  });
  if (new Blob([JSON.stringify(manifest, null, 2)]).size > limits.manifest) {
    throw new EvidenceError("The manifest exceeds 256 KiB.");
  }
  return manifest;
}

function custody(action: CustodyEvent["action"], actor: CustodyEvent["actor"], ids: readonly string[], at: string): CustodyEvent {
  const result = eventSchema.safeParse({ action, actor, at, evidenceIds: [...ids], timeSource: "device_unverified" });
  if (!result.success || new Set(ids).size !== ids.length) throw new EvidenceError("Invalid custody event.");
  return result.data;
}

export function recordCapture(item: Evidence): CustodyEvent {
  return custody("capture", "app", [item.id], item.capturedAt);
}
export function recordHash(item: Evidence, at = new Date().toISOString()): CustodyEvent {
  return custody("hash", "app", [item.id], at);
}
export function recordReview(ids: readonly string[], at = new Date().toISOString()): CustodyEvent {
  return custody("review", "local_user", ids, at);
}
export function recordExport(ids: readonly string[], at = new Date().toISOString()): CustodyEvent {
  return custody("export", "app", ids, at);
}
