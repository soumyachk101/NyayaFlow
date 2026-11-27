/**
 * [INPUT]: Reads the reviewed case, explicit incident answers, pinned fixture digests and dated statutory rules.
 * [OUTPUT]: Exposes CATALOG_VERSION, lookupCatalog, resolveCatalogEntry, review questions, evaluateLegal and evaluateGuidance.
 * [POS]: Converts confirmed incident elements into source-linked possible provisions for review and export.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import fixtures from "../../data/legal/synthetic-evidence.json";
import { hasCurrentReview } from "../actions";
import { CaseRecordSchema, uniqueRefs, type CaseRecord, type LegalCandidate, type LegalFact } from "../domain/schemas";
import { activeOn, caseRules, CATALOG_VERSION, indianDate, type CatalogEntry, type LegalAudience } from "./catalog";
import { LEGAL_REVIEW_QUESTIONS } from "./questions";

export { CATALOG_VERSION, lookupCatalog, resolveCatalogEntry, type CatalogEntry, type LegalAudience } from "./catalog";
export { LEGAL_REVIEW_QUESTIONS, type LegalReviewQuestion, type LegalElementId } from "./questions";

const elements = new Set<string>(LEGAL_REVIEW_QUESTIONS.map(item => item.elementId));
const refKey = (ref: LegalFact["refs"][number]) => JSON.stringify([ref.evidenceId, ref.locator, ref.excerpt]);

function syntheticEvidence(record: CaseRecord) {
  return record.evidence.length > 0 && fixtures.some(scenario => record.evidence.every(item =>
    !item.derivedFrom && item.mime.startsWith(item.sourceKind + "/") && scenario.evidence.some(original =>
      original.mime === item.mime && original.size === item.size && original.sha256 === item.sha256.toLowerCase()
    )
  ));
}

type Incident = {
  id: string;
  date: string;
  facts: Map<string, LegalFact[]>;
  fixtureBacked: boolean;
};

function reviewedIncidents(record: CaseRecord): Incident[] {
  const result: Incident[] = [];
  const media = new Map(record.evidence.filter(item => item.mime.startsWith(item.sourceKind + "/"))
    .map(item => [item.id, item.sourceKind]));
  for (const event of record.events) {
    if (!event.description.value) continue;
    const answers = record.legalFacts?.filter(fact => fact.conductId === event.id) ?? [];
    if (!answers.length) continue;
    const dates = new Set(answers.map(fact => indianDate(fact.date)));
    if (event.occurredAt.value) dates.add(indianDate(event.occurredAt.value));
    const [date] = dates;
    if (!date || dates.size !== 1) continue;
    const sources = new Set([...event.description.refs, ...event.occurredAt.refs].map(refKey));
    const facts = new Map<string, LegalFact[]>();
    for (const answer of answers) {
      if (!elements.has(answer.elementId) || !answer.confirmed) continue;
      // An empty ref list is the person's explicit answer for this event. A cited answer must
      // point into a source reviewed for this same event, with a locator for that media type.
      if (answer.refs.some(ref => !sources.has(refKey(ref)) || !ref.locator.startsWith(media.get(ref.evidenceId) + ":"))) continue;
      const previous = facts.get(answer.elementId) ?? [];
      previous.push(answer);
      facts.set(answer.elementId, previous);
    }
    const fixtureBacked = event.description.status === "user_confirmed" && event.description.refs.length > 0 &&
      event.description.refs.every(ref => ref.locator.startsWith(media.get(ref.evidenceId) + ":"));
    result.push({ id: event.id, date, facts, fixtureBacked });
  }
  return result;
}

function supportingAnswers(rule: CatalogEntry, incident: Incident) {
  const required = [...rule.requiredSignals];
  // Before the extent amendment the central PWDVA excluded the former State of J&K.
  if (rule.sourceId === "pwdva" && incident.date < "2019-10-31") required.push(["outside_former_jk"]);
  if (rule.excludedSignals.some((id: string) => incident.facts.has(id))) return;
  const selected: LegalFact[] = [];
  for (const alternatives of required) {
    const answers = alternatives.flatMap(id => incident.facts.get(id) ?? []);
    if (!answers.length) return;
    selected.push(...answers);
  }
  return selected;
}

function evaluate(record: CaseRecord, audience: LegalAudience, offences: boolean): LegalCandidate[] {
  if (record.catalogVersion !== CATALOG_VERSION || !record.reviewComplete || !record.legalFacts?.length) return [];
  const parsed = CaseRecordSchema.safeParse(record);
  if (!parsed.success || !hasCurrentReview(parsed.data)) return [];
  const cases = reviewedIncidents(parsed.data);
  const illustrative = audience === "synthetic_demo" && syntheticEvidence(parsed.data);
  const candidates: LegalCandidate[] = [];
  for (const rule of caseRules) {
    if ((rule.category === "offence") !== offences) continue;
    for (const incident of cases) {
      if (!activeOn(rule, incident.date, illustrative && incident.fixtureBacked)) continue;
      const answers = supportingAnswers(rule, incident);
      if (!answers) continue;
      const refs = uniqueRefs(answers.flatMap(answer => answer.refs));
      // The shared candidate contract holds at most eight refs. Never discard part of the support.
      if (refs.length > 8) continue;
      const label = rule.reviewStatus === "source_checked" ? "Illustrative, not lawyer reviewed. " : "";
      const account = answers.some(answer => !answer.refs.length) ? " Includes an explicitly confirmed personal account." : "";
      candidates.push({
        ruleId: rule.id, act: rule.act, section: rule.section, sourceUrl: rule.officialSourceUrl,
        sourceVersion: rule.sourceEdition, refs, state: "possible",
        reason: label + rule.applicabilityNote + account + ` Incident ${incident.id}, ${incident.date}, case revision ${record.revision}.`,
      });
      break;
    }
  }
  return candidates;
}

export function evaluateLegal(record: CaseRecord, audience: LegalAudience = "synthetic_demo"): LegalCandidate[] {
  return evaluate(record, audience, true);
}

export function evaluateGuidance(record: CaseRecord, audience: LegalAudience = "synthetic_demo"): LegalCandidate[] {
  return evaluate(record, audience, false);
}
