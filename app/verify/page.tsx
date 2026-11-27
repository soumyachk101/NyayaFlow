/**
 * [INPUT]: Reads the public synthetic E4 fixture when rendering the route.
 * [OUTPUT]: Serves the verifier with the exact demonstration bytes in its initial page.
 * [POS]: Opens the verifier independently of intake, review and the current case.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Metadata } from "next";
import { LocalVerifier } from "@/components/evidence/LocalVerifier";

export const metadata: Metadata = { title: "Evidence verifier · NyayaFlow" };

export default async function VerifyPage() {
  const sample = await readFile(join(process.cwd(), "public", "demo", "chat.txt"));
  return <LocalVerifier sampleBase64={sample.toString("base64")} />;
}
