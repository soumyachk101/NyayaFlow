/**
 * [INPUT]: Reads incident descriptions, dates, sources and LEGAL_REVIEW_QUESTIONS from the reviewed case and catalog.
 * [OUTPUT]: Exports LegalQuestions to record or withdraw explicit answers through setLegalFacts.
 * [POS]: Binds each answer to one incident. New answers require a current source or the person's own account.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useState } from "react";
import { setLegalFacts, type CaseRecord, type Event } from "@/lib/domain";
import { uniqueRefs } from "@/lib/domain/schemas";
import { LEGAL_REVIEW_QUESTIONS, type LegalReviewQuestion } from "@/lib/legal";
import { indianDate } from "@/lib/legal/catalog";
import { SourceLinks, type OpenSource } from "./SourceViewer";

type Topic = LegalReviewQuestion["topic"];
type Props = { record: CaseRecord; onChange: (next: CaseRecord) => void; open: OpenSource };
const topics = [...new Set(LEGAL_REVIEW_QUESTIONS.map(question => question.topic))];
const ownAccount = "own-account";
const initialTopic: Record<CaseRecord["kind"], Topic> = {
  digital_arrest: "personation", cyber_extortion: "extortion", domestic_crisis: "domestic violence",
  financial_fraud: "cheating", mixed: "intimidation", unknown: "personation",
};

function IncidentQuestions({ record, incident, onChange, open }: Props & { incident: Event }) {
  const [topic, setTopic] = useState<Topic>(initialTopic[record.kind]);
  const [basis, setBasis] = useState(ownAccount);
  const [error, setError] = useState("");
  const date = indianDate(incident.occurredAt.value);
  const refs = uniqueRefs([...incident.description.refs, ...incident.occurredAt.refs]);
  const selectedRef = refs.find(ref => JSON.stringify(ref) === basis);
  const activeBasis = basis === ownAccount || selectedRef ? basis : "";
  const canConfirm = date !== null && Boolean(incident.description.value) && activeBasis !== "";
  const facts = record.legalFacts ?? [];
  const questions = LEGAL_REVIEW_QUESTIONS.filter(item => item.topic === topic &&
    (item.elementId !== "outside_former_jk" || (date && date < "2019-10-31")));

  function select(elementId: string, confirmed: boolean) {
    const next = facts.filter(fact => fact.conductId !== incident.id || fact.elementId !== elementId);
    if (confirmed) {
      if (!canConfirm) return;
      next.push({ conductId: incident.id, elementId, date, refs: selectedRef ? [selectedRef] : [], confirmed: true });
    }
    try {
      onChange(setLegalFacts(record, next));
      setError("");
    } catch {
      setError("This answer could not be saved. Check the incident details and the number of selected answers.");
    }
  }

  return <div className="cw-stack">
    <p><strong>{incident.description.value ?? "Description unknown"}</strong></p>
    <p className="cw-meta">{date ? `Incident date (India) · ${date}` : "Add the incident date in the timeline to confirm an answer."}</p>
    <label className="cw-field">Question topic
      <select value={topic} onChange={e => setTopic(e.target.value as Topic)}>
        {topics.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>
    <label className="cw-field">Basis for the next answer
      <select value={activeBasis} onChange={e => setBasis(e.target.value)}>
        {!activeBasis && <option value="" disabled>Choose a basis</option>}
        <option value={ownAccount}>My own account of this incident</option>
        {refs.map(ref => <option key={JSON.stringify(ref)} value={JSON.stringify(ref)}>
          {ref.evidenceId} · {ref.locator}{ref.excerpt ? ` · ${ref.excerpt}` : ""}
        </option>)}
      </select>
    </label>
    {selectedRef && <SourceLinks refs={[selectedRef]} open={open} />}
    <p>Select a question only when you can confirm the fact it describes. Leave uncertain questions unanswered.</p>
    {questions.map(question => {
      const answer = facts.find(fact => fact.conductId === incident.id && fact.elementId === question.elementId && fact.confirmed);
      return <div className="cw-fact" key={question.elementId}>
        <label><input type="checkbox" checked={!!answer} disabled={!answer && !canConfirm}
          onChange={e => select(question.elementId, e.target.checked)} /> {question.question}</label>
        {answer && <div className="cw-meta">Confirmed · {answer.date} · {answer.refs.length ? "Incident evidence" : "My own account"}
          <SourceLinks refs={answer.refs} open={open} /></div>}
      </div>;
    })}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function LegalQuestions({ record, onChange, open }: Props) {
  const [chosen, setChosen] = useState("");
  const incidents = record.events.filter(event => event.description.value);
  const incident = incidents.find(event => event.id === chosen) ?? incidents[0];
  return <section className="cw-sheet"><details><summary>Legal review questions</summary>
    {incident ? <>
      <label className="cw-field">Reported incident
        <select value={incident.id} onChange={e => setChosen(e.target.value)}>
          {incidents.map(item => <option value={item.id} key={item.id}>
            {indianDate(item.occurredAt.value) ?? "Date unknown"} · {item.description.value}
          </option>)}
        </select>
      </label>
      <IncidentQuestions key={incident.id + "/" + record.kind} record={record} incident={incident} onChange={onChange} open={open} />
    </> : <p>Add an incident description in the timeline to review questions for that incident.</p>}
  </details></section>;
}
