/**
 * [INPUT]: Sends Fetch requests through the Node routes with fixture bytes and scripted provider turns.
 * [OUTPUT]: Exercises consent, quotas, cancellation, evidence validation, provider errors and catalog calls.
 * [POS]: Offline integration coverage includes one separate opt-in real Gemini request with NF-01 only.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BlockedReason, FinishReason, type Part } from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "@/public/demo/fixture.json";
import { ValidatedExtractionSchema, providerJsonSchema } from "@/lib/domain";
import type { Generate } from "@/lib/gemini/provider";
import { generateSynthetic } from "@/lib/fixtures/generated";

const mock = vi.hoisted(() => ({ generate: vi.fn<Generate>(), lookup: vi.fn(), live: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/legal", () => ({ lookupCatalog: mock.lookup }));
vi.mock("@/lib/gemini/google", async importOriginal => {
  const real = await importOriginal<typeof import("@/lib/gemini/google")>();
  return { googleGenerate: (key: string) => mock.live ? real.googleGenerate(key) : mock.generate };
});

const origin = "https://demo.example";
const empty = { kind: "unknown", events: [], transactions: [], signals: [], missing: [], conflicts: [] };
const selection = { query: "extortion", asOfDate: "2026-11-24" };
const catalogBody = { operationId: "catalog-1", consent: true, ...selection };

function reply(parts: Part[], finishReason = FinishReason.STOP) {
  return { candidates: [{ finishReason, content: { role: "model", parts } }] };
}

function hash(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function fixtureForm(ids = ["E4"]) {
  const form = new FormData();
  form.set("caseId", fixture.caseId);
  form.set("operationId", randomUUID());
  form.set("consent", "true");
  form.set("demoAttestation", "synthetic-only");
  const metadata: { evidenceId: string; fileIndex: number | null; sha256: string }[] = [];
  let index = 0;
  for (const entry of fixture.evidence.filter(entry => ids.includes(entry.id))) {
    const bytes = await readFile(join(process.cwd(), "public", "demo", entry.filename));
    const pasted = entry.id === "E4";
    if (pasted) form.set("text", bytes.toString("utf8"));
    else form.append("files[]", new Blob([Uint8Array.from(bytes)], { type: entry.mime }), entry.filename);
    metadata.push({ evidenceId: entry.id, fileIndex: pasted ? null : index++, sha256: hash(bytes) });
  }
  form.set("metadata", JSON.stringify(metadata));
  return form;
}

function formRequest(form: FormData, signal?: AbortSignal, base = origin) {
  return new Request(base + "/api/analyze", { method: "POST", headers: { Origin: base }, body: form, signal });
}

async function analyze(request: Request) {
  return (await import("@/app/api/analyze/route")).POST(request);
}

async function help(body: unknown = catalogBody) {
  const request = new Request(origin + "/api/catalog-help", {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return (await import("@/app/api/catalog-help/route")).POST(request);
}

async function expectError(response: Response, status: number, code: string, operationId?: string | null) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body = await response.json();
  expect(Object.keys(body).sort()).toEqual(["error", "operationId"]);
  expect(Object.keys(body.error).sort()).toEqual(["code", "message", "retryable"]);
  expect(body.error).toMatchObject({ code, message: expect.any(String), retryable: expect.any(Boolean) });
  if (operationId !== undefined) expect(body.operationId).toBe(operationId);
  return body.error;
}

describe("consented Node API", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("APP_ENV", "preview");
    vi.stubEnv("APP_ORIGIN", origin);
    vi.stubEnv("ANALYSIS_MODE", "live");
    vi.stubEnv("GEMINI_API_KEY", "offline-test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-2.5-flash");
    vi.stubEnv("RATE_LIMIT_MODE", "memory");
    vi.stubEnv("ALLOW_REAL_EVIDENCE", "false");
    vi.stubEnv("MAX_TOTAL_BYTES", "12582912");
    mock.generate.mockReset().mockResolvedValue(reply([{ text: JSON.stringify(empty) }]));
    mock.lookup.mockReset();
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("sends labeled selected bytes and exact pasted UTF-8 in one structured request", async () => {
    const form = await fixtureForm(["E1", "E3", "E4"]);
    const response = await analyze(formRequest(form));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      operationId: form.get("operationId"), mode: "live", modelId: "gemini-2.5-flash", extraction: empty, warnings: [], durationMs: expect.any(Number),
    });
    expect(mock.generate).toHaveBeenCalledTimes(1);
    const { contents, config } = mock.generate.mock.calls[0][0];
    const png = await readFile(join(process.cwd(), "public/demo/payment-success.png"));
    const wav = await readFile(join(process.cwd(), "public/demo/reported-call.wav"));
    expect(contents).toEqual([{ role: "user", parts: [
      { text: expect.any(String) }, { text: "Application evidence ID: E1" },
      { inlineData: { mimeType: "image/png", data: png.toString("base64") } },
      { text: "Application evidence ID: E3" }, { inlineData: { mimeType: "audio/wav", data: wav.toString("base64") } },
      { text: "Application evidence ID: E4" }, { text: form.get("text") },
    ] }]);
    expect(config?.responseJsonSchema).toEqual(providerJsonSchema);
    expect(config?.responseMimeType).toBe("application/json");
    expect(config?.systemInstruction).not.toContain(form.get("text"));
    expect(config?.tools).toBeUndefined();
  });

  it("locates a unique quoted chat line in the original", async () => {
    const ref = (excerpt: string) => ({ evidenceId: "E4", locator: "text:line 99", excerpt });
    const unknown = { value: null, refs: [], note: "" };
    const quote = "I do not know the caller's identity.";
    const events = [quote].map(excerpt => ({
      description: { value: "The person describes the call.", refs: [ref(excerpt)] }, occurredAt: unknown,
    }));
    mock.generate.mockResolvedValue(reply([{ text: JSON.stringify({ ...empty, events }) }]));
    const form = await fixtureForm();
    const body = await (await analyze(formRequest(form))).json();
    expect(body.extraction.events[0].description.refs).toEqual([{ ...ref(quote), locator: "text:lines 6" }]);
  });

  it("rejects a text citation absent from the original", async () => {
    const events = [{ description: { value: "A claim.", refs: [{ evidenceId: "E4", locator: "text:line 1", excerpt: "Words absent from the original." }] },
      occurredAt: { value: null, refs: [], note: "" } }];
    mock.generate.mockResolvedValue(reply([{ text: JSON.stringify({ ...empty, events }) }]));
    const form = await fixtureForm();
    await expectError(await analyze(formRequest(form)), 422, "INVALID_MODEL_OUTPUT", String(form.get("operationId")));
  });

  it("accepts only exact generated recipe bytes in public mode", async () => {
    const recipe = { scenario: "loan", payment: "pending", seed: 7301 } as const;
    const form = await fixtureForm();
    const text = generateSynthetic(recipe);
    form.set("text", text);
    form.set("metadata", JSON.stringify([{ evidenceId: "E4", fileIndex: null, sha256: hash(Buffer.from(text)), recipe }]));
    expect((await analyze(formRequest(form))).status).toBe(200);
    const changed = text + " Extra private data.";
    form.set("text", changed);
    form.set("metadata", JSON.stringify([{ evidenceId: "E4", fileIndex: null, sha256: hash(Buffer.from(changed)), recipe }]));
    await expectError(await analyze(formRequest(form)), 400, "INVALID_INPUT");
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });

  it("does not charge invalid attempts to the provider quota", async () => {
    for (let i = 0; i < 7; i++) {
      const form = await fixtureForm();
      form.delete("consent");
      await expectError(await analyze(formRequest(form)), 422, "CONSENT_REQUIRED");
    }
    expect((await analyze(formRequest(await fixtureForm()))).status).toBe(200);
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });

  it.each([["consent", "false"], ["demoAttestation", ""], ["consent", ""]])("requires %s", async (name, value) => {
    const form = await fixtureForm();
    if (value) form.set(name, value);
    else form.delete(name);
    await expectError(await analyze(formRequest(form)), 422, "CONSENT_REQUIRED", String(form.get("operationId")));
    expect(mock.generate).not.toHaveBeenCalled();
  });

  it.each(["missing", "cross-origin", "cross-site"])("rejects a %s origin before use", async reason => {
    const request = formRequest(await fixtureForm());
    if (reason === "missing") request.headers.delete("origin");
    if (reason === "cross-origin") request.headers.set("origin", "https://elsewhere.example");
    if (reason === "cross-site") request.headers.set("sec-fetch-site", "cross-site");
    await expectError(await analyze(request), 400, "INVALID_INPUT", null);
    expect(mock.generate).not.toHaveBeenCalled();
  });

  it.each(["hash", "duplicate ID", "duplicate index", "duplicate null", "index", "unmapped", "extra key"])(
    "rejects invalid metadata (%s)", async reason => {
      const form = await fixtureForm(["E1", "E2", "E4"]);
      const rows = JSON.parse(String(form.get("metadata")));
      if (reason === "hash") rows[0].sha256 = "0".repeat(64);
      if (reason === "duplicate ID") rows[1].evidenceId = rows[0].evidenceId;
      if (reason === "duplicate index") rows[1].fileIndex = 0;
      if (reason === "duplicate null") rows[0].fileIndex = null;
      if (reason === "index") rows[0].fileIndex = 9;
      if (reason === "unmapped") rows.pop();
      if (reason === "extra key") rows[0].filename = "extra";
      form.set("metadata", JSON.stringify(rows));
      await expectError(await analyze(formRequest(form)), 400, "INVALID_INPUT");
      expect(mock.generate).not.toHaveBeenCalled();
    });

  it("rejects a mismatched file MIME", async () => {
    const form = await fixtureForm(["E1"]);
    const file = form.get("files[]") as File;
    form.set("files[]", new Blob([file], { type: "audio/wav" }), "example.wav");
    await expectError(await analyze(formRequest(form)), 415, "UNSUPPORTED_MEDIA");
    expect(mock.generate).not.toHaveBeenCalled();
  });

  it.each(["E1", "E4"])("restricts public inputs even when modified %s has a correct hash", async id => {
    const form = await fixtureForm([id]);
    const rows = JSON.parse(String(form.get("metadata")));
    if (id === "E4") {
      const text = String(form.get("text")) + " Extra demo line.";
      form.set("text", text);
      rows[0].sha256 = hash(Buffer.from(text));
    } else {
      const original = form.get("files[]") as File;
      const bytes = Buffer.concat([Buffer.from(await original.arrayBuffer()), Buffer.from([0])]);
      form.set("files[]", new Blob([Uint8Array.from(bytes)], { type: original.type }), original.name);
      rows[0].sha256 = hash(bytes);
    }
    form.set("metadata", JSON.stringify(rows));
    await expectError(await analyze(formRequest(form)), 400, "INVALID_INPUT");
    expect(mock.generate).not.toHaveBeenCalled();
  });

  it("accepts byte-preserving pasted text as a named text/plain part", async () => {
    const form = await fixtureForm();
    form.set("text", new Blob([String(form.get("text"))], { type: "text/plain" }), "pasted.txt");
    expect((await analyze(formRequest(form))).status).toBe(200);
  });

  it("permits other attested synthetic bytes only on local loopback", async () => {
    vi.stubEnv("APP_ENV", "local");
    const form = await fixtureForm();
    const text = "A synthetic local example.";
    form.set("text", text);
    form.set("metadata", JSON.stringify([{ evidenceId: "E4", fileIndex: null, sha256: hash(Buffer.from(text)) }]));
    await expectError(await analyze(formRequest(form)), 400, "INVALID_INPUT");
    const loopback = "http://127.0.0.1:3000";
    vi.stubEnv("APP_ORIGIN", loopback);
    expect((await analyze(formRequest(form, undefined, loopback))).status).toBe(200);
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });

  it.each(["file count", "file size", "text size"])("caps %s independently of the total body", async reason => {
    const form = await fixtureForm(["E1"]);
    if (reason === "file count") {
      const file = form.get("files[]") as File;
      for (let i = 0; i < 8; i++) form.append("files[]", file);
    } else if (reason === "file size") {
      form.set("files[]", new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" }), "large.png");
    } else {
      form.delete("files[]");
      const text = "a".repeat(16_001);
      form.set("text", text);
      form.set("metadata", JSON.stringify([{ evidenceId: "E4", fileIndex: null, sha256: hash(Buffer.from(text)) }]));
    }
    await expectError(await analyze(formRequest(form)), 413, "TOO_LARGE");
    expect(mock.generate).not.toHaveBeenCalled();
  });

  it("enforces declared and streamed body size before processing", async () => {
    vi.stubEnv("MAX_TOTAL_BYTES", "512");
    const declared = formRequest(await fixtureForm());
    declared.headers.set("content-length", "513");
    await expectError(await analyze(declared), 413, "TOO_LARGE", null);
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({ pull(controller) { controller.enqueue(new Uint8Array(320)); }, cancel });
    const init: RequestInit & { duplex: "half" } = {
      method: "POST", headers: { Origin: origin, "Content-Type": "multipart/form-data; boundary=demo" }, body, duplex: "half",
    };
    await expectError(await analyze(new Request(origin + "/api/analyze", init)), 413, "TOO_LARGE", null);
    expect(cancel).toHaveBeenCalled();
    expect(mock.generate).not.toHaveBeenCalled();
  });

  it("shares a quota between extraction and catalog help", async () => {
    for (let i = 0; i < 6; i++) expect((await analyze(formRequest(await fixtureForm()))).status).toBe(200);
    await expectError(await help(), 429, "RATE_LIMITED", catalogBody.operationId);
    expect(mock.generate).toHaveBeenCalledTimes(6);
  });

  it.each(["missing key", "replay"])("keeps live and replay separate with %s", async reason => {
    if (reason === "replay") vi.stubEnv("ANALYSIS_MODE", "replay");
    else vi.stubEnv("GEMINI_API_KEY", "");
    const health = (await import("@/app/api/health/route")).GET();
    expect(health.headers.get("cache-control")).toBe("no-store");
    expect(await health.json()).toEqual({
      status: reason === "replay" ? "ok" : "degraded", analysisMode: reason === "replay" ? "replay" : "live",
      configured: false, catalogVersion: expect.any(String),
    });
    await expectError(await analyze(formRequest(await fixtureForm())), 503, "NOT_CONFIGURED");
    expect(mock.generate).not.toHaveBeenCalled();
  });

  it.each(["invalid JSON", "unknown reference", "truncation", "blocked prompt", "blocked response", "empty"])(
    "sanitizes %s", async reason => {
      const raw = "private provider diagnostic";
      if (reason === "invalid JSON") mock.generate.mockResolvedValue(reply([{ text: raw }]));
      if (reason === "unknown reference") mock.generate.mockResolvedValue(reply([{ text: JSON.stringify({
        ...empty, events: [{ occurredAt: { value: null, refs: [] },
          description: { value: raw, refs: [{ evidenceId: "unselected", locator: "text:lines 1", excerpt: null }] } }],
      }) }]));
      if (reason === "truncation") mock.generate.mockResolvedValue(reply([{ text: JSON.stringify(empty) }], FinishReason.MAX_TOKENS));
      if (reason === "blocked prompt") mock.generate.mockResolvedValue({ promptFeedback: { blockReason: BlockedReason.SAFETY } });
      if (reason === "blocked response") mock.generate.mockResolvedValue(reply([], FinishReason.SAFETY));
      if (reason === "empty") mock.generate.mockResolvedValue({});
      const error = await expectError(await analyze(formRequest(await fixtureForm())), 422, "INVALID_MODEL_OUTPUT");
      expect(error.message).not.toContain(raw);
      if (reason.startsWith("blocked")) expect(error.message).toContain("blocked");
      expect(mock.generate).toHaveBeenCalledTimes(1);
    });

  it.each([[503, 502, "PROVIDER_ERROR"], [504, 504, "PROVIDER_TIMEOUT"], [403, 503, "NOT_CONFIGURED"], [429, 429, "RATE_LIMITED"]] as const)(
    "maps provider HTTP %i", async (upstream, status, code) => {
      mock.generate.mockRejectedValue({ status: upstream, message: "upstream private string" });
      const error = await expectError(await analyze(formRequest(await fixtureForm())), status, code);
      expect(error.message).not.toContain("upstream private string");
    });

  it("preserves a quota response through the installed Google SDK without sending a second request", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      Response.json({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Quota reached" } }, { status: 429, statusText: "Too Many Requests" }));
    mock.live = true;
    try {
      const error = await expectError(await analyze(formRequest(await fixtureForm())), 429, "RATE_LIMITED");
      expect(error.retryable).toBe(true);
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      mock.live = false;
    }
  });

  it.each(["cancelled", "deadline", "superseded"])("ends a nonresponsive provider when %s", async reason => {
    const caller = new AbortController();
    const deadline = new AbortController();
    let entered = () => {};
    const started = new Promise<void>(resolve => { entered = resolve; });
    mock.generate.mockImplementationOnce(() => { entered(); return new Promise(() => {}); });
    if (reason === "deadline") vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    const pending = analyze(formRequest(await fixtureForm(), caller.signal));
    await started;
    if (reason === "cancelled") caller.abort();
    else if (reason === "deadline") deadline.abort();
    else expect((await analyze(formRequest(await fixtureForm()))).status).toBe(200);
    const timedOut = reason === "deadline";
    const error = await expectError(await pending, timedOut ? 504 : 400, timedOut ? "PROVIDER_TIMEOUT" : "INVALID_INPUT");
    if (!timedOut) expect(error.message).toContain("cancelled");
    expect(mock.generate.mock.calls[0][0].config?.abortSignal?.aborted).toBe(true);
  });

  it("rejects a duplicate operation before a second provider request", async () => {
    const form = await fixtureForm();
    expect((await analyze(formRequest(form))).status).toBe(200);
    await expectError(await analyze(formRequest(form)), 400, "INVALID_INPUT");
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });

  it("validates catalog consent, exact fields, topic and calendar date before disclosure", async () => {
    await expectError(await help({ ...catalogBody, consent: false }), 422, "CONSENT_REQUIRED");
    await expectError(await help({ ...catalogBody, asOfDate: "2026-02-29" }), 400, "INVALID_INPUT");
    await expectError(await help({ ...catalogBody, query: "a personal account of the incident" }), 400, "INVALID_INPUT");
    await expectError(await help({ ...catalogBody, evidence: "extra" }), 400, "INVALID_INPUT");
    expect(mock.generate).not.toHaveBeenCalled();
    expect(mock.lookup).not.toHaveBeenCalled();
  });

  it("returns only local records after a signed function-call exchange", async () => {
    const records = [{ id: "local-source", title: "Local catalog record" }];
    mock.lookup.mockReturnValue(records);
    const call = { id: "call-1", name: "lookup_catalog", args: selection };
    mock.generate.mockResolvedValueOnce(reply([{ functionCall: call, thoughtSignature: "signature" }]))
      .mockResolvedValueOnce(reply([{ text: "Invented model citation" }]));
    const response = await help();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ operationId: catalogBody.operationId, records });
    expect(mock.lookup).toHaveBeenCalledExactlyOnceWith(selection.query, selection.asOfDate);
    const [first, second] = mock.generate.mock.calls.map(([request]) => request);
    expect(first.contents).toEqual([{ role: "user", parts: [{ text: JSON.stringify(selection) }] }]);
    expect(second.contents).toEqual([
      ...(first.contents as unknown[]), { role: "model", parts: [{ functionCall: call, thoughtSignature: "signature" }] },
      { role: "user", parts: [{ functionResponse: { id: call.id, name: call.name, response: { records } } }] },
    ]);
  });

  it.each(["unknown tool", "changed date", "changed topic", "extra argument", "no call", "three calls"])(
    "rejects catalog output with %s", async reason => {
      const call = { name: "lookup_catalog", args: { ...selection } as Record<string, unknown> };
      if (reason === "unknown tool") call.name = "another_tool";
      if (reason === "changed date") call.args.asOfDate = "2026-11-25";
      if (reason === "changed topic") call.args.query = "cheating";
      if (reason === "extra argument") call.args.extra = true;
      const part = { functionCall: call };
      mock.generate.mockResolvedValue(reply(reason === "no call" ? [{ text: "Invented catalog answer" }]
        : reason === "three calls" ? [part, part, part] : [part]));
      await expectError(await help(), 422, "INVALID_MODEL_OUTPUT");
      expect(mock.lookup).not.toHaveBeenCalled();
    });

  it("limits tool calls over the entire exchange", async () => {
    mock.lookup.mockReturnValue([]);
    mock.generate.mockResolvedValue(reply([{ functionCall: { name: "lookup_catalog", args: selection } }]));
    await expectError(await help(), 422, "INVALID_MODEL_OUTPUT");
    expect(mock.lookup).toHaveBeenCalledTimes(2);
    expect(mock.generate).toHaveBeenCalledTimes(3);
  });
});

it.runIf(process.env.RUN_LIVE_EVAL === "1")("extracts only bundled NF-01 with real Gemini", async () => {
  expect(process.env.ANALYSIS_MODE).toBe("live");
  expect(Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_MODEL?.trim())).toBe(true);
  vi.resetModules();
  vi.stubEnv("APP_ENV", "preview");
  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("RATE_LIMIT_MODE", "memory");
  mock.live = true;
  try {
    const form = await fixtureForm(fixture.evidence.map(item => item.id));
    const response = await analyze(formRequest(form));
    const body = await response.json();
    expect({ status: response.status, error: body.error?.code }).toEqual({ status: 200, error: undefined });
    expect(body.mode).toBe("live");
    const extraction = ValidatedExtractionSchema.parse(body.extraction);
    const payments = extraction.transactions.map(tx => [tx.reference.value, tx.amountPaise.value, tx.status.value, tx.direction.value]);
    expect(payments).toEqual(expect.arrayContaining([
      ["000123450001", 2400000, "success", "outgoing"],
      ["000123450002", 600000, "pending", "outgoing"],
    ]));
  } finally {
    mock.live = false;
    vi.unstubAllEnvs();
  }
}, 45_000);
