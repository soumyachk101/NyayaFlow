/**
 * [INPUT]: Reads reviewed case facts, catalog-checked filing guidance, legal candidates and selected attachments.
 * [OUTPUT]: Builds the bank reporting aid, police complaint and optional domestic support draft.
 * [POS]: Selects the content for each recipient. pdf.ts supplies layout and the packet builder supplies bytes.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { formatInr, officialChannels } from "@/lib/actions";
import type { CaseRecord, Fact, LegalCandidate, Ref } from "@/lib/domain";
import type { EvidenceManifest } from "@/lib/evidence";
import { resolveCatalogEntry } from "@/lib/legal";
import register from "@/data/legal/source-register.json";
import { draftPdf, type Block } from "./pdf";

const bankLabel = "Financial cyber fraud reporting aid — draft, not official CFCFRMS schema or freeze instruction";
const complaintTitle = "Draft complaint / request for recording information under applicable law";
const procedureCheckDate = register.sources.find(source => source.id === "bnss")?.verifiedAt;

function chronology(record: CaseRecord) {
  // A date without a time stays a date, including in the ordering key.
  const key = (date: string) => date.length === 10 ? date : new Date(date).toISOString();
  return [...record.events].sort((a, b) => {
    const first = a.occurredAt.value, second = b.occurredAt.value;
    if (!first || !second) return first ? -1 : second ? 1 : 0;
    return key(first).localeCompare(key(second));
  });
}

function referenceList(refs: Ref[]): string {
  return refs.map(ref => `${ref.evidenceId} (${ref.locator})`).join(", ");
}

function attribution(fact: Fact<unknown>): string {
  if (fact.refs.length) return "Source: " + referenceList(fact.refs) + ".";
  return fact.status === "user_entered" ? "User-entered account." : "";
}

export function bankAid(record: CaseRecord, confirmedPaise: number, selectedIds: readonly string[]) {
  const { originatingBank, paymentMethod, safeContact } = record.reportingDetails ?? {};
  const transactions = record.transactions.filter(tx => tx.direction.value !== "incoming").map(tx => {
    const { id, currency, ...facts } = tx;
    const displayedBank: Fact<string> = tx.displayedBank ?? { value: null, refs: [], status: "unknown" };
    return {
      id, currency, amountPaise: tx.amountPaise.value, reference: tx.reference.value,
      occurredAt: tx.occurredAt.value, direction: tx.direction.value, status: tx.status.value,
      recipientVpa: tx.recipientVpa.value, recipientAccountMasked: tx.recipientAccountMasked.value,
      displayedBank: displayedBank.value,
      provenance: Object.fromEntries(Object.entries({ ...facts, displayedBank }).map(([field, fact]) => [
        field, { status: fact.status, refs: fact.refs, ...(fact.note ? { note: fact.note } : {}) },
      ])),
    };
  });
  return {
    schemaVersion: "nyayaflow.bank-handoff.v1", status: "draft_not_submitted", label: bankLabel,
    caseId: record.caseId, revision: record.revision, extractionMode: record.extractionMode,
    modeLabel: record.extractionMode.toUpperCase(), catalogVersion: record.catalogVersion,
    officialChannel: "1930", safeContact: safeContact ?? null, originatingBank: originatingBank ?? null, paymentMethod: paymentMethod ?? null,
    currency: "INR", confirmedOutgoingPaise: confirmedPaise, transactions,
    reportedFacts: chronology(record), missingFields: [...new Set([
      ...record.missing, ...(safeContact ? [] : ["Safe contact (optional)"]),
      ...(originatingBank ? [] : ["Originating bank"]), ...(paymentMethod ? [] : ["Payment method"]),
      ...transactions.flatMap(tx => Object.entries(tx.provenance)
        .filter(([, fact]) => fact.status === "unknown").map(([field]) => `${tx.id}.${field}`)),
    ])],
    evidenceRefs: record.evidence.map(({ id, sha256, derivedFrom }) => ({
      id, sha256, attached: selectedIds.includes(id), ...(derivedFrom ? { derivedFrom } : {}),
    })),
    request: "I request an investigation and any appropriate steps under the applicable process to stop the transfer or recover funds.",
  };
}

function narrative(record: CaseRecord): Block[] {
  const events = chronology(record);
  if (!events.length) return ["No reviewed chronology supplied."];
  return events.map(event => {
    const date = event.occurredAt.value ?? "Time unknown";
    const description = event.description.value;
    const sources = attribution(event.description);
    return description === null ? `${date} | ${event.id}: Description unknown.` :
      `${date} | ${event.id}. I report the following: “${description}” ${sources}`;
  });
}

function inventory(manifest: EvidenceManifest): Block[] {
  return manifest.entries.length ? manifest.entries.map(entry => [
    entry.id, entry.filename, `${entry.size} bytes`, `SHA-256 ${entry.sha256}`,
    `Captured ${entry.capturedAt} (unverified device time)`,
    ...(entry.derivedFrom ? [`Derivative of ${entry.derivedFrom}`] : []),
  ].join(" | ")) : ["No original files selected."];
}

export function complaint(
  record: CaseRecord, manifest: EvidenceManifest, candidates: readonly LegalCandidate[], confirmedPaise: number,
) {
  const threats = record.signals.filter(signal => signal.code === "threat" || signal.code === "physical_danger");
  const { safeContact, originatingBank, paymentMethod } = record.reportingDetails ?? {};
  const blocks: Block[] = [
    "To the Officer-in-Charge | Police station: ____________________",
    "Name (optional): ____________________",
    `Safe contact (optional): ${safeContact ?? "____________________"}`,
    ...(originatingBank ? [`Originating bank I confirm: ${originatingBank}`] : []),
    ...(paymentMethod ? [`Payment method I report: ${paymentMethod}`] : []),
    { heading: "My account" }, ...narrative(record),
  ];
  if (threats.length) blocks.push({ heading: "Reported threats" },
    ...threats.map(signal => `Reported allegation: “${signal.description}” Source: ${referenceList(signal.refs)}.`));
  if (record.transactions.length) {
    blocks.push({ heading: "Reviewed transactions" },
      {
        columns: [{ title: "ID / reported time", width: 138 }, { title: "UTR / recipient", width: 155 },
          { title: "Amount (INR)", width: 105 }, { title: "Direction / status", width: 100 }],
        rows: record.transactions.map(tx => [
          tx.id + " / " + (tx.occurredAt.value ?? "time unknown"),
          (tx.reference.value ?? "UTR unknown") + " / " +
            ([tx.recipientVpa.value, tx.recipientAccountMasked.value].filter(Boolean).join(" / ") || "recipient unknown"),
          tx.amountPaise.value === null ? "unknown" : formatInr(tx.amountPaise.value),
          (tx.direction.value ?? "unknown") + " / " + (tx.status.value ?? "unknown"),
        ]),
      },
      ...record.transactions.flatMap(tx => tx.displayedBank?.value
        ? [`${tx.id} | Bank shown on payment evidence: ${tx.displayedBank.value}. ${attribution(tx.displayedBank)}`] : []),
      `Confirmed outgoing successful transfers with unique references: ${formatInr(confirmedPaise)}.`);
  }
  if (record.missing.length) blocks.push({ heading: "Details still unknown" }, ...record.missing);
  blocks.push({ heading: "Selected attachments" }, ...inventory(manifest), { heading: "Potential provisions" },
    "These illustrative matches require qualified legal review. The authority assesses applicability and the reported facts.",
    ...(candidates.length ? candidates.map(item =>
      `${item.act}, ${item.section} | ${item.state === "possible" ? "Possible relevance" : "More facts needed"}. ${item.reason} ${referenceList(item.refs)} Official source (${item.sourceVersion}): ${item.sourceUrl}`
    ) : ["No provision matched the reviewed facts in the current catalog."]),
    { heading: "My request" },
    "I request that you examine this information and take appropriate steps to investigate. If it discloses a cognizable offence, I request registration. If the incident occurred outside your station area, please record the information as a Zero FIR where applicable and refer it to the appropriate station.",
    "Signature: __________________________    Date: ____________________",
  );
  if (procedureCheckDate) {
    const provisions = ["BNSS-173-1", "BNSS-173-1-II"].flatMap(id => {
      const entry = resolveCatalogEntry(id, record.catalogVersion, procedureCheckDate);
      return entry ? [entry] : [];
    });
    if (provisions.length) {
      blocks.push({ heading: "Filing guidance for the person preparing this draft" },
        ...provisions.map(entry => `BNSS ${entry.section} | ${entry.applicabilityNote}`),
        `Official source checked ${procedureCheckDate}: ${provisions[0].officialSourceUrl}`);
    }
  }
  return draftPdf(record, complaintTitle, blocks);
}

export function domesticComplaint(record: CaseRecord, manifest: EvidenceManifest) {
  const { safeContact, relationship, reportedConduct, requestedRelief } = record.reportingDetails ?? {};
  return draftPdf(record, "Domestic support / NCW complaint draft", [
    "Save or share this document only if it is safe. Downloads can leave traces on the device.",
    "To the National Commission for Women (if you choose this pathway)",
    `My safe contact preference (optional): ${safeContact ?? "______________________________"}`,
    `My reported relationship to the person concerned (optional): ${relationship ?? "______________________________"}`,
    { heading: "My account of the conduct" },
    ...(reportedConduct ? [reportedConduct] : []), ...narrative(record),
    ...record.signals.filter(signal => signal.code === "domestic_abuse").map(signal =>
      `Reported conduct: “${signal.description}” Source: ${referenceList(signal.refs)}.`),
    { heading: "Assistance I request" }, `My preferred relief or next step: ${requestedRelief ?? "______________________________"}`,
    { heading: "Selected attachments" }, ...inventory(manifest),
    "An NCW complaint is separate from an application to a Magistrate. For immediate danger, call 112 if it is safe. A Protection Officer or local legal aid service can help you consider options.",
    `Official complaint channel: ${officialChannels.domesticPortal}`,
    "Signature (optional): ______________________    Date: ____________________",
  ]);
}
