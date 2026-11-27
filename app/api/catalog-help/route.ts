/**
 * [INPUT]: Reads an explicitly consented JSON selection, the shared quota and the server Gemini settings.
 * [OUTPUT]: Returns the operation ID and only records supplied by the local legal catalog.
 * [POS]: The catalog help route receives no case record, evidence or free-form prompt.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { catalogHelp, catalogSelection } from "@/lib/gemini/catalog";
import { googleGenerate } from "@/lib/gemini/google";
import { withProvider } from "@/lib/gemini/provider";
import { check, exactKeys, failure, json, parseJson, readBody, safeId, utf8 } from "@/lib/security/http";
import { admit, chargeValidated } from "@/lib/security/request";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let operationId: string | null = null;
  try {
    const { config } = await admit(request);
    check(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get("content-type") ?? ""), "UNSUPPORTED_MEDIA");
    const body = parseJson(utf8(await readBody(request, Math.min(config.maxBytes, 2048))));
    check(body && typeof body === "object" && "operationId" in body && safeId(body.operationId));
    operationId = body.operationId;
    check("consent" in body && body.consent === true, "CONSENT_REQUIRED");
    check(exactKeys(body, ["operationId", "consent", "query", "asOfDate"]));
    const selection = catalogSelection(body.query, body.asOfDate);
    await chargeValidated(config, request.signal);
    const records = await withProvider(request.signal, 30_000, signal =>
      catalogHelp(googleGenerate(config.key), config.model, selection, signal));
    return json({ operationId, records });
  } catch (error) {
    return failure(error, operationId);
  }
}
