/**
 * [INPUT]: Reads the same deployment settings as the live routes.
 * [OUTPUT]: Reports mode, local configuration readiness and catalog version.
 * [POS]: This no-store health check needs no evidence, credentials in its response or provider call.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { settings } from "@/lib/security/config";
import { json } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const { valid, mode, configured, catalogVersion } = settings();
  return json({
    status: valid && (mode === "replay" || configured) ? "ok" : "degraded",
    analysisMode: mode === "live" ? "live" : "replay",
    configured,
    catalogVersion,
  });
}
