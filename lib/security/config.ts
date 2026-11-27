/**
 * [INPUT]: Reads server deployment settings, the bundled catalog version and the browser Origin header.
 * [OUTPUT]: Resolves live readiness, body limits and the local synthetic intake exception.
 * [POS]: Routes read settings at request time to keep keys off the client.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import catalog from "@/data/legal/catalog.json";
import { check } from "./http";

export const MiB = 1024 * 1024;
export const attestation = "synthetic-only";

export function settings(env: NodeJS.ProcessEnv = process.env) {
  const mode = env.ANALYSIS_MODE ?? "replay";
  const appEnv = env.APP_ENV ?? "preview";
  const maxBytes = Number(env.MAX_TOTAL_BYTES ?? 12 * MiB);
  const model = env.GEMINI_MODEL?.trim() ?? "";
  const key = env.GEMINI_API_KEY?.trim() ?? "";
  const rateMode = env.RATE_LIMIT_MODE ?? "memory";
  const managedUrl = env.UPSTASH_REDIS_REST_URL ?? "";
  const managedToken = env.UPSTASH_REDIS_REST_TOKEN ?? "";
  const valid = ["live", "replay"].includes(mode) && ["local", "preview", "production"].includes(appEnv)
    && (!env.ALLOW_REAL_EVIDENCE || env.ALLOW_REAL_EVIDENCE === "false")
    && Number.isSafeInteger(maxBytes) && maxBytes > 0 && maxBytes <= 12 * MiB
    && (rateMode === "memory" || (rateMode === "managed" && /^https:\/\/[\w.-]+\/?$/.test(managedUrl) && Boolean(managedToken)))
    && !(mode === "live" && appEnv === "production" && rateMode !== "managed");
  return {
    mode, appEnv, maxBytes, model, key, rateMode, managedUrl, managedToken, valid,
    origin: env.APP_ORIGIN, nodeEnv: env.NODE_ENV, catalogVersion: env.LEGAL_CATALOG_VERSION?.trim() || catalog.catalogVersion,
    configured: valid && mode === "live" && Boolean(key) && /^gemini-(?:[\w.]+-)*flash(?:-[\w.]+)*$/.test(model),
  };
}

export type Settings = ReturnType<typeof settings>;

export function requireOrigin(request: Request, config: Settings) {
  const origin = request.headers.get("origin");
  const expected = config.origin || new URL(request.url).origin;
  check(origin && origin === expected && /^https?:\/\//.test(origin) && new URL(origin).origin === origin);
  check(request.headers.get("sec-fetch-site") !== "cross-site");
  return config.appEnv === "local" && config.nodeEnv !== "production" && Boolean(config.origin)
    && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(config.origin!).hostname);
}
