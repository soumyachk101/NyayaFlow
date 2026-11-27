/**
 * [INPUT]: Reads case classification, review state and transaction facts from the domain.
 * [OUTPUT]: Exposes the action plan, local simulation receipt, review gate and draft formatting helpers.
 * [POS]: Supplies user-controlled channels to the action board. Its export gate requires review of each supplied payment fact.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { CaseRecord, Fact } from "@/lib/domain";

export const officialChannels = {
  emergency: "tel:112",
  financial: "tel:1930",
  cyberPortal: "https://cybercrime.gov.in/",
  domesticPortal: "https://ncwapps.nic.in/",
  emergencySource: "https://www.mha.gov.in/emergency-response-support-system-erss",
  cyberAdvisory: "https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2020570&lang=2&reg=48",
} as const;

export type Action = { id: string; title: string; description: string; href?: string };
export type ActionPlan = { actions: Action[]; callScript: string };
export type SimulatedReceipt = Readonly<{
  id: string;
  status: "simulated";
  caseRevision: number;
  createdAt: string;
}>;

export function formatInr(paise: number): string {
  const rupees = Math.floor(paise / 100).toLocaleString("en-IN");
  return `INR ${rupees}.${String(paise % 100).padStart(2, "0")}`;
}

export function hasDomesticSupport(record: CaseRecord): boolean {
  return record.kind === "mixed" || record.kind === "domestic_crisis" ||
    record.signals.some(signal => signal.code === "domestic_abuse");
}

export function hasFinancialHelp(record: CaseRecord): boolean {
  if (["digital_arrest", "financial_fraud", "mixed"].includes(record.kind)) return true;
  const cyberRisk = record.kind === "cyber_extortion" ||
    (record.kind === "unknown" && record.signals.some(signal => signal.code === "payment_demand"));
  return cyberRisk && record.transactions.some(tx => tx.direction.value !== "incoming" && tx.status.value !== "failed");
}

export function hasCurrentReview(record: CaseRecord): boolean {
  const reviewed = (fact: Fact<unknown>) =>
    fact.status === "unknown" || fact.status === "user_confirmed" || fact.status === "user_entered";
  return record.reviewComplete && record.conflicts.length === 0 &&
    record.events.every(event => reviewed(event.description) && reviewed(event.occurredAt)) &&
    record.transactions.every(tx => (tx.displayedBank === undefined || reviewed(tx.displayedBank)) &&
      [tx.direction, tx.status, tx.amountPaise, tx.reference,
      tx.occurredAt, tx.recipientVpa, tx.recipientAccountMasked].every(reviewed));
}

function reviewedValue<T>(fact: Fact<T>): T | null {
  return fact.status === "user_confirmed" || fact.status === "user_entered" ? fact.value : null;
}

function financialScript(record: CaseRecord): string {
  const lines = ["I want to report a suspected financial cyber fraud."];
  if (record.extractionMode === "replay") lines.unshift("REPLAY — synthetic demonstration script.");
  if (hasCurrentReview(record)) {
    for (const tx of record.transactions) {
      if (reviewedValue(tx.direction) === "incoming") continue;
      const reference = reviewedValue(tx.reference);
      const amount = reviewedValue(tx.amountPaise);
      const status = reviewedValue(tx.status);
      const date = reviewedValue(tx.occurredAt);
      lines.push(`Transfer ${reference ?? "(reference unknown)"}: ${amount === null ? "amount unknown" : formatInr(amount)}, ${reviewedValue(tx.direction) ?? "direction unknown"}, status ${status ?? "unconfirmed"}${date ? ", reported time " + date : ""}.`);
    }
  }
  lines.push("Please check the transfer status and advise what steps are available to stop or recover funds. What details do you need, and how can I follow up?");
  return lines.join("\n");
}

export function planActions(record: CaseRecord): ActionPlan {
  const actions: Action[] = [{
    id: "CALL_112",
    title: "Call 112 for immediate danger",
    description: "If it is safe to call, ask for emergency help. If calling could put you at risk, consider trusted local help or a safer device.",
    href: officialChannels.emergency,
  }];
  const financial = hasFinancialHelp(record);
  const domestic = hasDomesticSupport(record);
  if (domestic) {
    actions.push({
      id: "OPEN_NCW", title: "Explore domestic support",
      description: "If it is safe, explore the National Commission for Women’s complaint options. For immediate danger, use 112 if safe. You can ask a local Protection Officer or legal aid service for support, even without evidence.",
      href: officialChannels.domesticPortal,
    });
  }
  if (financial) {
    actions.push({
      id: "CALL_1930", title: "Call 1930 for financial cyber fraud",
      description: "If money was sent or the status is uncertain, you can call now. You can report before gathering documents.",
      href: officialChannels.financial,
    }, {
      id: "CONTACT_OWN_BANK", title: "Contact your bank",
      description: "Use your usual bank app or the number on your card. Ask the bank to check the transfer. Keep your PIN, password and OTP private.",
    });
  }
  if (financial || record.kind === "cyber_extortion") {
    actions.push({
      id: "OPEN_NCRP", title: "Open the official cybercrime reporting portal",
      description: "If safe, stop communication and payments, verify claims independently, and preserve the messages. You can report to the portal or local police even if no payment was made.",
      href: officialChannels.cyberPortal,
    });
  }
  if (hasCurrentReview(record)) {
    actions.push({
      id: "EXPORT_COMPLAINT", title: "Prepare a complaint draft",
      description: "Read the allegations and uncertainties before choosing whether to share your draft.",
    }, {
      id: "EXPORT_EVIDENCE", title: "Prepare an evidence package",
      description: "Choose the original files to include. A downloaded package can leave a trace on your device.",
    }, {
      id: "SIMULATE_DISPATCH", title: "Simulate a handoff",
      description: "Create a local demonstration receipt. No information is sent.",
    });
  }
  return { actions, callScript: financial ? financialScript(record) : "" };
}

// Only the device timestamp is retained. Retrying the same operation also reproduces its timestamp.
const simulationTimes = new Map<string, string>();

export function simulateHandoff(record: CaseRecord, action: string): SimulatedReceipt {
  if (!hasCurrentReview(record)) throw new Error("Review the current case revision before simulating a handoff.");
  if (!planActions(record).actions.some(option => option.id === action)) throw new Error("This action is unavailable for this case.");
  const id = `SIM-${encodeURIComponent(record.caseId)}-r${record.revision}-${action}`;
  let createdAt = simulationTimes.get(id);
  if (!createdAt) {
    createdAt = new Date().toISOString();
    simulationTimes.set(id, createdAt);
  }
  return Object.freeze({ id, status: "simulated", caseRevision: record.revision, createdAt });
}
