/**
 * [INPUT]: Zod validates the local case and the values shared with provider extraction.
 * [OUTPUT]: Validates sourced receipt facts, local reporting details, incident-linked legal facts and case history.
 * [POS]: Defines the evidence and review contracts used by extraction and case updates.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { z } from "zod";

export const limits = { events: 50, transactions: 30, signals: 30, refs: 8, excerpt: 300, notes: 50, text: 1000 } as const;

export function boundedText(max: number) {
  return z.string().min(1).max(max).refine(value => value.trim().length > 0 && [...value].every(char => {
    const n = char.charCodeAt(0);
    return n >= 32 && !(n >= 127 && n <= 159) && !(n >= 0x200b && n <= 0x200f)
      && !(n >= 0x202a && n <= 0x202e) && !(n >= 0x2066 && n <= 0x2069) && n !== 0xfeff;
  }), "Invalid text");
}

export const idSchema = z.string().min(1).max(128).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/);
export const kindValues = ["digital_arrest", "financial_fraud", "cyber_extortion", "domestic_crisis", "mixed", "unknown"] as const;
export const signalValues = ["claimed_authority", "payment_demand", "isolation_pressure", "threat", "identity_credential_use", "physical_danger", "domestic_abuse", "unclear"] as const;
export const paymentStatuses = ["success", "pending", "failed"] as const;
export const directions = ["outgoing", "incoming"] as const;

function validDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00)))?$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match;
  const year = Number(y), month = Number(m), day = Number(d);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year > 0 && day > 0 && day <= (monthDays[month - 1] ?? 0);
}

// A bare clock time has no incident date. A timestamp needs its own explicit offset.
export const dateSchema = z.string().max(45).transform(value =>
  value.replace(/^(\d{4}-\d{2}-\d{2})[ T]([0-9:.]+) IST$/, "$1T$2+05:30")
).refine(validDate, "Invalid incident date");

function validLocator(value: string) {
  if (/^image:\S.*$/.test(value) || value === "audio:whole") return true;
  const lines = /^text:lines ([1-9]\d{0,6})(?:-([1-9]\d{0,6}))?$/.exec(value);
  if (lines) return +lines[1] <= +(lines[2] ?? lines[1]);
  const time = /^audio:(\d{2,3}):([0-5]\d)-(\d{2,3}):([0-5]\d)$/.exec(value);
  return !!time && +time[1] * 60 + +time[2] <= +time[3] * 60 + +time[4];
}

export const RefSchema = z.object({
  evidenceId: idSchema,
  locator: boundedText(160).refine(validLocator, "Invalid locator"),
  excerpt: boundedText(limits.excerpt).nullable(),
}).strict();
export type Ref = z.infer<typeof RefSchema>;

export function uniqueRefs(refs: readonly Ref[]): Ref[] {
  const byKey = new Map<string, Ref>();
  for (const ref of refs) byKey.set(JSON.stringify([ref.evidenceId, ref.locator, ref.excerpt]), ref);
  return [...byKey.values()];
}
export const refsSchema = z.array(RefSchema).max(limits.refs).transform(uniqueRefs);
const factStatusSchema = z.enum(["extracted", "user_confirmed", "user_entered", "conflict", "unknown"]);
export type Fact<T> = { value: T | null; refs: Ref[]; status: z.infer<typeof factStatusSchema>; note?: string };

export function FactSchema<S extends z.ZodTypeAny>(value: S) {
  return z.object({
    value: value.nullable(), refs: refsSchema, status: factStatusSchema, note: boundedText(limits.text).optional(),
  }).strict().refine(fact => {
    if (!("value" in fact)) return false;
    if (fact.value === null) return fact.status === "unknown" && fact.refs.length === 0;
    if (fact.status === "unknown") return false;
    if (fact.status === "user_entered") return fact.refs.length === 0;
    return fact.status === "conflict" || fact.refs.length > 0;
  }, "Invalid fact provenance");
}

export const EvidenceSchema = z.object({
  id: idSchema, filename: boundedText(255), mime: boundedText(128),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  sha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
  capturedAt: dateSchema.refine(value => value.includes("T"), "Missing capture time"),
  timeSource: z.literal("device_unverified"), sourceKind: z.enum(["image", "audio", "text"]),
  derivedFrom: idSchema.optional(),
}).strict();
export type Evidence = z.infer<typeof EvidenceSchema>;

export const transactionValues = {
  amountPaise: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  reference: z.string().min(1).max(128).regex(/^[A-Za-z0-9][A-Za-z0-9_./-]*$/),
  recipientVpa: z.string().max(128).regex(/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$/),
  recipientAccountMasked: boundedText(128),
  displayedBank: boundedText(128),
  occurredAt: dateSchema, status: z.enum(paymentStatuses), direction: z.enum(directions),
};
export type TransactionField = keyof typeof transactionValues;
export const transactionFields = Object.keys(transactionValues) as TransactionField[];
export const TransactionSchema = z.object({
  id: idSchema, currency: z.literal("INR"),
  amountPaise: FactSchema(transactionValues.amountPaise), reference: FactSchema(transactionValues.reference),
  recipientVpa: FactSchema(transactionValues.recipientVpa), recipientAccountMasked: FactSchema(transactionValues.recipientAccountMasked),
  displayedBank: FactSchema(transactionValues.displayedBank).optional(),
  occurredAt: FactSchema(dateSchema), status: FactSchema(transactionValues.status), direction: FactSchema(transactionValues.direction),
}).strict();
export type Transaction = z.infer<typeof TransactionSchema>;

export const eventValues = { occurredAt: dateSchema, description: boundedText(limits.text) };
export type EventField = keyof typeof eventValues;
export const EventSchema = z.object({
  id: idSchema, occurredAt: FactSchema(dateSchema), description: FactSchema(eventValues.description),
}).strict();
export type Event = z.infer<typeof EventSchema>;

export const SignalSchema = z.object({
  code: z.enum(signalValues), refs: refsSchema.refine(refs => refs.length > 0, "Missing signal evidence"),
  description: boundedText(limits.text),
}).strict();
export type Signal = z.infer<typeof SignalSchema>;

export const LegalFactSchema = z.object({
  elementId: idSchema, conductId: idSchema, date: dateSchema.nullable(), refs: refsSchema, confirmed: z.boolean(),
}).strict().refine(fact => fact.confirmed || fact.refs.length > 0, "Missing legal fact evidence or confirmation");
export type LegalFact = z.infer<typeof LegalFactSchema>;

export const ReportingDetailsSchema = z.object({
  originatingBank: boundedText(128).optional(),
  paymentMethod: boundedText(128).optional(),
  safeContact: boundedText(256).optional(),
  relationship: boundedText(256).optional(),
  reportedConduct: boundedText(limits.text).optional(),
  requestedRelief: boundedText(limits.text).optional(),
}).strict();
export type ReportingDetails = z.infer<typeof ReportingDetailsSchema>;

const historyBase = { revision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER) };
const priorFact = FactSchema(z.union([boundedText(limits.text), z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)]));
const HistoryEntrySchema = z.discriminatedUnion("collection", [
  z.object({ ...historyBase, collection: z.literal("events"), id: idSchema, field: z.enum(["description", "occurredAt"]), previous: priorFact }).strict(),
  z.object({ ...historyBase, collection: z.literal("transactions"), id: idSchema, field: z.enum(["amountPaise", "reference", "recipientVpa", "recipientAccountMasked", "displayedBank", "occurredAt", "status", "direction"]), previous: priorFact }).strict(),
  z.object({ ...historyBase, collection: z.literal("legalFacts"), previous: z.array(LegalFactSchema).max(100) }).strict(),
]);
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;
export const notesSchema = z.array(boundedText(limits.text)).max(limits.notes);

const extractionFields = z.object({
  kind: z.enum(kindValues), events: z.array(EventSchema).max(limits.events),
  transactions: z.array(TransactionSchema).max(limits.transactions), signals: z.array(SignalSchema).max(limits.signals),
  missing: notesSchema, conflicts: notesSchema,
}).strict();

function distinctIds(rows: readonly { id: string }[]) {
  return new Set(rows.map(row => row.id)).size === rows.length;
}

function extractionFact(fact: Fact<string | number> | undefined) {
  return fact === undefined || fact.value === null || ((fact.status === "extracted" || fact.status === "conflict") && fact.refs.length > 0);
}

export const ValidatedExtractionSchema = extractionFields.refine(data =>
  distinctIds(data.events) && distinctIds(data.transactions), "Duplicate ID"
).refine(data =>
  data.events.every(event => extractionFact(event.occurredAt) && extractionFact(event.description))
  && data.transactions.every(tx => transactionFields.every(field => extractionFact(tx[field]))),
  "Invalid extraction provenance",
);

export const CaseRecordSchema = extractionFields.extend({
  schemaVersion: z.literal("1.0"), caseId: idSchema,
  revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER), evidence: z.array(EvidenceSchema).max(100),
  reviewComplete: z.boolean(), extractionMode: z.enum(["live", "replay", "manual"]), catalogVersion: boundedText(128),
  reportingDetails: ReportingDetailsSchema.optional(),
  legalFacts: z.array(LegalFactSchema).max(100).optional(), revisionHistory: z.array(HistoryEntrySchema).max(10000).optional(),
}).strict().refine(record => [record.evidence, record.events, record.transactions].every(distinctIds), "Duplicate ID").refine(record => {
  const ids = new Set(record.evidence.map(item => item.id));
  const selected = (refs: Ref[]) => refs.every(ref => ids.has(ref.evidenceId));
  return record.evidence.every(item => item.derivedFrom === undefined || (item.derivedFrom !== item.id && ids.has(item.derivedFrom)))
    && record.signals.every(signal => selected(signal.refs))
    && record.events.every(event => selected(event.description.refs) && selected(event.occurredAt.refs))
    && record.transactions.every(tx => transactionFields.every(field => selected(tx[field]?.refs ?? [])))
    && (record.legalFacts ?? []).every(fact => selected(fact.refs))
    && (record.revisionHistory ?? []).every(entry => entry.collection === "legalFacts"
      ? entry.previous.every(fact => selected(fact.refs)) : selected(entry.previous.refs));
}, "Unknown evidence");
export type CaseRecord = z.infer<typeof CaseRecordSchema>;
export type ValidatedExtraction = z.infer<typeof ValidatedExtractionSchema>;

export const LegalCandidateSchema = z.object({
  ruleId: idSchema, act: boundedText(256), section: boundedText(128),
  sourceUrl: z.string().max(2048).url().regex(/^https:\/\//),
  sourceVersion: boundedText(128), refs: refsSchema, reason: boundedText(limits.text), state: z.enum(["possible", "needs_more_facts"]),
}).strict();
export type LegalCandidate = z.infer<typeof LegalCandidateSchema>;
