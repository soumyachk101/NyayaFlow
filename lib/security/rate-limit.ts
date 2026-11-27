/**
 * [INPUT]: Uses deployment settings, a quota name and limit, and a clock or atomic Redis counter.
 * [OUTPUT]: Charges a fixed-window request quota.
 * [POS]: Admission uses separate attempt and validated-request quotas without client identifiers.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Settings } from "./config";
import { ApiError, check, checkActive } from "./http";

const windowMs = 60_000;
const increment = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return n";

export function createRateLimit(name = "live-request-quota", limit = 6) {
  let expires = 0;
  let count = 0;
  return async (config: Settings, signal: AbortSignal) => {
    checkActive(signal);
    if (config.rateMode === "memory") {
      const now = Date.now();
      if (now >= expires) {
        expires = now + windowMs;
        count = 0;
      }
      check(++count <= limit, "RATE_LIMITED");
      return;
    }
    try {
      const response = await fetch(config.managedUrl, {
        method: "POST", cache: "no-store", redirect: "error",
        headers: { Authorization: "Bearer " + config.managedToken, "Content-Type": "application/json" },
        body: JSON.stringify(["EVAL", increment, 1, "nyayaflow:" + name, windowMs]),
        signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]),
      });
      check(response.ok, "NOT_CONFIGURED");
      const value = (await response.json()).result;
      check(Number.isSafeInteger(value) && value > 0, "NOT_CONFIGURED");
      check(value <= limit, "RATE_LIMITED");
    } catch (error) {
      checkActive(signal);
      throw error instanceof ApiError ? error : new ApiError("NOT_CONFIGURED");
    }
  };
}
