/**
 * [INPUT]: Uses verified original bytes, per-part IDs, the domain schema and an SDK adapter.
 * [OUTPUT]: Returns candidate facts with uniquely located text quotations, the configured model ID and an available provider version.
 * [POS]: Extraction rejects unsupported text citations; image and audio locations remain model claims.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Part } from "@google/genai";
import { providerJsonSchema, validateExtraction, type Ref } from "@/lib/domain";
import { transactionFields } from "@/lib/domain/schemas";
import type { EvidencePart } from "@/lib/security/evidence";
import { ApiError, check, utf8 } from "@/lib/security/http";
import { provenanceInstruction, requestInstruction, systemInstruction } from "./prompts";
import { candidate, visibleText, type Generate } from "./provider";

export async function extract(generate: Generate, model: string, items: EvidencePart[], signal: AbortSignal) {
  const parts: Part[] = [{ text: requestInstruction }];
  for (const { evidenceId, bytes, mime } of items) {
    parts.push({ text: "Application evidence ID: " + evidenceId });
    parts.push(mime === "text/plain" ? { text: utf8(bytes) } : { inlineData: { mimeType: mime, data: bytes.toString("base64") } });
  }
  const response = await generate({
    model, contents: [{ role: "user", parts }],
    config: { systemInstruction: systemInstruction + " " + provenanceInstruction, responseMimeType: "application/json", responseJsonSchema: providerJsonSchema,
      ...(model === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      abortSignal: signal, maxOutputTokens: 8192 },
  });
  const content = candidate(response);
  check(content.parts?.every(part => typeof part.text === "string"
    && Object.keys(part).every(key => ["text", "thought", "thoughtSignature"].includes(key))), "INVALID_MODEL_OUTPUT");
  try {
    const extraction = validateExtraction(JSON.parse(visibleText(content)), items.map(item => item.evidenceId));
    const sources = new Map(items.map(item => [item.evidenceId, item]));
    const lines = new Map(items.filter(item => item.mime === "text/plain").map(item =>
      [item.evidenceId, utf8(item.bytes).split(/\r\n|\n|\r/)]));
    function locate(ref: Ref) {
      const item = sources.get(ref.evidenceId);
      check(item && ref.locator.startsWith(item.mime.split("/")[0] + ":"), "INVALID_MODEL_OUTPUT");
      const text = lines.get(ref.evidenceId);
      if (!text) return;
      const excerpt = ref.excerpt;
      check(excerpt, "INVALID_MODEL_OUTPUT");
      const joined = text.join(" ");
      const start = joined.indexOf(excerpt);
      check(start !== -1 && joined.indexOf(excerpt, start + 1) === -1, "INVALID_MODEL_OUTPUT");
      let offset = 0, first = 1, last = 1;
      for (const [index, line] of text.entries()) {
        if (offset <= start) first = index + 1;
        if (offset <= start + excerpt.length - 1) last = index + 1;
        offset += line.length + 1;
      }
      ref.locator = "text:lines " + first + (last === first ? "" : "-" + last);
    }
    for (const event of extraction.events) [...event.description.refs, ...event.occurredAt.refs].forEach(locate);
    for (const tx of extraction.transactions) for (const field of transactionFields) tx[field]?.refs.forEach(locate);
    for (const signal of extraction.signals) signal.refs.forEach(locate);
    const version = response.modelVersion;
    return { extraction, modelId: model,
      ...(version && /^(?:models\/)?gemini-[A-Za-z0-9.-]{1,100}$/.test(version) ? { modelVersion: version } : {}) };
  } catch {
    throw new ApiError("INVALID_MODEL_OUTPUT");
  }
}
