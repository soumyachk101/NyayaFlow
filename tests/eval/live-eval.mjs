/**
 * [INPUT]: Shipped synthetic originals, their hash inventory, evaluator annotations and a loopback NyayaFlow API.
 * [OUTPUT]: Writes one JSON report of request outcomes, timings and annotation-based scores.
 * [POS]: Opt-in live counterpart to replay.test.ts. Only the transport receives the selected evidence.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { request } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

const publicDir = new URL("../../public/", import.meta.url);
const fixtureIds = Array.from({ length: 14 }, (_, i) => "NF-" + String(i + 1).padStart(2, "0"));
const fields = ["reference", "amountPaise", "status", "direction", "occurredAt", "recipientVpa", "recipientAccountMasked", "displayedBank"];
const intervalMs = 10_250;
const deadlineMs = 45_000;
const quotaWaitMs = 61_000;

function options() {
  const { values } = parseArgs({ options: {
    origin: { type: "string", default: "http://127.0.0.1:3000" },
    cases: { type: "string" },
    retries: { type: "string", default: "1" },
  } });
  const origin = new URL(values.origin);
  if (origin.protocol !== "http:" || !["127.0.0.1", "[::1]", "localhost"].includes(origin.hostname)
      || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) throw new Error();
  const ids = values.cases === undefined ? fixtureIds : values.cases.split(",");
  if (!ids.every(id => fixtureIds.includes(id)) || new Set(ids).size !== ids.length || !["0", "1"].includes(values.retries)) throw new Error();
  return { origin, ids, retries: Number(values.retries) };
}

async function jsonFile(url) {
  return JSON.parse(await readFile(url, "utf8"));
}

async function loadInputs(ids) {
  const [demo, variants, pins] = await Promise.all([
    jsonFile(new URL("demo/fixture.json", publicDir)),
    jsonFile(new URL("scenarios/index.json", publicDir)),
    jsonFile(new URL("../../data/legal/synthetic-evidence.json", import.meta.url)),
  ]);
  if (demo.synthetic !== true || variants.synthetic !== true) throw new Error();
  const originals = new Map();
  for (const caseId of ids) {
    const isDemo = caseId === demo.caseId;
    const manifest = isDemo ? demo : variants.cases.find(row => row.caseId === caseId);
    const pinned = pins.find(row => row.caseId === caseId)?.evidence;
    if (!pinned?.length || manifest?.evidence.length !== pinned.length) throw new Error();
    const sources = [];
    for (const [i, entry] of manifest.evidence.entries()) {
      if (entry.id !== "E" + (i + 1) || !/^[a-z0-9-]+\.(png|wav|txt)$/.test(entry.filename)) throw new Error();
      const url = new URL((isDemo ? "demo/" : "scenarios/") + entry.filename, publicDir);
      const bytes = await readFile(url);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      if (sha256 !== pinned[i].sha256 || bytes.length !== pinned[i].size || entry.mime !== pinned[i].mime) throw new Error();
      sources.push({ id: entry.id, filename: entry.filename, mime: entry.mime, bytes, sha256 });
    }
    originals.set(caseId, sources);
  }
  return originals;
}

function evidenceForm(caseId, operationId, sources) {
  const form = new FormData();
  form.set("caseId", caseId);
  form.set("operationId", operationId);
  form.set("consent", "true");
  form.set("demoAttestation", "synthetic-only");
  form.set("metadata", JSON.stringify(sources.map(({ id, sha256 }, fileIndex) => ({ evidenceId: id, fileIndex, sha256 }))));
  for (const { filename, mime, bytes } of sources) form.append("files[]", new Blob([bytes], { type: mime }), filename);
  return form;
}

// Connect directly to a literal loopback address even when the server's configured origin uses localhost.
async function localRequest(origin, path, form) {
  const signal = AbortSignal.timeout(form ? deadlineMs : 10_000);
  const headers = { Host: origin.host, Accept: "application/json" };
  let body;
  if (form) {
    const multipart = new Response(form);
    body = Buffer.from(await multipart.arrayBuffer());
    headers.Origin = origin.origin;
    headers["Content-Type"] = multipart.headers.get("content-type");
    headers["Content-Length"] = String(body.length);
  }
  const res = await new Promise((resolve, reject) => {
    const req = request({
      hostname: origin.hostname === "[::1]" ? "::1" : "127.0.0.1", port: origin.port || 80,
      path, method: form ? "POST" : "GET", headers, agent: false, signal,
    }, resolve);
    req.once("error", reject);
    req.end(body);
  });
  const chunks = [];
  let size = 0;
  for await (const chunk of res) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw new Error();
    chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { /* Non-JSON responses fail the API contract. */ }
  return { status: res.statusCode, data };
}

function canonicalLocator(locator) {
  return locator.replace(/^text:lines (\d+)$/, "text:lines $1-$1");
}

function refKey(ref) {
  return JSON.stringify([ref.evidenceId, canonicalLocator(ref.locator)]);
}

function collectRefs(node) {
  if (!node || typeof node !== "object") return [];
  if (Object.hasOwn(node, "evidenceId") && typeof node.locator === "string") return [node];
  return Object.values(node).flatMap(collectRefs);
}

function validRef(ref, sources) {
  const source = sources.find(entry => entry.id === ref.evidenceId);
  if (!source || !ref.locator.startsWith(source.mime.split("/")[0] + ":")) return false;
  if (source.mime !== "text/plain") return true; // The domain schema has checked locator syntax.
  const [first, last] = canonicalLocator(ref.locator).slice("text:lines ".length).split("-").map(Number);
  const lines = source.bytes.toString("utf8").split(/\r\n|\r|\n/);
  return first >= 1 && last >= first && last <= lines.length
    && (ref.excerpt === null || lines.slice(first - 1, last).join(" ").includes(ref.excerpt));
}

function alignPayments(expected, actual) {
  const aligned = new Map();
  const available = new Set(actual);
  const reference = (a, b) => a.reference.value !== null && a.reference.value === b.reference.value;
  const amount = (a, b) => a.amountPaise.value !== null && a.amountPaise.value === b.amountPaise.value;
  const receipt = (a, b) => a.amountPaise.refs.some(ref => ref.locator.startsWith("image:") &&
    b.amountPaise.refs.some(other => other.evidenceId === ref.evidenceId));
  // Match unambiguous pairs first so a wrong field cannot steal a better match from another row.
  for (const match of [(a, b) => reference(a, b) && amount(a, b), (a, b) => reference(a, b) && receipt(a, b), reference, receipt, amount]) {
    const pending = expected.filter(row => !aligned.has(row));
    for (const row of pending) {
      const candidates = [...available].filter(candidate => match(row, candidate));
      if (candidates.length !== 1 || pending.some(other => other !== row && match(other, candidates[0]))) continue;
      aligned.set(row, candidates[0]);
      available.delete(candidates[0]);
    }
  }
  return aligned;
}

function isUnknown(fact) {
  return fact?.value === null && fact.status === "unknown" && fact.refs.length === 0;
}

const noteTopics = {
  callerIdentity: /caller.{0,40}(?:ident|name|verif)|(?:ident|name|verif)\w*.{0,40}caller|who (?:the caller|called)/i,
  senderIdentity: /sender.{0,40}(?:ident|name|verif|partner)|(?:ident|name|verif)\w*.{0,40}sender|who (?:sent|wrote)/i,
  sellerIdentity: /(?:seller|merchant).{0,40}(?:ident|name|verif)|(?:ident|name|verif)\w*.{0,40}(?:seller|merchant)/i,
  recipientIdentity: /(?:recipient|payee|beneficiary).{0,40}(?:ident|name|verif)|(?:ident|name|verif)\w*.{0,40}(?:recipient|payee|beneficiary)/i,
  language: /language|dialect/i,
  incidentTranscript: /transcri|words|speech|spoken|unintelligible/i,
  incidentTime: /\b(?:date|time|timestamp|timing)\b/i,
  paymentPurpose: /purpose|reason for (?:the |either )?(?:payment|transfer)/i,
  immediatePhysicalDanger: /danger|immediate (?:risk|safety)|imminen/i,
  safeContact: /safe.{0,25}contact|contact.{0,25}safe|trusted (?:person|contact)/i,
  inducement: /inducement|asked to|request for action/i,
};

function uncertaintyCheck(field, key, extraction, aligned) {
  const byTopic = pattern => extraction.missing.some(note => pattern.test(note));
  const structured = passed => ({ method: "structured", passed });
  if (field === "reference" || (field === "occurredAt" && key.transactions.length)) {
    const expected = key.transactions.filter(row => isUnknown(row[field]));
    return structured(expected.length > 0 && expected.every(row => isUnknown(aligned.get(row)?.[field])));
  }
  if (field === "resolvedAmountPaise") {
    const disputed = key.transactions.filter(row => row.amountPaise.status === "conflict");
    return structured(disputed.length > 1 && disputed.every(row => {
      const actual = aligned.get(row);
      return actual?.amountPaise.status === "conflict" && actual.amountPaise.value === row.amountPaise.value
        && actual.reference.value === row.reference.value;
    }));
  }
  if (["incidentTime", "occurredAt", "sellerStatementTime", "secondEvent.occurredAt"].includes(field) && key.chronology.length) {
    const expected = key.chronology.filter(event => isUnknown(event.occurredAt));
    // A receipt time can coexist with an undated statement. Bind the date check to its annotated event source.
    const onlyUndated = expected.length === key.chronology.length;
    return structured(expected.length > 0 && (!onlyUndated || extraction.events.every(event => isUnknown(event.occurredAt)))
      && expected.every(event => {
        const anchors = new Set(event.description.refs.map(refKey));
        const matches = extraction.events.filter(actual => actual.description.refs.some(ref => anchors.has(refKey(ref))));
        return matches.length > 0 && matches.every(actual => isUnknown(actual.occurredAt));
      }));
  }
  const pattern = noteTopics[field];
  if (!pattern) throw new Error();
  return { method: "missingNoteTopic", passed: byTopic(pattern) };
}

function tally(numerator = 0, denominator = 0) {
  return { numerator, denominator };
}

function count(metric, condition) {
  metric.denominator++;
  if (condition) metric.numerator++;
}

function metrics() {
  return Object.fromEntries([
    "expectedPaymentsMatched", "extraReturnedPayments", "knownPaymentValuesExact", "matchedUnknownPaymentFieldsInvented",
    "validReturnedRefs", "returnedRefsAtAnnotatedLocations", "expectedPaymentFieldLocationsFound",
    "structuredUncertaintiesPreserved", "missingNoteTopicsMentioned",
    ...[...fields, "currency"].map(field => "exact_" + field),
  ].map(name => [name, tally()]));
}

function score(extraction, key, sources) {
  const scores = metrics();
  const aligned = alignPayments(key.transactions, extraction.transactions);
  scores.expectedPaymentsMatched = tally(aligned.size, key.transactions.length);
  scores.extraReturnedPayments = tally(extraction.transactions.length - aligned.size, extraction.transactions.length);
  for (const row of key.transactions) {
    const tx = aligned.get(row);
    for (const field of [...fields, "currency"]) {
      if (!row[field]) continue;
      const value = field === "currency" ? tx?.currency : tx?.[field]?.value;
      if (row[field].value !== null) {
        count(scores.knownPaymentValuesExact, row[field].value === value);
        count(scores["exact_" + field], row[field].value === value);
      } else if (tx) {
        count(scores.matchedUnknownPaymentFieldsInvented, value != null);
      }
      if (field === "currency") continue;
      const returned = new Set((tx?.[field]?.refs ?? []).map(refKey));
      for (const location of new Set(row[field].refs.map(refKey))) count(scores.expectedPaymentFieldLocationsFound, returned.has(location));
    }
  }
  const annotated = new Set(collectRefs(key).map(refKey));
  for (const ref of collectRefs(extraction)) {
    count(scores.validReturnedRefs, validRef(ref, sources));
    count(scores.returnedRefsAtAnnotatedLocations, annotated.has(refKey(ref)));
  }
  const uncertainties = key.uncertainties.map(({ field }) => {
    const result = uncertaintyCheck(field, key, extraction, aligned);
    count(result.method === "structured" ? scores.structuredUncertaintiesPreserved : scores.missingNoteTopicsMentioned, result.passed);
    return { field, ...result };
  });
  return { scores, uncertainties };
}

const apiErrors = {
  INVALID_INPUT: 400, TOO_LARGE: 413, UNSUPPORTED_MEDIA: 415, CONSENT_REQUIRED: 422, INVALID_MODEL_OUTPUT: 422,
  RATE_LIMITED: 429, PROVIDER_ERROR: 502, NOT_CONFIGURED: 503, PROVIDER_TIMEOUT: 504,
};

async function analyze(origin, caseId, sources, parseExtraction) {
  const operationId = randomUUID();
  let response;
  try {
    response = await localRequest(origin, "/api/analyze", evidenceForm(caseId, operationId, sources));
  } catch {
    return { error: "TRANSPORT_FAILURE", retryable: true };
  }
  const { data, status } = response;
  if (status !== 200) {
    const code = data?.error?.code;
    if (typeof code !== "string" || !Object.hasOwn(apiErrors, code) || apiErrors[code] !== status ||
        (data.operationId !== null && data.operationId !== operationId)) return { error: "INVALID_RESPONSE" };
    return { error: code, retryable: data.error.retryable === true && ["RATE_LIMITED", "PROVIDER_TIMEOUT", "PROVIDER_ERROR"].includes(code) };
  }
  if (data?.mode !== "live" || data.operationId !== operationId || !Number.isSafeInteger(data.durationMs) || data.durationMs < 0
      || !Array.isArray(data.warnings) || !data.warnings.every(w => typeof w === "string")) return { error: "INVALID_RESPONSE" };
  const parsed = parseExtraction(data.extraction);
  if (!parsed.success) return { error: "INVALID_RESPONSE" };
  const modelInfo = {};
  const modelId = /^(?:models\/)?gemini-[A-Za-z0-9.-]{1,100}$/;
  if (typeof data.modelId === "string" && modelId.test(data.modelId)) modelInfo.modelId = data.modelId;
  if (typeof data.modelVersion === "string" && (modelId.test(data.modelVersion) || /^v?\d[\d.-]{0,70}$/.test(data.modelVersion))) {
    modelInfo.modelVersion = data.modelVersion;
  }
  return { extraction: parsed.data, serverDurationMs: data.durationMs, ...modelInfo };
}

function summarize(cases) {
  const successful = cases.filter(row => row.status === "successful");
  const failed = cases.filter(row => row.status === "failed").length;
  const scores = metrics();
  for (const row of successful) {
    for (const [name, metric] of Object.entries(row.scores)) {
      scores[name].numerator += metric.numerator;
      scores[name].denominator += metric.denominator;
    }
  }
  return { selected: cases.length, attempted: successful.length + failed, successful: successful.length,
    failed, unattempted: cases.length - successful.length - failed, scores };
}

async function run({ origin, ids, retries }) {
  const cases = ids.map(caseId => ({ caseId, split: null, status: "unattempted", attempts: [] }));
  const report = { startedAt: new Date().toISOString(), humanSourceSupportAccuracy: "unmeasured", cases };
  let setupPhase = "ANNOTATIONS_UNAVAILABLE";
  try {
    const annotations = await jsonFile(new URL("./scenarios.json", import.meta.url));
    const hero = (await jsonFile(new URL("./ground-truth.json", import.meta.url))).cases[0];
    const keys = new Map(annotations.cases.map(key => [key.caseId,
      key.caseId === hero.caseId ? { ...key, ...hero, uncertainties: key.uncertainties } : key]));
    for (const row of cases) {
      const split = keys.get(row.caseId)?.promptTuning;
      if (!["development", "held_out"].includes(split)) throw new Error();
      row.split = split;
    }
    setupPhase = "FIXTURE_OR_SCHEMA_UNAVAILABLE";
    const originals = await loadInputs(ids);
    const { ValidatedExtractionSchema } = await import("../../lib/domain/schemas.ts");
    setupPhase = "HEALTH_UNAVAILABLE";
    const { data, status } = await localRequest(origin, "/api/health");
    if (status !== 200 || data?.analysisMode !== "live" || data.configured !== true || data.status !== "ok"
        || typeof data.catalogVersion !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(data.catalogVersion)) {
      report.stopReason = "LIVE_SERVER_NOT_READY";
    } else {
      report.catalogVersion = data.catalogVersion;
      let nextStart = 0;
      let invalidOutputs = 0;
      for (const row of cases) {
        let result;
        let caseStart;
        for (let i = 0; i <= retries; i++) {
          await sleep(Math.max(0, nextStart - performance.now()));
          const start = performance.now();
          caseStart ??= start;
          row.status = "failed";
          nextStart = start + intervalMs;
          result = await analyze(origin, row.caseId, originals.get(row.caseId), value => ValidatedExtractionSchema.safeParse(value));
          const latencyMs = Math.round(performance.now() - start);
          row.attempts.push({ latencyMs, outcome: result.error ?? "successful" });
          if (result.error === "RATE_LIMITED") nextStart = performance.now() + quotaWaitMs;
          if (!result.retryable) break;
        }
        row.latencyMs = Math.round(performance.now() - caseStart);
        if (result.error) {
          row.error = result.error;
          if (result.error === "INVALID_MODEL_OUTPUT" && ++invalidOutputs < 2) continue;
          report.stopReason = result.error;
          break;
        }
        invalidOutputs = 0;
        const { extraction, ...metadata } = result;
        Object.assign(row, metadata, score(extraction, keys.get(row.caseId), originals.get(row.caseId)), { status: "successful" });
      }
    }
  } catch {
    report.stopReason = cases.some(row => row.attempts.length || row.status !== "unattempted") ? "EVALUATOR_FAILURE" : setupPhase;
  }
  report.all = summarize(cases);
  report.development = summarize(cases.filter(row => row.split === "development"));
  report.holdout = summarize(cases.filter(row => row.split === "held_out"));
  console.log(JSON.stringify(report, null, 2));
  return report.all.successful === ids.length && !report.stopReason ? 0 : 1;
}

if (process.env.RUN_LIVE_EVAL !== "1") {
  console.error("Live evaluation requires RUN_LIVE_EVAL=1.");
  process.exitCode = 2;
} else {
  let config;
  try { config = options(); } catch {
    console.error("Invalid options. See tests/eval/AGENTS.md for supported origins, cases and retries.");
    process.exitCode = 2;
  }
  if (config) {
    try { process.exitCode = await run(config); } catch {
      console.error("The evaluator could not complete its report.");
      process.exitCode = 1;
    }
  }
}
