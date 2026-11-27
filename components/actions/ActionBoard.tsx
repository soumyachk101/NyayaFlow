/**
 * [INPUT]: Reads a reviewed case, retained files, custody events, local action plan and separate offence and guidance matches.
 * [OUTPUT]: Exports ActionBoard with payment totals, official actions and sources, local drafts and simulated receipts.
 * [POS]: Hands the reviewed revision to PacketPanel and keeps simulations separate from user-opened channels.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useState } from "react";
import { planActions, simulateHandoff, type SimulatedReceipt } from "@/lib/actions";
import type { CaseRecord } from "@/lib/domain";
import type { CustodyEvent } from "@/lib/evidence";
import { evaluateGuidance, evaluateLegal } from "@/lib/legal";
import { PacketPanel } from "./PacketPanel";
import type { OpenSource } from "@/components/review/SourceViewer";
import { PaymentTotals } from "@/components/review/TransactionReview";
import { CatalogHelp } from "./CatalogHelp";
import { LegalSources } from "./LegalSources";

export function ActionBoard({ record, originals, events, edit, open }: {
  record: CaseRecord; originals: ReadonlyMap<string, File>; events: CustodyEvent[];
  edit: () => void; open: OpenSource;
}) {
  const plan = planActions(record);
  const candidates = evaluateLegal(record);
  const guidance = evaluateGuidance(record);
  const official = plan.actions.filter(item => item.href || item.id === "CONTACT_OWN_BANK");
  const [opened, setOpened] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<SimulatedReceipt | null>(null);
  const [simAction, setSimAction] = useState(official[0]?.id ?? "SIMULATE_DISPATCH");
  const [copy, setCopy] = useState("");
  return <div className="cw-review-grid"><div className="cw-stack">
    <section className="cw-sheet"><div className="cw-section-head"><h2>Your next steps</h2><button type="button" onClick={edit}>Edit reviewed case</button></div>
      <p>You choose which channel to open and what to share.</p>
      {record.transactions.length > 0 && <PaymentTotals record={record} />}
      <div className="cw-actions">{official.map(action => <article key={action.id}>
        <h3>{action.title}</h3><p>{action.description}</p>
        {action.href && <a className="cw-button" href={action.href} target={action.href.startsWith("https:") ? "_blank" : undefined} rel="noopener noreferrer"
          onClick={() => setOpened(ids => [...new Set([...ids, action.id])])}>
          {action.href.startsWith("tel:") ? "Call " + action.href.slice(4) : "Open official website"} <span aria-hidden="true">↗</span></a>}
        <span className="cw-meta">{opened.includes(action.id) ? "You opened this channel. Submission is unverified." : "Your choice · no contact made here"}</span>
      </article>)}</div>
    </section>
    {plan.callScript && <section className="cw-sheet"><details><summary>Financial cyber fraud call script</summary>
      <p>Reporting aid for your bank or 1930. Read or copy the details only when safe.</p>
      <pre className="cw-document" tabIndex={0}>{plan.callScript}</pre>
      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(plan.callScript); setCopy("Copied to clipboard."); }
        catch { setCopy("Select the script above to copy it manually."); } }}>Copy call script</button>
      <span className="cw-meta" role="status">{copy}</span></details></section>}
    <PacketPanel record={record} originals={originals} events={events} />
  </div><aside className="cw-side">
    <LegalSources title="Legal sources and possible offences" items={candidates} open={open}
      empty="No possible offence matched the confirmed incident answers and dated sources in this catalog." />
    <LegalSources title="Civil guidance and requested relief" items={guidance} open={open}
      empty="No civil guidance matched the confirmed incident answers and dated sources in this catalog." />
    <section><CatalogHelp /></section>
    <section><h3>Simulate a handoff</h3><p>Local demonstration. No data is sent to a bank or authority.</p>
      <label className="cw-field">Simulated action<select value={simAction} onChange={e => { setSimAction(e.target.value); setReceipt(null); }}>
        {official.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <button type="button" onClick={() => setReceipt(simulateHandoff(record, simAction))}>Simulate handoff locally</button>
      {receipt && <div className="cw-callout" role="status"><strong>Simulated receipt</strong><p>{receipt.id}</p>
        <span>Revision {receipt.caseRevision} · {receipt.createdAt}</span></div>}
    </section>
  </aside></div>;
}
