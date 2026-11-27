/**
 * [INPUT]: Receives a domain fact, the domain date validator, allowed inputs and a save callback that can report failure.
 * [OUTPUT]: Exports FactField for confirming, correcting or clearing sourced and reported facts.
 * [POS]: Retains failed drafts and marks changed editors so CaseReview can direct users back to unsaved facts.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useId, useRef, useState } from "react";
import { dateSchema } from "@/lib/domain/schemas";
import { SourceLinks, type OpenSource } from "./SourceViewer";
import { masked, money, rupeesToPaise, type Fact } from "./fields";

const statusLabels = {
  extracted: "Extracted", user_confirmed: "Reviewed", user_entered: "User report",
  conflict: "Conflict", unknown: "Unknown",
};

function reviewedDate(value: string) {
  const [day, time] = value.split("T");
  const label = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"));
  return time ? label + ", " + time.replace(/Z$/, " UTC").replace(/([+-]\d\d:\d\d)$/, " UTC$1") : label;
}

type Props<T extends string | number> = {
  label: string; fact: Fact<T>; open: OpenSource; save: (value: Fact<T>) => boolean | void;
  choices?: readonly T[]; amount?: boolean; conceal?: boolean; date?: boolean; maxLength?: number;
};

export function FactField<T extends string | number>({ label, fact, open, save, choices, amount, conceal, date, maxLength = 300 }: Props<T>) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const errorId = useId();
  const editor = useRef<HTMLInputElement | HTMLSelectElement>(null);
  const returnFocus = useRef(false);
  const show = fact.value === null ? "Unknown" : amount ? money(Number(fact.value)) : conceal ? masked(String(fact.value)) : String(fact.value);
  const savedDraft = fact.value === null ? "" : amount ? (Number(fact.value) / 100).toFixed(2) : String(fact.value);
  const begin = () => {
    setDraft(savedDraft);
    setError(""); setEditing(true);
  };
  function finish(value: T | null) {
    const same = value !== null && value === fact.value && fact.refs.length > 0;
    const saved = save(value === null ? { value: null, status: "unknown", refs: [] }
      : same ? { ...fact, value, status: "user_confirmed" } : { value, status: "user_entered", refs: [] });
    if (saved === false) { fail("This change could not be saved. Check the field value and its source."); return; }
    close();
  }
  function close() {
    returnFocus.current = true;
    setEditing(false);
  }
  function fail(message: string) { setError(message); editor.current?.focus(); }
  function submit() {
    const raw = draft.trim();
    if (!raw) { fail("Enter a value or choose Mark unknown."); return; }
    if (amount) {
      const paise = rupeesToPaise(raw);
      if (paise === null) { fail("Enter a non-negative rupee amount with up to two decimal places."); return; }
      finish(paise as T);
    } else {
      if (/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(raw)) { fail("Remove hidden or control characters."); return; }
      if (date && !dateSchema.safeParse(raw).success) {
        fail("Use YYYY-MM-DD or an ISO time with its stated UTC offset. Leave uncertain times unknown."); return;
      }
      finish(raw as T);
    }
  }
  return <div className="cw-fact">
    <div className="cw-fact-top"><span className="cw-label">{label}</span>
      {!editing && <button type="button" className="cw-link" onClick={begin} aria-label={`Edit ${label}`}
        ref={node => { if (node && returnFocus.current) { returnFocus.current = false; node.focus(); } }}>Edit</button>}</div>
    {editing ? <form className="cw-edit" data-review-unsaved={draft !== savedDraft ? "" : undefined}
      onSubmit={event => { event.preventDefault(); submit(); }}>
      <label className="cw-field">{amount ? "Amount in rupees" : label}
        {choices ? <select autoFocus ref={node => { editor.current = node; }} value={draft} aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
          onChange={e => { setDraft(e.target.value); setError(""); }}><option value="">Choose a value</option>
          {choices.map(value => <option key={value} value={String(value)}>{value}</option>)}</select>
          : <input autoFocus ref={node => { editor.current = node; }} value={draft} aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
              onChange={e => { setDraft(e.target.value); setError(""); }} maxLength={maxLength}
              inputMode={amount ? "decimal" : "text"} placeholder={date ? "YYYY-MM-DD or ISO time with offset" : undefined} />}
      </label>
      {error && <p id={errorId} role="alert">{error}</p>}
      <div className="cw-row"><button type="submit">Save</button><button type="button" onClick={() => finish(null)}>Mark unknown</button>
        <button type="button" className="cw-link" onClick={close}>Cancel</button></div>
    </form> : <><strong className="cw-value">{date && typeof fact.value === "string"
      ? <time dateTime={fact.value}>{reviewedDate(fact.value)}</time> : show}</strong>
      {fact.value !== null && <small className="cw-meta">{statusLabels[fact.status]}</small>}
      {fact.note && <small className="cw-meta">{conceal ? "A source note is available in the original." : fact.note}</small>}
      <SourceLinks refs={fact.refs} open={open} /></>}
  </div>;
}
