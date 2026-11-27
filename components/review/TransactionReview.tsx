/**
 * [INPUT]: Reads case transactions and uses the domain to edit facts, select payment alternatives and calculate confirmed loss.
 * [OUTPUT]: Exports TransactionReview and PaymentTotals for factual review and the action board.
 * [POS]: Keeps pending and conflicting transfers visible, retains rejected edits, and focuses added payments.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useRef, useState } from "react";
import { confirmedOutgoingPaise, editTransactionFact, resolveTransactionConflict, type CaseRecord, type TransactionField } from "@/lib/domain";
import { FactField } from "./FactField";
import { money, newTransfer, unknown, type Transfer } from "./fields";
import type { OpenSource } from "./SourceViewer";

export type Revise = (next: CaseRecord, label: string, previous?: unknown) => void;
export function PaymentTotals({ record }: { record: CaseRecord }) {
  const pending = record.transactions.filter(tx => tx.status.value === "pending" && tx.direction.value === "outgoing");
  return <div className="cw-totals">
    <div><span>Confirmed outgoing</span><strong>{record.reviewComplete ? money(confirmedOutgoingPaise(record)) : "Awaiting review"}</strong></div>
    <div><span>Reported pending</span>{pending.length ? pending.map(tx =>
      <strong key={tx.id}>{tx.amountPaise.value === null ? "Amount unknown" : money(tx.amountPaise.value)}</strong>
    ) : <strong>No pending outgoing payments</strong>}</div>
  </div>;
}

export function TransactionReview({ record, revise, open }: { record: CaseRecord; revise: Revise; open: OpenSource }) {
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState("");
  const [addedId, setAddedId] = useState<string | null>(null);
  const focusAdded = useRef<string | null>(null);
  function edit<K extends TransactionField>(tx: Transfer, key: K, next: NonNullable<Transfer[K]>) {
    try {
      const updated = editTransactionFact(record, tx.id, key, next.value, next.refs);
      revise(updated, `Payment ${record.transactions.indexOf(tx) + 1} · ${key}`);
      setError("");
      return true;
    } catch {
      return false;
    }
  }
  return <section className="cw-sheet">
    <div className="cw-section-head"><h2>Payments</h2><button type="button" disabled={record.transactions.length >= 30}
      onClick={() => {
        const transfer = newTransfer();
        focusAdded.current = transfer.id;
        setAddedId(transfer.id);
        revise({ ...record, revision: record.revision + 1, reviewComplete: false, transactions: [...record.transactions, transfer] }, "Added a reported payment");
      }}>Add payment</button></div>
    <PaymentTotals record={record} />
    <p>Only reviewed, successful outgoing payments count toward the confirmed total.</p>
    {error && <p role="alert">{error}</p>}
    {record.transactions.length > 0 && <button type="button" className="cw-link" aria-pressed={revealed} onClick={() => setRevealed(!revealed)}>
      {revealed ? "Mask payment identifiers" : "Show payment identifiers"}</button>}
    {record.transactions.map((tx, index) => {
      const reference = tx.reference.value;
      const disputed = reference !== null && record.transactions.some(other => other.id !== tx.id && other.reference.value === reference);
      return <details className="cw-transfer" key={tx.id} open={disputed || record.transactions.length === 1 || tx.id === addedId || undefined}>
      <summary ref={node => { if (node && focusAdded.current === tx.id) { focusAdded.current = null; node.focus(); } }}><span>Payment {index + 1}<strong>{tx.amountPaise.value !== null ? money(tx.amountPaise.value) : "Amount unknown"}</strong></span>
        <span className={`cw-tag ${tx.status.value === "pending" ? "cw-amber" : ""}`}>{tx.status.value ?? "Status unknown"}</span></summary>
      <div className="cw-facts">
        <FactField label="Amount" fact={tx.amountPaise} amount open={open} save={f => edit(tx, "amountPaise", f)} />
        <FactField label="Payment status" fact={tx.status} choices={["success", "pending", "failed"] as const} open={open} save={f => edit(tx,"status",f)} />
        <FactField label="Direction" fact={tx.direction} choices={["outgoing", "incoming"] as const} open={open} save={f => edit(tx,"direction",f)} />
        <FactField label="Reference" fact={tx.reference} conceal={!revealed} open={open} save={f => edit(tx,"reference",f)} />
        <FactField label="Recipient payment address" fact={tx.recipientVpa} conceal={!revealed} open={open} save={f => edit(tx,"recipientVpa",f)} />
        <FactField label="Masked recipient account" fact={tx.recipientAccountMasked} conceal={!revealed} open={open} save={f => edit(tx,"recipientAccountMasked",f)} />
        <FactField label="Bank shown on payment evidence" fact={tx.displayedBank ?? unknown<string>()} maxLength={128}
          open={open} save={f => edit(tx, "displayedBank", f)} />
        <FactField label="Payment date or time" fact={tx.occurredAt} date open={open} save={f => edit(tx,"occurredAt",f)} />
      </div>
      {disputed && reference !== null && <div className="cw-callout">
        <p>Another row reports this payment reference with different details. Inspect both rows before choosing one.</p>
        <button type="button" onClick={() => {
          try {
            revise(resolveTransactionConflict(record, reference, tx.id), "Selected a payment alternative");
            setError("");
          } catch { setError("The payment alternative could not be saved."); }
        }}>Keep payment {index + 1} for this reference</button>
      </div>}
    </details>;})}
    {record.transactions.length === 0 && <p className="cw-empty">No payments recorded.</p>}
  </section>;
}
