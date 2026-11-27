/**
 * [INPUT]: Reads a strict manifest, bounded loose basenames or the entries from readZip.
 * [OUTPUT]: Reports both SHA-256 digests and a result for each expected or extra file.
 * [POS]: Compares original bytes independently of the case workspace and export code.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { assertSafePath, pathKey, readZip, type NamedBlob } from "./archive";
import { sha256 } from "./digest";
import { EvidenceError, limits, parseManifest, type EvidenceManifest } from "./manifest";

export interface VerificationItem {
  path: string;
  status: "match" | "mismatch" | "missing" | "extra";
  expectedSha256: string | null;
  actualSha256: string | null;
  expectedSize: number | null;
  actualSize: number | null;
}

export interface VerificationReport {
  caseId: string;
  revision: number;
  items: VerificationItem[];
  packageDocuments: string[];
}

export async function readManifest(file: Blob): Promise<EvidenceManifest> {
  if (file.size > limits.manifest) throw new EvidenceError("Invalid manifest. The file exceeds 256 KiB.");
  try {
    const json = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    return parseManifest(JSON.parse(json));
  } catch (error) {
    if (error instanceof EvidenceError) throw error;
    throw new EvidenceError("Invalid manifest. Choose a UTF-8 JSON evidence manifest.");
  }
}

async function compare(manifest: EvidenceManifest, files: NamedBlob[], documents: string[], loose: boolean): Promise<VerificationReport> {
  if (files.length > limits.archiveEntries) throw new EvidenceError("Too many input files. Select at most 32.");
  let total = 0;
  const supplied = new Map<string, Blob>();
  const seen = new Set<string>();
  for (const { path, file } of files) {
    if (loose) {
      if (path.includes("/")) throw new EvidenceError("Unsafe file path. Choose files with plain relative names.");
      assertSafePath(path.replace(/[%:]/gu, "_"));
    } else {
      assertSafePath(path);
    }
    if (file.size > limits.evidenceFile || (total += file.size) > limits.expandedTotal) {
      throw new EvidenceError("Selected files exceed 5 MiB per file or 24 MiB in total.");
    }
    if (seen.has(pathKey(path))) throw new EvidenceError("Duplicate input filename. Select each file once.");
    seen.add(pathKey(path));
    let resolved = path;
    if (loose && !path.includes("/")) {
      // Exported basenames and original display names both work when the mapping is unique.
      const matches = manifest.entries.filter((entry) => entry.path.slice("evidence/".length) === path || entry.filename === path);
      if (matches.length > 1) throw new EvidenceError("Ambiguous filename. Use the ZIP or the unique evidence ID filenames in the manifest.");
      if (matches.length) resolved = matches[0].path;
    }
    if (supplied.has(resolved)) throw new EvidenceError("Duplicate input. Two files identify the same manifest entry.");
    supplied.set(resolved, file);
  }

  const items: VerificationItem[] = [];
  for (const entry of manifest.entries) {
    const file = supplied.get(entry.path);
    const actualSha256 = file ? await sha256(file) : null;
    const status = !file ? "missing" : actualSha256 === entry.sha256 && file.size === entry.size ? "match" : "mismatch";
    items.push({
      path: entry.path, status, expectedSha256: entry.sha256, actualSha256,
      expectedSize: entry.size, actualSize: file?.size ?? null,
    });
    supplied.delete(entry.path);
  }
  for (const [path, file] of supplied) {
    items.push({ path, status: "extra", expectedSha256: null, actualSha256: await sha256(file), expectedSize: null, actualSize: file.size });
  }
  return { caseId: manifest.caseId, revision: manifest.revision, items, packageDocuments: documents };
}

export async function verifyFiles(manifest: unknown, files: readonly File[]): Promise<VerificationReport> {
  return compare(parseManifest(manifest), files.map((file) => ({ path: file.name, file })), [], true);
}

const packageDocuments = new Set(["README.txt", "case.json", "bank-handoff.json", "complaint-draft.pdf", "certificate-preparation-notes.pdf"]);

export async function verifyZip(file: Blob): Promise<VerificationReport> {
  const files = await readZip(file);
  const manifestFile = files.find((entry) => entry.path === "evidence-manifest.json");
  if (!manifestFile) throw new EvidenceError("Invalid ZIP. The root evidence-manifest.json file is missing.");
  const manifest = await readManifest(manifestFile.file);
  const inputs: NamedBlob[] = [];
  const documents: string[] = [];
  for (const entry of files) {
    if (entry === manifestFile) continue;
    if (packageDocuments.has(entry.path)) documents.push(entry.path);
    else inputs.push(entry);
  }
  return compare(manifest, inputs, documents, false);
}
