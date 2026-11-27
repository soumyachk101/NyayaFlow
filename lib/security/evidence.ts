/**
 * [INPUT]: Reads multipart evidence, declared indices and hashes, pinned fixtures and bounded synthetic recipes.
 * [OUTPUT]: Returns verified IDs and original media bytes eligible for a single provider call.
 * [POS]: Final evidence boundary before lib/gemini constructs provider parts.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash } from "node:crypto";
import supplied from "../../data/legal/synthetic-evidence.json";
import { generateSynthetic, parseSyntheticRecipe } from "../fixtures/generated";
import { attestation, MiB } from "./config";
import { check, exactKeys, parseJson, safeId, utf8 } from "./http";
import { field, type FormPart } from "./multipart";

export interface EvidencePart {
  evidenceId: string;
  mime: string;
  bytes: Buffer;
}

function digest(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

const shippedHashes = new Set(supplied.flatMap(scenario =>
  scenario.evidence.map(entry => entry.mime + "/" + entry.sha256)));

function mediaMatches(mime: string, bytes: Buffer) {
  const starts = (signature: number[]) => bytes.subarray(0, signature.length).equals(Buffer.from(signature));
  const tag = (offset: number, value: string) => bytes.toString("latin1", offset, offset + value.length) === value;
  switch (mime) {
    case "image/png": return starts([137, 80, 78, 71, 13, 10, 26, 10]) && tag(12, "IHDR");
    case "image/jpeg": return starts([255, 216, 255]);
    case "image/webp": return tag(0, "RIFF") && tag(8, "WEBP") && tag(12, "VP8");
    case "audio/wav": return tag(0, "RIFF") && tag(8, "WAVE") && bytes.includes("fmt ") && bytes.includes("data");
    case "audio/mpeg": return tag(0, "ID3") || (bytes[0] === 255 && (bytes[1] & 0xe6) === 0xe2);
    case "audio/mp4": return tag(4, "ftyp") && bytes.includes("soun") && !bytes.includes("vide");
    case "audio/webm": return starts([26, 69, 223, 163]) && bytes.includes("webm")
      && (bytes.includes("A_OPUS") || bytes.includes("A_VORBIS")) && !bytes.includes("V_VP");
    case "text/plain": {
      const value = utf8(bytes);
      check(value.length <= 16_000, "TOO_LARGE");
      return Boolean(value.trim()) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)
        && !/^\s*<(?:!doctype\s+html|html\b|script\b|svg\b|\?xml\b)/i.test(value);
    }
    default: return false;
  }
}

export function readEnvelope(parts: FormPart[]) {
  const operationId = field(parts, "operationId");
  const caseId = field(parts, "caseId");
  check(safeId(operationId) && safeId(caseId));
  return { operationId, caseId };
}

export async function evidenceParts(parts: FormPart[], local: boolean): Promise<EvidencePart[]> {
  check(field(parts, "consent") === "true" && field(parts, "demoAttestation") === attestation, "CONSENT_REQUIRED");
  const names = new Set(["operationId", "caseId", "consent", "demoAttestation", "metadata", "files[]", "text"]);
  check(parts.every(part => names.has(part.name)));
  const metadata = parseJson(field(parts, "metadata") ?? "");
  const files = parts.filter(part => part.name === "files[]");
  const text = parts.filter(part => part.name === "text");
  check(files.length <= 8, "TOO_LARGE");
  check(files.every(file => file.file) && text.length <= 1);
  check(Array.isArray(metadata) && metadata.length > 0 && metadata.length === files.length + text.length);
  const ids = new Set<string>();
  const indices = new Set<number | null>();
  const result: EvidencePart[] = [];
  const allowlist = local ? null : shippedHashes;
  for (const entry of metadata) {
    const generated = exactKeys(entry, ["evidenceId", "fileIndex", "sha256", "recipe"]);
    check(generated || exactKeys(entry, ["evidenceId", "fileIndex", "sha256"]));
    const { evidenceId, fileIndex, sha256 } = entry;
    const recipe = generated ? parseSyntheticRecipe(entry.recipe) : null;
    check(!generated || recipe);
    check(safeId(evidenceId) && !ids.has(evidenceId));
    check(fileIndex === null || (typeof fileIndex === "number" && Number.isSafeInteger(fileIndex) && fileIndex >= 0 && fileIndex < files.length));
    check(!indices.has(fileIndex) && typeof sha256 === "string" && /^[\da-f]{64}$/.test(sha256));
    const part = fileIndex === null ? text[0] : files[fileIndex];
    check(part && part.bytes.length > 0);
    check(part.bytes.length <= 5 * MiB, "TOO_LARGE");
    const type = part.mime ?? (fileIndex === null ? "text/plain" : "");
    const mime = /^text\/plain(?:;\s*charset="?utf-8"?)?$/.test(type) ? "text/plain" : type;
    check(fileIndex !== null || mime === "text/plain", "UNSUPPORTED_MEDIA");
    let bytes = part.bytes;
    let hash = digest(bytes);
    // Browsers serialize newlines in string form fields as CRLF. The client hashes the pasted UTF-8 text.
    if (fileIndex === null && !part.file && hash !== sha256 && bytes.includes("\r\n")) {
      bytes = Buffer.from(utf8(bytes).replaceAll("\r\n", "\n"));
      hash = digest(bytes);
    }
    check(mediaMatches(mime, bytes), "UNSUPPORTED_MEDIA");
    check(hash === sha256);
    if (recipe) {
      check(mime === "text/plain" && bytes.equals(Buffer.from(generateSynthetic(recipe), "utf8")));
    } else {
      check(!allowlist || allowlist.has(mime + "/" + hash));
    }
    ids.add(evidenceId);
    indices.add(fileIndex);
    result.push({ evidenceId, mime, bytes });
  }
  return result;
}
