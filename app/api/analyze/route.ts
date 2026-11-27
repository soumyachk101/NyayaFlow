/**
 * [INPUT]: Reads a same-origin multipart POST, verified synthetic bytes and server Gemini settings.
 * [OUTPUT]: Returns a validated live extraction and model identifiers, or a sanitized no-store error.
 * [POS]: Connects the security boundary to Gemini. Replay runs through a separate user action.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { extract } from "@/lib/gemini/extract";
import { googleGenerate } from "@/lib/gemini/google";
import { withProvider } from "@/lib/gemini/provider";
import { evidenceParts, readEnvelope } from "@/lib/security/evidence";
import { failure, json, readBody } from "@/lib/security/http";
import { boundaryFor, splitForm } from "@/lib/security/multipart";
import { createOperations } from "@/lib/security/operations";
import { admit, chargeValidated } from "@/lib/security/request";

export const runtime = "nodejs";
const startOperation = createOperations();

export async function POST(request: Request) {
  const started = performance.now();
  let operationId: string | null = null;
  try {
    const { config, local } = await admit(request);
    const boundary = boundaryFor(request.headers.get("content-type"));
    const parts = splitForm(await readBody(request, config.maxBytes), boundary);
    const envelope = readEnvelope(parts);
    operationId = envelope.operationId;
    const items = await evidenceParts(parts, local);
    await chargeValidated(config, request.signal);
    const operation = startOperation(envelope.caseId, operationId, request.signal);
    try {
      const result = await withProvider(operation.signal, 30_000, signal =>
        extract(googleGenerate(config.key), config.model, items, signal));
      return json({ operationId, mode: "live", ...result, warnings: [], durationMs: Math.round(performance.now() - started) });
    } finally {
      operation.finish();
    }
  } catch (error) {
    return failure(error, operationId);
  }
}
