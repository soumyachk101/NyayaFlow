/**
 * [INPUT]: Local transaction facts and the payment reference reported for each row.
 * [OUTPUT]: Corroborating rows merge by reference. Disputed alternatives retain their own unknowns, displayed bank and sources.
 * [POS]: Shared by extraction, fact edits and conflict resolution so all three use the same identity rule.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { TransactionSchema, transactionFields, uniqueRefs, type Fact, type Transaction, type TransactionField } from "./schemas";

type PaymentFact = Fact<string | number>;

export function conflictMessage(reference: string) {
  return `Conflicting transaction facts for payment reference ${reference}.`;
}

function mergedFact(candidates: PaymentFact[], selected?: PaymentFact): PaymentFact {
  const chosen = selected ?? candidates.find(fact => fact.value !== null) ?? candidates[0];
  const matching = candidates.filter(fact => fact.value === chosen.value);
  const refs = uniqueRefs(matching.flatMap(fact => fact.refs));
  const notes = [...new Set(matching.flatMap(fact => fact.note ? [fact.note] : []))];
  let status: PaymentFact["status"] = "unknown";
  if (chosen.value !== null) {
    if (!refs.length) status = "user_entered";
    else status = matching.some(fact => fact.status === "user_confirmed") ? "user_confirmed" : "extracted";
  }
  return { value: chosen.value, refs, status, ...(notes.length ? { note: notes.join(" / ") } : {}) };
}

function mergeRows(rows: Transaction[], disputed: ReadonlySet<TransactionField>, selected?: Transaction) {
  const fields: Partial<Record<TransactionField, PaymentFact>> = {};
  for (const field of transactionFields) {
    const facts = rows.map(row => row[field]).filter(fact => fact !== undefined);
    if (!facts.length || (selected && !selected[field])) continue;
    const fact = mergedFact(facts, selected?.[field]);
    if (disputed.has(field) && fact.value !== null) fact.status = "conflict";
    fields[field] = fact;
  }
  return TransactionSchema.parse({ ...(selected ?? rows[0]), ...fields });
}

export function selectTransaction(rows: Transaction[], selected: Transaction) {
  return mergeRows(rows, new Set(), selected);
}

export function normalizeTransactions(rows: Transaction[]): { transactions: Transaction[]; conflicts: string[] } {
  const byReference = new Map<string, Transaction[]>();
  const groups: Transaction[][] = [];
  for (const row of rows) {
    const reference = row.reference.value;
    const group = reference === null ? undefined : byReference.get(reference);
    if (group) group.push(row);
    else {
      const separate = [row];
      groups.push(separate);
      if (reference !== null) byReference.set(reference, separate);
    }
  }

  const conflicts: string[] = [];
  const transactions = groups.flatMap(group => {
    const disputed = new Set(transactionFields.filter(field =>
      new Set(group.map(row => row[field]?.value ?? null).filter(value => value !== null)).size > 1
    ));
    if (!disputed.size) return [mergeRows(group, disputed)];

    const reference = group[0].reference.value;
    if (reference !== null) conflicts.push(conflictMessage(reference));
    const alternatives = new Map<string, Transaction[]>();
    for (const row of group) {
      // Unknown values in a disputed column provide no basis for choosing either alternative.
      const key = JSON.stringify([...disputed].map(field => row[field]?.value ?? null));
      const same = alternatives.get(key);
      if (same) same.push(row);
      else alternatives.set(key, [row]);
    }
    return [...alternatives.values()].map(rows => mergeRows(rows, disputed));
  });
  return { transactions, conflicts };
}
