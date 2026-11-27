/**
 * [INPUT]: Receives the draft, capture list, synthetic options, operation feedback and consent placement from CaseWorkspace.
 * [OUTPUT]: Exports IntakePanel with local evidence controls, sample replay and one Gemini consent dialog bound to the current revision.
 * [POS]: Places progress and cancellation by the operation's entry point. Native dismissal returns focus to the consent entry.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useRef, useState } from "react";
import type { CaseRecord, Evidence } from "@/lib/domain";
import type { SyntheticRecipe } from "@/lib/fixtures/generated";
import { WorkspaceDialog } from "./WorkspaceDialog";
import type { OpenSource } from "@/components/review/SourceViewer";

export const mediaTypes = "image/png,image/jpeg,image/webp,audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/webm,text/plain,.txt";
export type IntakePhase = "idle" | "loading" | "hashing" | "analyzing";
type Props = {
  record: CaseRecord;
  phase: IntakePhase;
  error: string;
  retry: boolean;
  pendingFiles: string[];
  generatorFeedback: boolean;
  consentByGenerator: boolean;
  scenario: string | null;
  choices: { id: string; label: string }[];
  selected: Evidence[];
  select: (id: string) => void;
  isSupplied: (item: Evidence) => boolean;
  liveAllowed: boolean;
  replayAllowed: boolean;
  open: OpenSource;
  addFiles: (files: File[]) => void;
  addText: (text: string) => Promise<boolean>;
  pasted: string;
  setPasted: (text: string) => void;
  remove: (id: string) => void;
  chooseScenario: (id: string) => void;
  addGenerated: (scenario: SyntheticRecipe["scenario"], payment: SyntheticRecipe["payment"]) => void;
  cancel: () => void;
  manual: () => void;
  replay: () => void;
  analyze: (consentedRevision: number) => void;
};

export function IntakePanel(p: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const { pasted, setPasted } = p;
  const [dragging, setDragging] = useState(false);
  const [sample, setSample] = useState(p.scenario || "NF-01");
  const [consentRevision, setConsentRevision] = useState<number | null>(null);
  const [replace, setReplace] = useState(false);
  const [generatedScenario, setGeneratedScenario] = useState<SyntheticRecipe["scenario"]>("officer");
  const [payment, setPayment] = useState<SyntheticRecipe["payment"]>("paid");
  const busy = p.phase !== "idle";
  const hasEvidence = p.record.evidence.length > 0;
  const load = () => { setReplace(false); p.chooseScenario(sample); };
  const phaseMessage = { idle: "", loading: "Loading sample evidence…", hashing: "Preserving bytes and recording SHA-256…", analyzing: "Gemini is extracting facts from the selected files…" }[p.phase];
  const pendingEntries = p.pendingFiles.map((name, i) => <li key={i}>{name}<span>Preserving bytes…</span></li>);
  const consentButton = <button type="button" disabled={!p.liveAllowed || busy} onClick={event => {
    event.currentTarget.focus();
    setConsentRevision(p.record.revision);
  }}>{p.retry ? "Retry live analysis" : "Review Gemini consent"}</button>;
  const consentNote = <p className="cw-meta">Only selected synthetic files can be sent for live extraction. Other files stay on this device.</p>;

  function operationFeedback(show: boolean) {
    return <>
      <p className="cw-status" role="status">{show ? phaseMessage : ""}</p>
      {show && p.error && <p className="cw-warning" role="alert">{p.error}</p>}
      {show && busy && <button type="button" onClick={p.cancel}>Cancel {p.phase === "analyzing" ? "analysis" : "operation"}</button>}
    </>;
  }

  return <div className="cw-intake-grid">
    <section className="cw-sheet">
      <h2>Gather your evidence</h2>
      <p>Choose the files you want to keep together. You can also write your account without adding evidence.</p>
      {operationFeedback(!p.generatorFeedback)}
      {(p.scenario || (!p.consentByGenerator && p.record.evidence.some(p.isSupplied))) && <section className="cw-synthetic-review">
        <h3>{p.scenario ? `Synthetic sample · ${p.scenario}` : "Synthetic review options"}</h3>
        {p.scenario && <p>Replay uses prepared results on this device. Keep the full sample selected.</p>}
        <div className="cw-row">
          {p.scenario && <button type="button" className="cw-primary" disabled={!p.replayAllowed || busy} onClick={p.replay}>Use labelled replay</button>}
          {!p.consentByGenerator && consentButton}
        </div>
        {!p.consentByGenerator && consentNote}
      </section>}
      <div className={`cw-drop ${dragging ? "cw-dragging" : ""}`}
        onDragOver={e => { e.preventDefault(); if (!busy) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); if (!busy && e.dataTransfer.files.length) p.addFiles(Array.from(e.dataTransfer.files)); }}>
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M4.5 10.5h9l2.5 3h11.5v12h-23zM5.5 10V7h8l3 3h9v3" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/>
        </svg>
        <strong>Drop evidence here</strong>
        <span>Images, audio or UTF-8 text · up to 5 MiB per file</span>
        <input ref={picker} type="file" aria-label="Evidence files" accept={mediaTypes} multiple hidden
          onChange={e => { p.addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        <button type="button" className="cw-button" disabled={busy} onClick={() => picker.current?.click()}>Choose files</button>
      </div>
      <details className="cw-paste"><summary>Paste a text copy</summary>
        <label className="cw-field">Text as supplied
          <textarea rows={5} maxLength={16000} value={pasted} disabled={busy} onChange={e => setPasted(e.target.value)} />
        </label>
        <button type="button" disabled={!pasted.length || busy} onClick={async () => { if (await p.addText(pasted)) setPasted(""); }}>Add text to case</button>
      </details>
      {(hasEvidence || (!p.generatorFeedback && pendingEntries.length > 0)) && <section className="cw-inventory"><h3>Evidence inventory</h3>
        <ul>{p.record.evidence.map(entry => <li key={entry.id}>
          <div><strong>{entry.filename}</strong><span className="cw-meta">{entry.id} · {(entry.size / 1024).toFixed(1)} KiB · SHA-256 recorded</span>
            {p.isSupplied(entry) ? <label className="cw-check"><input type="checkbox" disabled={busy}
              checked={p.selected.some(item => item.id === entry.id)} onChange={() => p.select(entry.id)} />
              <span>Include {entry.filename} in analysis</span></label> : <span className="cw-meta">Local review only</span>}
          </div>
          <div className="cw-row"><button type="button" className="cw-link" onClick={() => p.open(entry.id)}>Preview</button>
            <button type="button" className="cw-link" disabled={busy} aria-label={`Remove ${entry.filename}`} onClick={() => p.remove(entry.id)}>Remove</button></div>
        </li>)}{!p.generatorFeedback && pendingEntries}</ul>
      </section>}
      {pasted && <p className="cw-meta">Pasted text is still a draft. Add it to the case, or return to intake later to find it.</p>}
      <div className="cw-row cw-controls">
        <button type="button" className={p.replayAllowed ? undefined : "cw-primary"} disabled={busy} onClick={p.manual}>Continue with manual review</button>
      </div>
    </section>
    <aside className="cw-side">
      <section><h2>Work with a sample</h2><p>Explore a fictional case using supplied evidence.</p>
        <label className="cw-field">Synthetic scenario
          <select value={sample} disabled={busy} onChange={e => setSample(e.target.value)}>
            {p.choices.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
        <button type="button" disabled={busy} onClick={() => hasEvidence || pasted ? setReplace(true) : load()}>Load sample evidence</button>
        {p.scenario && <p className="cw-meta">Loaded sample · {p.scenario}</p>}
      </section>
      <section><h2>Create synthetic evidence</h2>
        <p>Generate a fictional text record on this device. No personal details or uploaded files are used. Each record is labelled synthetic.</p>
        <label className="cw-field">Fictional situation
          <select value={generatedScenario} disabled={busy} onChange={e => setGeneratedScenario(e.target.value as SyntheticRecipe["scenario"])}>
            <option value="officer">Officer impersonation</option>
            <option value="delivery">Delivery payment fraud</option>
            <option value="loan">Loan payment pressure</option>
          </select>
        </label>
        <label className="cw-field">Payment outcome
          <select value={payment} disabled={busy} onChange={e => setPayment(e.target.value as SyntheticRecipe["payment"])}>
            <option value="paid">Paid</option><option value="pending">Pending</option>
          </select>
        </label>
        <button type="button" disabled={busy} onClick={() => p.addGenerated(generatedScenario, payment)}>Generate synthetic text</button>
        {operationFeedback(p.generatorFeedback)}
        {p.generatorFeedback && pendingEntries.length > 0 && <div className="cw-inventory"><ul>{pendingEntries}</ul></div>}
        <p>Live analysis requires Gemini consent. Generated records do not have a prepared replay.</p>
        {p.consentByGenerator && <><div className="cw-row">{consentButton}</div>{consentNote}</>}
      </section>
      <section><h3>Private to this tab</h3><p>Refresh or quick exit clears this workspace. Keep a copy of your originals somewhere safe.</p></section>
    </aside>
    {consentRevision === p.record.revision && p.liveAllowed && !busy && <WorkspaceDialog title="Send this evidence to Gemini?" onDismiss={() => setConsentRevision(null)}>
      <p>NyayaFlow will send the complete contents of these synthetic files through its analysis server to Google Gemini to extract a timeline and payment details.</p>
      <ul>{p.selected.map(item => <li key={item.id}>{item.id} · {item.filename} · {(item.size / 1024).toFixed(1)} KiB</li>)}</ul>
      <p>Google may process or retain the request. Closing the tab cannot recall bytes already sent.</p>
      <form method="dialog" className="cw-row"><button type="submit">Keep local</button>
        <button type="button" className="cw-primary" onClick={() => { setConsentRevision(null); p.analyze(consentRevision); }}>I consent. Send synthetic evidence</button></form>
    </WorkspaceDialog>}
    {replace && <WorkspaceDialog title="Replace this intake?" onDismiss={() => setReplace(false)}>
      <p>Loading {sample} replaces the current case. Your unsaved pasted text stays in this tab.</p>
      <div className="cw-row"><button type="button" onClick={() => setReplace(false)}>Keep current case</button>
        <button type="button" onClick={load}>Replace with sample</button></div>
    </WorkspaceDialog>}
  </div>;
}
