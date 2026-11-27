/**
 * [INPUT]: Uses request-time settings, origin and request cancellation.
 * [OUTPUT]: Admits attempts and charges validated provider requests.
 * [POS]: Both endpoints share separate attempt and provider quotas in this process or Redis.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { requireOrigin, settings } from "./config";
import { check } from "./http";
import { createRateLimit } from "./rate-limit";

const charge = createRateLimit();
const chargeAttempt = createRateLimit("live-request-attempts", 60);

export async function admit(request: Request) {
  const config = settings();
  check(config.valid, "NOT_CONFIGURED");
  const local = requireOrigin(request, config);
  await chargeAttempt(config, request.signal);
  return { config, local };
}

export async function chargeValidated(config: ReturnType<typeof settings>, signal: AbortSignal) {
  check(config.configured, "NOT_CONFIGURED");
  await charge(config, signal);
}
