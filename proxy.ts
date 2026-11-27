/**
 * [INPUT]: Reads the request origin for development HMR and generates a random nonce.
 * [OUTPUT]: Forwards the CSP and nonce to the renderer and sets CSP and no-store on the response.
 * [POS]: Protects pages and APIs. Next.js retains cache control over its static assets.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(16).toString("base64");
  const development = process.env.NODE_ENV === "development";
  const socketScheme = request.nextUrl.protocol === "https:" ? "wss" : "ws";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    development ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    development ? `connect-src 'self' ${socketScheme}://${request.nextUrl.host}` : "connect-src 'self'",
    "img-src 'self' blob:",
    "media-src blob:",
    "frame-src blob:",
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");

  // Next.js reads the request CSP to stamp its bootstrap and streamed scripts.
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  headers.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: "/((?!_next/|demo/|scenarios/|fonts/|favicon\\.ico$).*)",
};
