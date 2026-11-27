/**
 * [INPUT]: Reads CaseRecord fact, transaction and event types from the domain.
 * [OUTPUT]: Provides display labels, blank manual records and exact rupee-to-paise conversion.
 * [POS]: Shares field semantics between review forms and the workspace header.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { CaseRecord } from "@/lib/domain";

export type Kind = CaseRecord["kind"];
export type IncidentEvent = CaseRecord["events"][number];
export type Transfer = CaseRecord["transactions"][number];
export type Fact<T> = Omit<Transfer["amountPaise"], "value"> & { value: T | null };
export const kindLabels: Record<Kind, string> = {
  digital_arrest: "Digital arrest or impersonation",
  financial_fraud: "Financial fraud",
  cyber_extortion: "Cyber extortion",
  domestic_crisis: "Domestic safety",
  mixed: "Mixed incident",
  unknown: "Still working it out",
};
export const modeLabels = { manual: "Manual review", live: "Live Gemini extraction", replay: "Synthetic replay" };
export const money = (paise: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(paise / 100);

export function rupeesToPaise(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const paise = Number(whole + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? paise : null;
}

export function unknown<T>(): Fact<T> { return { value: null, refs: [], status: "unknown" }; }
export function newTransfer(): Transfer {
  return {
    id: `T-${crypto.randomUUID()}`, amountPaise: unknown(), currency: "INR",
    reference: unknown(), recipientVpa: unknown(), recipientAccountMasked: unknown(),
    occurredAt: unknown(), status: unknown(), direction: unknown(),
  };
}
export function masked(value: string) {
  if (!value) return value;
  if (value.length <= 4) return "••••";
  return "•••• " + value.slice(-4);
}
