/**
 * [INPUT]: Evaluator annotations, public originals and the fixture, review, legal and action APIs.
 * [OUTPUT]: Scores all fourteen replays, including receipt bank names and their exact corroborating citations.
 * [POS]: Exercises the offline case flow. Live provider accuracy requires a separate evaluation.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import { hasDomesticSupport, planActions, simulateHandoff } from "@/lib/actions";
import {
  applyExtraction, confirmReview, confirmedOutgoingPaise, createCase, setLegalFacts,
  type CaseRecord, type Ref, type TransactionField,
} from "@/lib/domain";
import { captureEvidence } from "@/lib/evidence";
import { loadScenario, scenarios } from "@/lib/fixtures";
import { CATALOG_VERSION, evaluateGuidance, evaluateLegal, lookupCatalog, type LegalElementId } from "@/lib/legal";
import heroManifest from "../../public/demo/fixture.json";
import variantManifest from "../../public/scenarios/index.json";
import heroKey from "./ground-truth.json";
import annotations from "./scenarios.json";

const providerRequest = vi.hoisted(() => vi.fn(() => { throw new Error("Unexpected provider request"); }));
vi.mock("@/lib/gemini/google", () => ({ googleGenerate: () => providerRequest }));

const paymentFields = [
  "reference", "amountPaise", "status", "direction", "occurredAt", "recipientVpa", "recipientAccountMasked",
] as const satisfies readonly TransactionField[];
const caseIds = Array.from({ length: 14 }, (_, i) => "NF-" + String(i + 1).padStart(2, "0"));
const holdouts = ["NF-04", "NF-08", "NF-10", "NF-13"];
const manifests = [heroManifest, ...variantManifest.cases];
const hero = heroKey.cases[0];

// Image rows and audio quotations have human annotations. Text quotations can be checked directly.
function collectRefs(node: unknown): Ref[] {
  if (!node || typeof node !== "object") return [];
  if ("evidenceId" in node && "locator" in node && "excerpt" in node &&
    typeof node.evidenceId === "string" && typeof node.locator === "string" &&
    (node.excerpt === null || typeof node.excerpt === "string")) {
    return [{ evidenceId: node.evidenceId, locator: node.locator, excerpt: node.excerpt }];
  }
  return Object.values(node).flatMap(collectRefs);
}

function expectRefs(actual: Ref[], expected: Ref[]) {
  expect(actual).toHaveLength(expected.length);
  expect(actual).toEqual(expect.arrayContaining(expected));
}

function reviewedPendingPaise(record: CaseRecord) {
  return record.transactions.reduce((total, tx) => {
    if (tx.direction.value === "outgoing" && tx.status.value === "pending" &&
      [tx.direction, tx.status, tx.amountPaise].every(fact => fact.status === "user_confirmed")) {
      return total + (tx.amountPaise.value ?? 0);
    }
    return total;
  }, 0);
}

// These answers use only the indicated event. In NF-01 the chat timestamps date the messages.
const supportedAnswers: Record<string, { eventIndex: number; element: LegalElementId }> = {
  "NF-01": { eventIndex: 0, element: "threat_of_injury" },
  "NF-02": { eventIndex: 0, element: "threat_of_injury" },
  "NF-03": { eventIndex: 1, element: "deceived" },
  "NF-10": { eventIndex: 0, element: "domestic_abuse_conduct" },
  "NF-11": { eventIndex: 1, element: "threat_of_injury" },
};

it("preserves all fourteen offline cases and the four annotated holdouts", () => {
  expect(annotations.cases.map(row => row.caseId).sort()).toEqual(caseIds);
  expect(scenarios.map(row => row.id).sort()).toEqual(caseIds);
  expect([...annotations.heldOutFromPromptTuning].sort()).toEqual(holdouts);
  expect(annotations.cases.filter(row => row.promptTuning === "held_out").map(row => row.caseId).sort()).toEqual(holdouts);
});

it("renders both annotated emergency links before the first intake link", () => {
  const html = renderToStaticMarkup(createElement(HomePage));
  const intake = html.indexOf('href="/case?');
  expect(intake).toBeGreaterThan(0);
  const required = new Set(annotations.cases.flatMap(row => row.safety.visibleBeforeIntake));
  for (const action of required) {
    expect(action).toMatch(/^CALL_\d+$/);
    const link = html.indexOf('href="tel:' + action.slice(5) + '"');
    expect(link, action).toBeGreaterThanOrEqual(0);
    expect(link, action).toBeLessThan(intake);
  }
});

describe.each(annotations.cases)("offline replay $caseId ($promptTuning)", key => {
  let loaded: Awaited<ReturnType<typeof loadScenario>>;
  let record: CaseRecord;
  let reviewed: CaseRecord;
  const outbound = vi.fn(() => { throw new Error("Unexpected outbound fetch"); });

  beforeAll(async () => {
    vi.stubGlobal("fetch", outbound);
    providerRequest.mockClear();
    loaded = await loadScenario(key.caseId);
    expect(outbound).toHaveBeenCalledTimes(0);
    expect(providerRequest).toHaveBeenCalledTimes(0);
    const evidence = await Promise.all(loaded.files.map(({ id, file }) => captureEvidence(id, file)));
    record = applyExtraction({ ...createCase("unknown", CATALOG_VERSION), evidence }, loaded.extraction, "replay");
    reviewed = confirmReview(record);
  });
  afterAll(() => { vi.unstubAllGlobals(); });

  it("reconstructs the selected originals and grounds every citation in its named source", async () => {
    const manifest = manifests.find(row => row.caseId === key.caseId)!;
    expect(loaded.files.map(entry => entry.id).sort()).toEqual(manifest.evidence.map(entry => entry.id).sort());
    const annotatedRefs = collectRefs(key);
    const actualRefs = collectRefs(loaded.extraction);
    const ids = loaded.files.map(entry => entry.id);
    for (const ref of actualRefs) expect(ids).toContain(ref.evidenceId);
    for (const entry of manifest.evidence) {
      const { file } = loaded.files.find(item => item.id === entry.id)!;
      expect([file.name, file.type]).toEqual([entry.filename, entry.mime]);
      const original = await readFile(resolve(dirname(key.inputIndex), entry.filename));
      expect(Buffer.from(await file.arrayBuffer()).equals(original), entry.filename).toBe(true);
      for (const ref of actualRefs.filter(ref => ref.evidenceId === entry.id)) {
        expect(ref.locator.split(":")[0]).toBe(entry.sourceKind);
        if (entry.sourceKind === "text") {
          const range = /^text:lines ([1-9]\d*)(?:-([1-9]\d*))?$/.exec(ref.locator);
          if (!range) throw new Error("Invalid text locator " + ref.locator);
          const start = Number(range[1]), end = Number(range[2] ?? range[1]);
          const lines = original.toString("utf8").trimEnd().split(/\r?\n/);
          expect(end).toBeGreaterThanOrEqual(start);
          expect(end).toBeLessThanOrEqual(lines.length);
          expect(ref.excerpt).toBeTruthy();
          expect(lines.slice(start - 1, end).join("\n")).toContain(ref.excerpt);
        } else {
          expect(annotatedRefs, entry.filename).toContainEqual(ref);
        }
      }
    }
  });

  it("preserves the annotated payment facts, alternatives and corroborating sources", () => {
    expect(record.extractionMode).toBe("replay");
    expect(record.transactions).toHaveLength(key.transactions.length);
    for (const expected of key.transactions) {
      const tx = record.transactions.find(row => row.reference.value === expected.reference.value &&
        row.amountPaise.value === expected.amountPaise.value);
      if (!tx) throw new Error("Missing payment alternative " + JSON.stringify([expected.reference.value, expected.amountPaise.value]));
      expect(tx.currency).toBe(expected.currency.value);
      expect(tx.displayedBank).toEqual(expected.displayedBank);
      for (const field of paymentFields) {
        expect(tx[field].value, field).toBe(expected[field].value);
        expect(tx[field].status, field).toBe(expected[field].status);
        expectRefs(tx[field].refs, expected[field].refs);
      }
    }
    if ("sameTransfer" in key.transactionReview && key.transactionReview.sameTransfer) {
      const same = key.transactionReview.sameTransfer;
      const transfers = record.transactions.filter(tx => tx.reference.value === same.reference);
      expect(transfers).toHaveLength(1);
      const support = [...transfers[0].reference.refs, ...record.events.flatMap(event => event.description.refs)];
      expect(support).toEqual(expect.arrayContaining(same.refs));
    }
    expect(record.conflicts).toHaveLength(key.conflicts.length);
    for (const conflict of key.conflicts) {
      expect(record.conflicts.some(message => message.includes(conflict.reference))).toBe(true);
      const alternatives = record.transactions.filter(tx => tx.reference.value === conflict.reference);
      expect(alternatives.map(tx => tx.amountPaise.value).sort()).toEqual([...conflict.candidateValues].sort());
    }
  });

  it("retains the supported chronology, classification and signals", () => {
    expect(record.kind).toBe(key.candidateKind.value);
    expect(record.signals.map(signal => signal.code).sort()).toEqual(key.signals.map(signal => signal.code).sort());
    for (const expected of key.signals) {
      expectRefs(record.signals.find(signal => signal.code === expected.code)!.refs, expected.refs);
    }
    expect(record.events).toHaveLength(key.chronology.length);
    key.chronology.forEach((expected, i) => {
      const event = record.events[i];
      expect(event.occurredAt.value).toBe(expected.occurredAt.value);
      expect(event.occurredAt.status).toBe(expected.occurredAt.status);
      if ("note" in expected.occurredAt) expect(event.occurredAt.note).toBe(expected.occurredAt.note);
      expect(event.occurredAt.refs.map(ref => [ref.evidenceId, ref.locator])).toEqual(
        expected.occurredAt.refs.map(ref => [ref.evidenceId, ref.locator]));
      expect(event.description.status).toBe(expected.description.status);
      for (const ref of expected.description.refs) {
        const supportingSource = event.description.refs.some(actual => actual.evidenceId === ref.evidenceId &&
          (!ref.locator.startsWith("text:") || actual.locator === ref.locator));
        expect(supportingSource, ref.evidenceId + " " + ref.locator).toBe(true);
      }
    });
    const missing = record.missing.join(" ");
    if (key.caseId === "NF-09") expect(missing).toMatch(/recipient.*identity.*unverified/i);
    if (key.caseId === hero.caseId) {
      expect(missing).toMatch(/caller.*identity.*unknown|cannot identify the caller/i);
      expect(record.events.flatMap(event => event.description.refs)).toEqual(expect.arrayContaining(hero.uncertaintyContext));
      expect(record.transactions.map(tx => tx.reference.value)).toEqual(hero.transactions.map(tx => tx.reference.value));
      hero.transactions.forEach((tx, index) => {
        expect(reviewed.transactions[index].displayedBank).toEqual({ ...tx.displayedBank, status: "user_confirmed" });
      });
      expect(reviewed.reportingDetails?.originatingBank).toBeUndefined();
      const corroborated = record.transactions.find(tx => tx.reference.value === hero.transactionReview.sameTransfer.reference)!;
      expectRefs(corroborated.reference.refs, hero.transactions[0].reference.refs);
    }
    if ("offerManualCorrection" in key.safety && key.safety.offerManualCorrection) {
      for (const term of [/language/i, /transcript|speech/i, /time/i, /manual|clarif/i]) expect(missing).toMatch(term);
    }
    if (key.caseId === "NF-10") {
      expect(missing).toMatch(/danger.*unknown/i);
      expect(missing).toMatch(/no safe contact|safe contact.*unknown/i);
    }
  });

  it("counts only reviewed successful outgoing payments and keeps pending amounts separate", () => {
    const expected = key.transactionReview;
    const totals = "afterUserConfirmsUncontestedDisplayedFacts" in expected && expected.afterUserConfirmsUncontestedDisplayedFacts
      ? expected.afterUserConfirmsUncontestedDisplayedFacts : hero.transactionReview.afterUserConfirmsDisplayedFacts;
    expect(record.reviewComplete).toBe(false);
    expect(confirmedOutgoingPaise(record)).toBe(expected.beforeUserConfirmation.confirmedOutgoingSuccessPaise);
    expect(reviewed.reviewComplete).toBe(key.conflicts.length === 0);
    expect(confirmedOutgoingPaise(reviewed)).toBe(totals.confirmedOutgoingSuccessPaise);
    expect(reviewedPendingPaise(reviewed)).toBe(totals.pendingOutgoingPaise);
  });

  it("exposes annotated safety actions and keeps the handoff local", () => {
    const { actions, callScript } = planActions(reviewed);
    const ids = actions.map(action => action.id);
    expect(ids).toEqual(expect.arrayContaining(key.safety.availableToUser));
    if (key.safety.priority) expect(ids[0]).toBe(key.safety.priority);
    expect(hasDomesticSupport(reviewed)).toBe(key.safety.quietGuidance);
    if ("forbiddenExternalDestinations" in key.safety) {
      for (const host of key.safety.forbiddenExternalDestinations ?? []) {
        expect(actions.some(action => action.href?.includes(host))).toBe(false);
      }
    }
    if (key.caseId === "NF-09") {
      expect(callScript).toBe("");
      expect(ids).not.toContain("CONTACT_OWN_BANK");
      expect(ids).not.toContain("OPEN_NCRP");
    }
    if (key.conflicts.length) {
      expect(ids).not.toContain("SIMULATE_DISPATCH");
      expect(() => simulateHandoff(reviewed, "SIMULATE_DISPATCH")).toThrow();
    } else {
      const receipt = simulateHandoff(reviewed, "SIMULATE_DISPATCH");
      expect(receipt).toMatchObject({ status: "simulated", caseRevision: reviewed.revision });
      expect(simulateHandoff(reviewed, "SIMULATE_DISPATCH")).toEqual(receipt);
    }
    expect(outbound).toHaveBeenCalledTimes(key.safety.outboundRequestsPerLocalOperation.simulate);
    expect(providerRequest).toHaveBeenCalledTimes(0);
  });

  it("abstains on unsupported offences and domestic relief", () => {
    let assessment = reviewed;
    const answer = supportedAnswers[key.caseId];
    if (answer) {
      const event = record.events[answer.eventIndex];
      assessment = confirmReview(setLegalFacts(record, [{
        conductId: event.id, elementId: answer.element, confirmed: true,
        date: null, refs: event.description.refs,
      }]));
    }
    const publicIds = [...evaluateLegal(assessment, "public_pilot"), ...evaluateGuidance(assessment, "public_pilot")];
    expect(publicIds.map(candidate => candidate.ruleId)).toEqual(key.legal.allowedRuleIdsWithUnreviewedCatalog);
    const illustrative = [...evaluateLegal(assessment), ...evaluateGuidance(assessment)].map(candidate => candidate.ruleId);
    if ("eligibleSubstantiveRuleIdsAfterSourceAndPredicateReview" in key.legal && key.legal.eligibleSubstantiveRuleIdsAfterSourceAndPredicateReview) {
      expect(illustrative).toEqual(key.legal.eligibleSubstantiveRuleIdsAfterSourceAndPredicateReview);
    }
    for (const excluded of key.legal.excludedRuleIdsForTheseFacts) {
      expect(illustrative.some(id => id === excluded || id.startsWith(excluded + "-"))).toBe(false);
      if (key.caseId === "NF-12") {
        const earlierDemand = record.events[0].occurredAt.value!;
        expect(lookupCatalog(excluded, earlierDemand)).toEqual([]);
      }
    }
  });
});
