/**
 * [INPUT]: Uses Next.js header rules for all served paths.
 * [OUTPUT]: Sets referrer, MIME sniffing and device permission policies.
 * [POS]: These headers also cover static assets. The proxy owns route CSP and caching.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { NextConfig } from "next";

const config: NextConfig = {
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};

export default config;
