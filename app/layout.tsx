/**
 * [INPUT]: Waits for the request with next/server so Next.js can apply the proxy nonce.
 * [OUTPUT]: Exports default metadata and the English document for every route.
 * [POS]: SafetyShell owns persistent safety actions and bypasses them on the cover.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { SafetyShell } from "../components/safety/SafetyShell";
import "./globals.css";

export const metadata: Metadata = { title: "NyayaFlow" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="en">
      <body><SafetyShell>{children}</SafetyShell></body>
    </html>
  );
}
