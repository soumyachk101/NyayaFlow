/**
 * [INPUT]: Accepts original Blob bytes and declared media types from intake.
 * [OUTPUT]: Exports SHA-256 hashing and device-labelled capture metadata.
 * [POS]: Binds an evidence ID to its original bytes before previews or exports.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Evidence } from "@/lib/domain";
import { displayFilename, EvidenceError, evidenceFormat, evidencePath, limits } from "./manifest";

export async function sha256(file: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new EvidenceError("Local hashing requires HTTPS or localhost in a browser with Web Crypto.");
  const bytes = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function captureEvidence(id: string, file: File): Promise<Evidence> {
  if (file.size > limits.evidenceFile) throw new EvidenceError("An evidence file exceeds 5 MiB.");
  const declaredMime = file.type.toLowerCase().split(";")[0].trim();
  const [sourceKind, extension] = evidenceFormat(declaredMime);
  const mime = extension === "wav" ? "audio/wav" : declaredMime;
  evidencePath({ id, mime });
  const capturedAt = new Date().toISOString();
  return {
    id, filename: displayFilename(file.name), mime, sourceKind, size: file.size,
    sha256: await sha256(file), capturedAt, timeSource: "device_unverified",
  };
}
