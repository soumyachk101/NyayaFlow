/**
 * [INPUT]: Reads a server-side Gemini key and per-request SDK options.
 * [OUTPUT]: Creates the Gemini Developer API generateContent adapter.
 * [POS]: Only production provider construction imports the SDK runtime and server-only marker.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import "server-only";
import { GoogleGenAI } from "@google/genai";
import type { Generate } from "./provider";

export function googleGenerate(key: string): Generate {
  // The SDK's retry wrapper drops the HTTP status even with just one attempt.
  const httpOptions = { timeout: 30_000 };
  const client = new GoogleGenAI({ apiKey: key, vertexai: false, httpOptions });
  return request => client.models.generateContent({
    ...request,
    config: { ...request.config, automaticFunctionCalling: { disable: true } },
  });
}
