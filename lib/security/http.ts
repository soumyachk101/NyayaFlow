/**
 * [INPUT]: Receives Fetch requests, abort signals and fixed API error codes.
 * [OUTPUT]: Builds private JSON responses and reads bounded request bodies.
 * [POS]: Shared HTTP boundary for both consent-gated routes.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
const errors = {
  INVALID_INPUT: [400, "The request is invalid or the operation has ended.", false],
  TOO_LARGE: [413, "The request exceeds an input limit.", false],
  UNSUPPORTED_MEDIA: [415, "This media type or encoding is unsupported.", false],
  CONSENT_REQUIRED: [422, "Confirm provider consent and synthetic-only use.", false],
  INVALID_MODEL_OUTPUT: [422, "The provider did not return a complete, valid result.", false],
  RATE_LIMITED: [429, "The request limit has been reached. Try again later.", true],
  PROVIDER_ERROR: [502, "The provider could not complete the request.", false],
  PROVIDER_TIMEOUT: [504, "The provider deadline expired.", true],
  NOT_CONFIGURED: [503, "Live processing is unavailable in this configuration.", false],
} as const;

export class ApiError extends Error {
  constructor(readonly code: keyof typeof errors, readonly retryable: boolean = errors[code][2],
    readonly detail?: "blocked" | "cancelled") {
    super(code);
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

export function failure(cause: unknown, operationId: string | null) {
  const error = cause instanceof ApiError ? cause : new ApiError("PROVIDER_ERROR");
  const [status, defaultMessage] = errors[error.code];
  const message = error.detail === "blocked" ? "The provider blocked the request or response."
    : error.detail === "cancelled" ? "The operation was cancelled." : defaultMessage;
  return json({ error: { code: error.code, message, retryable: error.retryable }, operationId }, status);
}

export function checkActive(signal: AbortSignal) {
  if (signal.aborted) throw new ApiError("INVALID_INPUT", false, "cancelled");
}

export function check(condition: unknown, code: keyof typeof errors = "INVALID_INPUT"): asserts condition {
  if (!condition) throw new ApiError(code);
}

export function safeId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value);
}

export function exactKeys<K extends string>(value: unknown, keys: readonly K[]): value is Record<K, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export function utf8(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new ApiError("UNSUPPORTED_MEDIA");
  }
}

export function parseJson(text: string) {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError("INVALID_INPUT");
  }
}

export async function readBody(request: Request, limit: number) {
  const length = request.headers.get("content-length");
  if (length !== null) {
    check(/^\d+$/.test(length));
    check(Number(length) <= limit, "TOO_LARGE");
  }
  check(!request.headers.has("content-encoding") || request.headers.get("content-encoding") === "identity", "UNSUPPORTED_MEDIA");
  checkActive(request.signal);
  check(request.body);
  const reader = request.body.getReader();
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]);
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  let buffer = Buffer.alloc(0);
  let size = 0;
  try {
    while (true) {
      checkActive(request.signal);
      check(!signal.aborted);
      const { done, value } = await reader.read();
      checkActive(request.signal);
      check(!signal.aborted);
      if (done) break;
      const end = size + value.byteLength;
      check(end <= limit, "TOO_LARGE");
      if (end > buffer.length) {
        const next = Buffer.allocUnsafe(Math.min(limit, Math.max(end, 4096, buffer.length * 2)));
        buffer.copy(next, 0, 0, size);
        buffer = next;
      }
      buffer.set(value, size);
      size = end;
    }
    check(length === null || Number(length) === size);
    return buffer.subarray(0, size);
  } catch (error) {
    cancel();
    checkActive(request.signal);
    throw error instanceof ApiError ? error : new ApiError("INVALID_INPUT");
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}
