/**
 * [INPUT]: Reads the in-memory case, unsaved review form markers, domain revision operations and workspace callbacks.
 * [OUTPUT]: Exports CaseReview for reviewing incidents, payments, local reporting details, uncertainties and legal answers.
 * [POS]: Sends one revision per edit and directs completion attempts to unsaved forms. The workspace owns final confirmation and navigation.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useRef, useState } from "react";
import { hasDomesticSupport, hasFinancialHelp } from "@/lib/actions";
import {
  CaseRecordSchema, editCaseKind, editEventFact, resolveReportedConflict, setReportingDetail,
  type CaseRecord, type EventField, type ReportingDetails,
} from "@/lib/domain";
import { transactionFields } from "@/lib/domain/schemas";
import { conflictMessage } from "@/lib/domain/transactions";
import { indianDate } from "@/lib/legal/catalog";
import { FactField } from "./FactField";
import { kindLabels, type Fact, type IncidentEvent, type Kind } from "./fields";
import { LegalQuestions } from "./LegalQuestions";
import { SourceLinks, type OpenSource } from "./SourceViewer";
import { TransactionReview } from "./TransactionReview";

type Props = {
  record: CaseRecord;
  onChange: (next: CaseRecord) => void;
  onComplete: () => void;
  open: OpenSource;
};

function AddIncident({ record, onChange }: Pick<Props, "record" | "onChange">) {
  const [editing, setEditing] = useState(false);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  if (!editing) return <button type="button" disabled={record.events.length >= 50} onClick={() => setEditing(true)}>Add incident</button>;
  return <form className="cw-edit" data-review-unsaved={description || date ? "" : undefined} onSubmit={e => {
    e.preventDefault();
    const incident: IncidentEvent = {
      id: `EV-${crypto.randomUUID()}`,
      description: { value: description.trim(), refs: [], status: "user_entered" },
      occurredAt: { value: date || null, refs: [], status: date ? "user_entered" : "unknown" },
    };
    const result = CaseRecordSchema.safeParse({
      ...record, revision: record.revision + 1, reviewComplete: false, events: [...record.events, incident],
    });
    if (!result.success) { setError("Enter a description in plain text and a valid date, or leave the date blank."); return; }
    onChange(result.data);
    setEditing(false); setDescription(""); setDate(""); setError("");
  }}>
    <label className="cw-field">Incident description<input autoFocus required maxLength={1000} value={description}
      onChange={e => setDescription(e.target.value)} /></label>
    <label className="cw-field">Incident date (if known)<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <div className="cw-row"><button type="submit">Save incident</button><button type="button" className="cw-link" onClick={() => {
      setEditing(false); setDescription(""); setDate(""); setError("");
    }}>Cancel</button></div>
  </form>;
}

function ReportingFields({ record, onChange, open }: Pick<Props, "record" | "onChange" | "open">) {
  const [error, setError] = useState("");
  const details = record.reportingDetails ?? {};
  const financial = hasFinancialHelp(record) || record.transactions.length > 0 || details.originatingBank || details.paymentMethod;
  const domestic = hasDomesticSupport(record) || details.relationship || details.reportedConduct || details.requestedRelief;
  function field(key: keyof ReportingDetails, label: string, maxLength: number) {
    const value = details[key] ?? null;
    return <FactField label={label} maxLength={maxLength} open={open}
      fact={{ value, refs: [], status: value === null ? "unknown" : "user_entered" }}
      save={next => {
        try { onChange(setReportingDetail(record, key, next.value)); setError(""); }
        catch { setError(`Use plain text for ${label.toLowerCase()} (up to ${maxLength} characters).`); return false; }
      }} />;
  }
  return <section className="cw-sheet"><h2>Reporting details (optional)</h2>
    <p>Enter only what is safe to include in your downloads. These details stay on this device during analysis.</p>
    <div className="cw-facts">
      {field("safeContact", "Safe contact or contact preference", 256)}
      {financial && <>
        {field("originatingBank", "Originating bank (confirmed by you)", 128)}
        {field("paymentMethod", "Payment method", 128)}
      </>}
      {domestic && <>
        {field("relationship", "Relationship to the person concerned", 256)}
        {field("reportedConduct", "Reported conduct", 1000)}
        {field("requestedRelief", "Requested relief", 1000)}
      </>}
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function CaseReview({ record, onChange, onComplete, open }: Props) {
  const [error, setError] = useState("");
  const [showSaveReminder, setShowSaveReminder] = useState(false);
  const review = useRef<HTMLDivElement>(null);
  const timeline = [...record.events].sort((a, b) => {
    const first = a.occurredAt.value;
    const second = b.occurredAt.value;
    if (!first || !second) return Number(!first) - Number(!second);
    const day = (indianDate(first) ?? "").localeCompare(indianDate(second) ?? "");
    if (day) return day;
    if (first.length === 10 || second.length === 10) return Number(first.length > 10) - Number(second.length > 10);
    return Date.parse(first) - Date.parse(second);
  });
  const paymentConflicts = new Set(record.transactions.flatMap(tx => {
    const ref = tx.reference.value;
    return ref && record.transactions.some(other => other.id !== tx.id && other.reference.value === ref) ? [conflictMessage(ref)] : [];
  }));
  const disputedFields = record.events.some(event => event.description.status === "conflict" || event.occurredAt.status === "conflict")
    || record.transactions.some(tx => transactionFields.some(field => tx[field]?.status === "conflict"));
  const blocked = record.conflicts.length > 0 || disputedFields || paymentConflicts.size > 0;

  function completeReview() {
    const unsaved = review.current?.querySelector<HTMLFormElement>("form[data-review-unsaved]");
    if (unsaved) {
      setShowSaveReminder(true);
      const disclosure = unsaved.closest("details");
      if (disclosure && !disclosure.open) disclosure.open = true;
      unsaved.querySelector<HTMLInputElement | HTMLSelectElement>("input, select")?.focus();
      return;
    }
    setShowSaveReminder(false);
    onComplete();
  }

  function editIncident(incident: IncidentEvent, field: EventField, next: Fact<string>) {
    try {
      const updated = editEventFact(record, incident.id, field, next.value, next.refs);
      const answers = record.legalFacts ?? [];
      // Answers describe the old conduct and date. Archive them in the same revision as the correction.
      if (incident[field].value !== next.value && answers.some(answer => answer.conductId === incident.id)) {
        onChange(CaseRecordSchema.parse({
          ...updated,
          legalFacts: answers.filter(answer => answer.conductId !== incident.id),
          revisionHistory: [...(updated.revisionHistory ?? []), { revision: updated.revision, collection: "legalFacts", previous: answers }],
        }));
      } else onChange(updated);
      setError("");
    } catch { setError("The incident change could not be saved. Check the description or date."); return false; }
  }

  return <div className="cw-review-grid" ref={review}><div className="cw-stack">
    <section className="cw-sheet"><h2>Incident timeline</h2>
      {timeline.map((incident, index) => <article key={incident.id} className="cw-transfer">
        <h3>Incident {index + 1}</h3>
        <div className="cw-facts">
          <FactField label="Incident description" fact={incident.description} maxLength={1000} open={open}
            save={next => editIncident(incident, "description", next)} />
          <FactField label="Incident date or time" fact={incident.occurredAt} date open={open}
            save={next => editIncident(incident, "occurredAt", next)} />
        </div>
      </article>)}
      {!timeline.length && <p className="cw-empty">No incidents recorded. Add what happened in your own words.</p>}
      <AddIncident record={record} onChange={onChange} />
      {error && <p role="alert">{error}</p>}
    </section>
    <TransactionReview record={record} revise={onChange} open={open} />
    <ReportingFields record={record} onChange={onChange} open={open} />
    <LegalQuestions record={record} onChange={onChange} open={open} />
  </div><aside className="cw-side">
    <section><h2>Case details</h2><label className="cw-field">Case kind
      <select value={record.kind} onChange={e => onChange(editCaseKind(record, e.target.value as Kind))}>
        {Object.entries(kindLabels).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</select>
    </label></section>
    <section><h3>Evidence</h3>{record.evidence.length ? record.evidence.map(item =>
      <button className="cw-source" type="button" key={item.id} onClick={() => open(item.id)}>{item.id} · {item.filename}</button>
    ) : <p>No evidence attached. You can review your own account.</p>}</section>
    {record.signals.length > 0 && <section><h3>Reported indicators</h3>{record.signals.map((signal, index) =>
      <div className="cw-rule" key={index}><p>{signal.description}</p><SourceLinks refs={signal.refs} open={open} /></div>
    )}</section>}
    <section><h3>Unknowns</h3>{record.missing.length ? <ul>{record.missing.map((item, index) =>
      <li key={index}>{item}</li>)}</ul> : <p>No additional information was flagged as missing.</p>}</section>
    {blocked && <section className="cw-callout"><h3>Conflicts to resolve</h3>
      {paymentConflicts.size > 0 && <p>Compare the payment rows and select the row to keep for each disputed reference.</p>}
      {record.conflicts.filter(label => !paymentConflicts.has(label)).map((label, index) =>
        <div key={index}><p>{label}</p><button type="button" onClick={() => onChange(resolveReportedConflict(record, label))}>
          Mark this conflict resolved</button></div>)}
      {disputedFields && <p>Review each fact marked Conflict. Edit it to confirm, correct or mark it unknown.</p>}
    </section>}
    <section><p>Completing review confirms the extracted facts shown here. Unknown details can stay unknown.</p>
      <p className="cw-status" role="status">{showSaveReminder ? "Save or cancel your unsaved changes, then select Complete review again." : ""}</p>
      <button type="button" className="cw-button" disabled={blocked} onClick={completeReview}>Complete review</button>
    </section>
  </aside></div>;
}
