/**
 * [INPUT]: Reads the proxy nonce on each request through next/headers.
 * [OUTPUT]: Exports default metadata and the English document with a blocking history guard.
 * [POS]: Masks fresh workspace history loads before SafetyShell mounts. The guard bypasses the cover.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { SafetyShell } from "../components/safety/SafetyShell";
import "./globals.css";

export const metadata: Metadata = { title: "NyayaFlow" };

const historyGuard = `(() => {
  const pathname = window.location.pathname;
  if (pathname === "/cover" || pathname === "/cover/") return;
  const navigation = window.performance?.getEntriesByType?.("navigation")[0];
  if (navigation?.type !== "back_forward") return;
  document.documentElement.dataset.leaving = "true";
  window.location.replace("/cover");
})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce");
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {nonce && <script nonce={nonce} dangerouslySetInnerHTML={{ __html: historyGuard }} />}
      </head>
      <body><SafetyShell>{children}</SafetyShell></body>
    </html>
  );
}
