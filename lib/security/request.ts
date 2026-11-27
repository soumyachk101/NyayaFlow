/**
 * [INPUT]: Uses request-time settings, the browser origin and the shared request quota.
 * [OUTPUT]: Admits a POST before either endpoint reads its body.
 * [POS]: Analyze and catalog help share quota across both endpoints in this process or in Redis.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { requireOrigin, settings } from "./config";
import { check } from "./http";
import { createRateLimit } from "./rate-limit";

const charge = createRateLimit();

export async function admit(request: Request) {
  const config = settings();
  check(config.valid, "NOT_CONFIGURED");
  const local = requireOrigin(request, config);
  await charge(config, request.signal);
  return { config, local };
}
