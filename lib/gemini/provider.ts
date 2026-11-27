/**
 * [INPUT]: Accepts SDK content requests, caller cancellation and a provider deadline.
 * [OUTPUT]: Defines the injectable generate function and yields complete, safe candidates.
 * [POS]: One error and cancellation boundary covers extraction and the catalog conversation.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Content, GenerateContentParameters, GenerateContentResponse } from "@google/genai";
import { ApiError, check } from "@/lib/security/http";

export type Generate = (request: GenerateContentParameters) =>
  Promise<Pick<GenerateContentResponse, "candidates" | "promptFeedback" | "modelVersion">>;

export function candidate(response: Awaited<ReturnType<Generate>>): Content {
  const item = response.candidates?.[0];
  const block = response.promptFeedback?.blockReason;
  if ((block && block !== "BLOCKED_REASON_UNSPECIFIED") || item?.safetyRatings?.some(rating => rating.blocked)
    || ["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "IMAGE_SAFETY", "IMAGE_PROHIBITED_CONTENT"].includes(item?.finishReason ?? "")) {
    throw new ApiError("INVALID_MODEL_OUTPUT", false, "blocked");
  }
  check(response.candidates?.length === 1 && item?.finishReason === "STOP"
    && item.content?.parts?.length, "INVALID_MODEL_OUTPUT");
  return item.content;
}

export function visibleText(content: Content) {
  const text = content.parts?.filter(part => !part.thought).map(part => part.text ?? "").join("") ?? "";
  check(text.trim() && text.length <= 250_000, "INVALID_MODEL_OUTPUT");
  return text;
}

export async function withProvider<T>(caller: AbortSignal, timeoutMs: number, run: (signal: AbortSignal) => Promise<T>) {
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = AbortSignal.any([caller, deadline]);
  const interrupted = () => caller.aborted ? new ApiError("INVALID_INPUT", false, "cancelled") : new ApiError("PROVIDER_TIMEOUT");
  let onAbort: (() => void) | undefined;
  try {
    if (signal.aborted) throw interrupted();
    const cancelled = new Promise<never>((_, reject) => {
      onAbort = () => reject(interrupted());
      signal.addEventListener("abort", onAbort, { once: true });
    });
    const result = await Promise.race([cancelled, run(signal)]);
    if (signal.aborted) throw interrupted();
    return result;
  } catch (error) {
    if (signal.aborted) throw interrupted();
    if (error instanceof ApiError) throw error;
    const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
    if (status === 401 || status === 403 || status === 404) throw new ApiError("NOT_CONFIGURED");
    if (status === 408 || status === 504) throw new ApiError("PROVIDER_TIMEOUT");
    if (status === 429) throw new ApiError("RATE_LIMITED");
    throw new ApiError("PROVIDER_ERROR", typeof status === "number" && status >= 500 && status < 600);
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}
