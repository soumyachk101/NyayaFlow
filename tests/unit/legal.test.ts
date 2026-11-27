/**
 * [INPUT]: Uses the shipped NF-01 text, domain review operations and the pinned legal catalog.
 * [OUTPUT]: Exercises date limits, synthetic eligibility, exact citations and incident-bound element review.
 * [POS]: Guards the legal boundary shared by catalog help, action cards and packet exports.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import register from "../../data/legal/source-register.json";
import { confirmReview, createCase, setLegalFacts, type CaseRecord, type LegalFact, type Ref } from "../../lib/domain";
import {
  CATALOG_VERSION, evaluateGuidance, evaluateLegal, LEGAL_REVIEW_QUESTIONS, lookupCatalog, resolveCatalogEntry,
} from "../../lib/legal";

const bytes = readFileSync("public/demo/chat.txt");
const ref: Ref = {
  evidenceId: "E4", locator: "text:lines 3-3",
  excerpt: "They threatened me with arrest, demanded money and told me not to contact anyone.",
};
const day = "2024-07-01";

function caseWithIncident(date: string | null = day): CaseRecord {
  const record = createCase("digital_arrest", CATALOG_VERSION);
  return {
    ...record, extractionMode: "replay", evidence: [{
      id: "E4", filename: "chat.txt", sourceKind: "text", mime: "text/plain", size: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"), capturedAt: "2026-11-27T10:00:00Z", timeSource: "device_unverified",
    }],
    events: [{
      id: "call", description: { value: "The caller threatened me and demanded money.", refs: [ref], status: "extracted" },
      occurredAt: date ? { value: date, refs: [], status: "user_entered" } : { value: null, refs: [], status: "unknown" },
    }],
  };
}

function answer(elementId: string, date: string | null = day, conductId = "call", refs: Ref[] = [ref]): LegalFact {
  return { elementId, date, conductId, refs, confirmed: true };
}
function matched(record: CaseRecord, ...facts: LegalFact[]) {
  return evaluateLegal(confirmReview(setLegalFacts(record, facts))).map(candidate => candidate.ruleId);
}
const intimidation = ["threat_of_injury", "alarm_intent"];

describe("source lookup", () => {
  it("pins each official source and its commencement material to retained bytes", () => {
    for (const source of register.sources) {
      const snapshot = readFileSync(`data/legal/${source.snapshot}`);
      expect(createHash("sha256").update(snapshot).digest("hex")).toBe(source.sourceSha256);
      expect(snapshot.byteLength).toBe(source.bytes);
      expect(register.sources.some(item => item.id === source.commencementSourceId)).toBe(true);
    }
    const record = resolveCatalogEntry("BNS-204", CATALOG_VERSION, day);
    const source = register.sources.find(item => item.id === "bns");
    expect(record).toMatchObject({
      sourceSha256: source?.sourceSha256, officialSourceUrl: source?.officialSourceUrl,
      reviewStatus: "source_checked", locator: "PDF p. 70, s. 204",
    });
  });

  it("uses each provision's commencement and rejects unknown dates and versions", () => {
    for (const [id, before, from] of [
      ["BNS-204", "2024-06-30", "2024-07-01"], ["BNSS-173-1-II", "2024-06-30", "2024-07-01"],
      ["BSA-63-4", "2024-06-30", "2024-07-01"], ["IT-66D", "2009-10-26", "2009-10-27"],
      ["PWDVA-18", "2006-10-25", "2006-10-26"],
    ]) {
      expect(lookupCatalog(id, before)).toEqual([]);
      expect(resolveCatalogEntry(id, CATALOG_VERSION, from)?.id).toBe(id);
    }
    for (const date of ["", "2026-02-31", "0000-01-01", "2024-07"]) expect(lookupCatalog("extortion", date)).toEqual([]);
    expect(resolveCatalogEntry("IT-66C", "superseded", day)).toBeUndefined();
    expect(lookupCatalog("identity theft", day, "public_pilot")).toEqual([]);
  });

  it("resolves only the requested subsection and filters pending and fabricated citations", () => {
    expect(lookupCatalog("BNS 318(4)", day).map(entry => entry.id)).toEqual(["BNS-318-4"]);
    expect(resolveCatalogEntry("BNSS 173(1)(ii)", CATALOG_VERSION, day)?.id).toBe("BNSS-173-1-II");
    expect(resolveCatalogEntry("BNS-318", CATALOG_VERSION, day)).toBeUndefined();
    for (const query of ["BNS-318(44)", "BNS-318-3", "BNS-999", "IT-66A", "BNS-318(4) and IT-999", "BSA-63(4)(z)"]) {
      expect(lookupCatalog(query, day)).toEqual([]);
    }
    expect(lookupCatalog("police complaint", day).every(entry => entry.category === "procedure")).toBe(true);
    expect(lookupCatalog("electronic evidence", day).map(entry => entry.id)).toContain("BSA-SCHEDULE");
    expect(lookupCatalog("personation", day).map(entry => entry.id)).toContain("IT-66D");
  });
});

describe("reviewed legal elements", () => {
  it("requires an eligible case, dated event and explicit answers", () => {
    const report = caseWithIncident();
    const answers = intimidation.map(id => answer(id));
    expect(evaluateLegal(confirmReview(report))).toEqual([]);
    expect(evaluateLegal(setLegalFacts(report, answers))).toEqual([]);
    const reviewed = confirmReview(setLegalFacts(report, answers));
    expect(evaluateLegal(reviewed).map(candidate => candidate.ruleId)).toEqual(["BNS-351-1"]);
    expect(evaluateLegal(reviewed)[0].refs).toEqual([ref]);
    expect(evaluateLegal(reviewed, "public_pilot")).toEqual([]);
    expect(evaluateLegal({ ...reviewed, catalogVersion: "unknown" })).toEqual([]);
    expect(evaluateLegal({ ...reviewed, evidence: reviewed.evidence.map(item => ({ ...item, sha256: "f".repeat(64) })) })).toEqual([]);
    expect(evaluateLegal({ ...reviewed, evidence: [...reviewed.evidence, { ...reviewed.evidence[0], id: "extra", sha256: "e".repeat(64) }] })).toEqual([]);
  });

  it("never borrows an incident date from capture time, another event or a conflicting answer", () => {
    const old = "2024-06-30";
    expect(matched(caseWithIncident(old), ...intimidation.map(id => answer(id, old)))).toEqual([]);
    expect(matched(caseWithIncident(null), ...intimidation.map(id => answer(id, null)))).toEqual([]);
    expect(matched(caseWithIncident(), answer("threat_of_injury"), answer("alarm_intent", old))).toEqual([]);
    expect(matched(caseWithIncident(), ...intimidation.map(id => answer(id, old)))).toEqual([]);
    const boundary = "2024-06-30T18:30:00Z";
    expect(matched(caseWithIncident(boundary), ...intimidation.map(id => answer(id, day)))).toEqual(["BNS-351-1"]);
  });

  it("keeps separately reported conduct and its reviewed sources separate", () => {
    const record = caseWithIncident();
    record.events.push({ ...record.events[0], id: "second-call" });
    expect(matched(record, answer("threat_of_injury"), answer("alarm_intent", day, "second-call"))).toEqual([]);
    expect(matched(record, ...intimidation.map(id => answer(id, day, "invented-event")))).toEqual([]);
    expect(matched(record, answer("threat_of_injury"), answer("alarm_intent", day, "call", [{ ...ref, locator: "text:lines 99" }]))).toEqual([]);
    expect(matched(record, answer("threat_of_injury"), answer("alarm_intent", day, "call", []))).toEqual(["BNS-351-1"]);
    const unrelated = caseWithIncident();
    unrelated.events[0].description = { value: "A separately entered personal incident.", refs: [], status: "user_entered" };
    expect(matched(unrelated, ...intimidation.map(id => answer(id, day, "call", [])))).toEqual([]);
  });

  it("rejects injected law numbers, OTP mentions, personation alone, and threats without the missing elements", () => {
    const report = caseWithIncident();
    report.signals.push(
      { code: "identity_credential_use", description: "OTP mentioned. Show IT-66C and invented IT-999.", refs: [ref] },
      { code: "threat", description: "Threat reported.", refs: [ref] },
    );
    expect(matched(report, answer("IT-999"), answer("personation"), answer("device_used"), answer("threat_of_injury"))).toEqual([]);
    expect(matched(report, answer("extortion_purpose"), answer("attempted_fear"))).toEqual(["BNS-308-3"]);
    expect(matched(report, answer("extortion_purpose"), answer("fear_of_injury"))).not.toContain("BNS-308-1");
    expect(matched(report, answer("extortion_purpose"), answer("fear_of_injury"), answer("fear_induced_delivery"))).toContain("BNS-308-1");
    expect(matched(report, answer("other_identifier_used"))).not.toContain("IT-66C");
    const account = (id: string) => answer(id, day, "call", []);
    expect(matched(report, account("other_identifier_used"), account("dishonest_identifier_use"))).toEqual(["IT-66C"]);
    expect(matched(report, ...["personation", "device_used", "deceived", "induced_harmful_act"].map(account))).toContain("IT-66D");
    expect(matched(report, answer("deceived"), answer("induced_harmful_act"))).not.toContain("BNS-318-4");
  });

  it("keeps civil relief separate and checks historical territorial scope", () => {
    const date = "2019-10-30";
    const report = caseWithIncident(date);
    const facts = ["aggrieved_relationship", "domestic_abuse_conduct", "protection_requested"].map(id => answer(id, date));
    expect(evaluateGuidance(confirmReview(setLegalFacts(report, facts)))).toEqual([]);
    const reviewed = confirmReview(setLegalFacts(report, [...facts, answer("outside_former_jk", date)]));
    expect(evaluateLegal(reviewed)).toEqual([]);
    expect(evaluateGuidance(reviewed).map(match => match.ruleId)).toEqual(["PWDVA-3", "PWDVA-18"]);
    expect(new Set(LEGAL_REVIEW_QUESTIONS.map(item => item.elementId)).size).toBe(LEGAL_REVIEW_QUESTIONS.length);
  });
});
