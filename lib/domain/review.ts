/**
 * [INPUT]: Validated extractions, case evidence and explicit user edits or review decisions.
 * [OUTPUT]: Immutable revisions for payment facts and local reporting details, fact history, conflict resolution and confirmed outgoing totals.
 * [POS]: Reconciles manual and extracted rows before confirmation. Each edit invalidates the previous review.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import {
  CaseRecordSchema, EventSchema, LegalFactSchema, TransactionSchema, ValidatedExtractionSchema, transactionFields,
  type CaseRecord, type Event, type EventField, type Fact, type HistoryEntry, type LegalFact, type Ref,
  type ReportingDetails, type Transaction, type TransactionField, type ValidatedExtraction,
} from "./schemas";
import { normalizeTransactions, selectTransaction } from "./transactions";

export function createCase(kind: CaseRecord["kind"], catalogVersion: string): CaseRecord {
  return CaseRecordSchema.parse({
    schemaVersion: "1.0", caseId: globalThis.crypto.randomUUID(), revision: 1, kind, catalogVersion,
    evidence: [], events: [], transactions: [], signals: [], missing: [], conflicts: [], reviewComplete: false, extractionMode: "manual",
  });
}

type Change = Partial<Pick<CaseRecord, keyof ValidatedExtraction | "extractionMode" | "legalFacts" | "reportingDetails">>;
type Scalar = string | number;

function factChanged(previous: Fact<Scalar>, current: Fact<Scalar> | undefined, completingReview: boolean) {
  return !current || previous.value !== current.value || previous.note !== current.note
    || (!completingReview && previous.status !== current.status)
    || JSON.stringify(previous.refs) !== JSON.stringify(current.refs);
}

function revise(record: CaseRecord, patch: Change, reviewComplete = false): CaseRecord {
  const revision = record.revision + 1;
  const history: HistoryEntry[] = [];
  if (patch.events) {
    const next = new Map(patch.events.map(event => [event.id, event]));
    for (const event of record.events) {
      for (const field of ["occurredAt", "description"] as const) {
        const previous = event[field];
        if (factChanged(previous, next.get(event.id)?.[field], reviewComplete)) {
          history.push({ revision, collection: "events", id: event.id, field, previous });
        }
      }
    }
  }
  if (patch.transactions) {
    const next = new Map(patch.transactions.map(tx => [tx.id, tx]));
    for (const tx of record.transactions) {
      for (const field of transactionFields) {
        const previous = tx[field];
        if (previous && factChanged(previous, next.get(tx.id)?.[field], reviewComplete)) {
          history.push({ revision, collection: "transactions", id: tx.id, field, previous });
        }
      }
    }
  }
  if ("legalFacts" in patch && record.legalFacts?.length && JSON.stringify(record.legalFacts) !== JSON.stringify(patch.legalFacts)) {
    history.push({ revision, collection: "legalFacts", previous: record.legalFacts });
  }
  return CaseRecordSchema.parse({
    ...record, ...patch, revision, reviewComplete,
    ...(history.length ? { revisionHistory: [...(record.revisionHistory ?? []), ...history] } : {}),
  });
}

export function applyExtraction(record: CaseRecord, extraction: ValidatedExtraction, mode: CaseRecord["extractionMode"]): CaseRecord {
  const data = ValidatedExtractionSchema.parse(extraction);
  const { transactions, conflicts } = normalizeTransactions(data.transactions);
  return revise(record, {
    ...data, transactions, conflicts: [...new Set([...data.conflicts, ...conflicts])], extractionMode: mode, legalFacts: undefined,
  });
}

function editedFact<T extends Scalar>(previous: Fact<T>, value: T | null, supplied?: readonly Ref[]): Fact<T> {
  // Changing a value severs support from its old excerpt unless the user supplies fresh support.
  const refs = supplied ? [...supplied] : value === previous.value ? previous.refs : [];
  if (value === null && refs.length) throw new Error("An unknown fact cannot cite evidence.");
  const status = value === null ? "unknown" : refs.length ? "user_confirmed" : "user_entered";
  return { value, refs, status, ...(previous.value === value && previous.note ? { note: previous.note } : {}) };
}

export function editEventFact<K extends EventField>(
  record: CaseRecord, eventId: string, field: K, value: Event[K]["value"], refs?: readonly Ref[],
): CaseRecord {
  const row = record.events.find(event => event.id === eventId);
  if (!row) throw new Error("Unknown event.");
  const updated = EventSchema.parse({ ...row, [field]: editedFact(row[field], value, refs) });
  return revise(record, { events: record.events.map(event => event.id === row.id ? updated : event) });
}

function updateTransactions(record: CaseRecord, rows: Transaction[]) {
  const previousLabels = new Set(normalizeTransactions(record.transactions).conflicts);
  const normalized = normalizeTransactions(rows);
  const reported = record.conflicts.filter(conflict => !previousLabels.has(conflict));
  return revise(record, {
    transactions: normalized.transactions, conflicts: [...new Set([...reported, ...normalized.conflicts])],
  });
}

export function editTransactionFact<K extends TransactionField>(
  record: CaseRecord, transactionId: string, field: K, value: NonNullable<Transaction[K]>["value"], refs?: readonly Ref[],
): CaseRecord {
  const row = record.transactions.find(tx => tx.id === transactionId);
  if (!row) throw new Error("Unknown transaction.");
  const previous = row[field] ?? { value: null, refs: [], status: "unknown" as const };
  const updated = TransactionSchema.parse({ ...row, [field]: editedFact<Scalar>(previous, value, refs) });
  return updateTransactions(record, record.transactions.map(tx => tx.id === row.id ? updated : tx));
}

export function resolveTransactionConflict(record: CaseRecord, reference: string, keepTransactionId: string): CaseRecord {
  const group = record.transactions.filter(tx => tx.reference.value === reference);
  const selected = group.find(tx => tx.id === keepTransactionId);
  if (group.length < 2 || !selected) throw new Error("Unknown transaction alternative.");
  const retained = selectTransaction(group, selected);
  const rows = record.transactions.flatMap(tx => {
    if (tx.id === selected.id) return [retained];
    return tx.reference.value === reference ? [] : [tx];
  });
  return updateTransactions(record, rows);
}

export function resolveReportedConflict(record: CaseRecord, conflict: string): CaseRecord {
  if (!record.conflicts.includes(conflict)) throw new Error("Unknown conflict.");
  if (normalizeTransactions(record.transactions).conflicts.includes(conflict)) throw new Error("Select a transaction alternative.");
  return revise(record, { conflicts: record.conflicts.filter(entry => entry !== conflict) });
}

export function editCaseKind(record: CaseRecord, kind: CaseRecord["kind"]): CaseRecord {
  return revise(record, { kind });
}

export function setReportingDetail(record: CaseRecord, field: keyof ReportingDetails, value: string | null): CaseRecord {
  const reportingDetails = { ...record.reportingDetails };
  const next = value?.trim() || undefined;
  if (reportingDetails[field] === next) return record;
  if (next === undefined) delete reportingDetails[field];
  else reportingDetails[field] = next;
  return revise(record, { reportingDetails: Object.keys(reportingDetails).length ? reportingDetails : undefined });
}

export function setLegalFacts(record: CaseRecord, facts: readonly LegalFact[]): CaseRecord {
  return revise(record, { legalFacts: facts.map(fact => LegalFactSchema.parse(fact)) });
}

function confirm<T extends Scalar>(fact: Fact<T>): Fact<T> {
  return fact.status === "extracted" ? { ...fact, status: "user_confirmed" } : fact;
}

export function confirmReview(record: CaseRecord): CaseRecord {
  if (record.reviewComplete || record.conflicts.length) return record;
  if (record.transactions.some(tx => transactionFields.some(field => tx[field]?.status === "conflict"))
    || record.events.some(event => event.occurredAt.status === "conflict" || event.description.status === "conflict")) return record;
  const normalized = normalizeTransactions(record.transactions);
  if (normalized.conflicts.length) return revise(record, normalized);
  const events = record.events.map(event => ({ ...event, description: confirm(event.description), occurredAt: confirm(event.occurredAt) }));
  const transactions = normalized.transactions.map(tx => ({
    ...tx, ...Object.fromEntries(transactionFields.flatMap(field => {
      const fact = tx[field];
      return fact ? [[field, confirm<Scalar>(fact)]] : [];
    })),
  }));
  return revise(record, { transactions, events }, true);
}

export function confirmedOutgoingPaise(record: CaseRecord): number {
  if (!record.reviewComplete || record.conflicts.length) return 0;
  const counts = new Map<string, number>();
  for (const tx of record.transactions) {
    if (tx.reference.value !== null) counts.set(tx.reference.value, (counts.get(tx.reference.value) ?? 0) + 1);
  }
  let total = 0;
  for (const tx of record.transactions) {
    const reference = tx.reference.value;
    if (reference === null || counts.get(reference) !== 1 || tx.direction.value !== "outgoing"
      || tx.status.value !== "success" || tx.amountPaise.value === null
      || transactionFields.some(field => tx[field]?.status === "conflict")) continue;
    if (![tx.reference, tx.direction, tx.status, tx.amountPaise].every(fact =>
      fact.status === "user_confirmed" || fact.status === "user_entered"
    )) continue;
    total += tx.amountPaise.value;
    if (!Number.isSafeInteger(total)) throw new RangeError("Confirmed total exceeds safe integer precision.");
  }
  return total;
}
