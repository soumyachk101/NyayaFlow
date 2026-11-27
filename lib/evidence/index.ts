/**
 * [INPUT]: Exposes the capture, manifest and comparison modules to the app.
 * [OUTPUT]: Exports typed evidence, custody and verification operations.
 * [POS]: Public boundary used by intake, export and the independent verifier.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export { captureEvidence, sha256 } from "./digest";
export { buildManifest, EvidenceError, evidencePath, hashComparisonLimit, parseManifest, recordCapture, recordExport, recordHash, recordReview } from "./manifest";
export type { CustodyEvent, EvidenceManifest } from "./manifest";
export { readManifest, verifyFiles, verifyZip } from "./verify";
export type { VerificationItem, VerificationReport } from "./verify";
