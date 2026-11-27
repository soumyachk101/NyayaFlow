/**
 * [INPUT]: Receives an explicit topic, calendar date and one-request consent. Listens for workspace exit.
 * [OUTPUT]: Exports CatalogHelp to request dated sources and display only records resolved from the bundled catalog.
 * [POS]: Runs independently of the local matcher and drafts. No case or evidence enters the request.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { EXIT_EVENT } from "@/components/safety/exit";
import { dateSchema } from "@/lib/domain/schemas";
import { lookupCatalog, type CatalogEntry } from "@/lib/legal";
import { OfficialSource } from "./LegalSources";

const topics = ["police complaint", "electronic evidence", "personation", "extortion", "cheating",
  "intimidation", "identity theft", "domestic violence"] as const;
type Result = { state: "idle" | "loading" | "cancelled" | "error" } | { state: "ready"; records: CatalogEntry[] };

function trustedRecords(body: unknown, operationId: string, query: string, date: string) {
  if (!body || typeof body !== "object" || !("operationId" in body) || body.operationId !== operationId ||
    !("records" in body) || !Array.isArray(body.records)) throw new Error("Invalid catalog response.");
  const eligible = lookupCatalog(query, date);
  const ids = new Set<string>();
  for (const item of body.records) {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !eligible.some(entry => entry.id === item.id)) {
      throw new Error("Unknown catalog entry.");
    }
    ids.add(item.id);
  }
  return eligible.filter(entry => ids.has(entry.id));
}

export function CatalogHelp() {
  const [query, setQuery] = useState<string>(topics[0]);
  const [asOfDate, setDate] = useState("");
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<Result>({ state: "idle" });
  const request = useRef<AbortController | null>(null);
  const pending = result.state === "loading";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(asOfDate) && dateSchema.safeParse(asOfDate).success;

  useEffect(() => {
    function release() {
      request.current?.abort();
      request.current = null;
    }
    function exit() {
      release();
      setConsent(false);
      setResult({ state: "cancelled" });
    }
    window.addEventListener(EXIT_EVENT, exit);
    return () => { window.removeEventListener(EXIT_EVENT, exit); release(); };
  }, []);

  async function submit() {
    if (!consent || !validDate || !topics.some(topic => topic === query) || request.current) return;
    const controller = new AbortController();
    const operationId = crypto.randomUUID();
    request.current = controller;
    setConsent(false);
    setResult({ state: "loading" });
    try {
      const response = await fetch("/api/catalog-help", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ operationId, consent: true, query, asOfDate }),
      });
      if (!response.ok) throw new Error("Catalog help unavailable.");
      const records = trustedRecords(await response.json(), operationId, query, asOfDate);
      if (request.current === controller) setResult({ state: "ready", records });
    } catch {
      if (request.current === controller) setResult({ state: controller.signal.aborted ? "cancelled" : "error" });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function reset() { setConsent(false); setResult({ state: "idle" }); }

  return <details><summary>Catalog help with Google Gemini</summary>
    <form className="cw-stack" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <label className="cw-field">Catalog topic<select value={query} disabled={pending}
        onChange={e => { setQuery(e.target.value); reset(); }}>
        {topics.map(topic => <option key={topic}>{topic}</option>)}
      </select></label>
      <label className="cw-field">As-of date<input type="date" required value={asOfDate} disabled={pending}
        onChange={e => { setDate(e.target.value); reset(); }} /></label>
      <label><input type="checkbox" checked={consent} disabled={pending || !validDate}
        onChange={e => setConsent(e.target.checked)} /> I agree to send this topic and date to Google Gemini for this lookup.</label>
      <div className="cw-row"><button type="submit" disabled={!validDate || !consent || pending}>Look up catalog sources</button>
        {pending && <button type="button" onClick={() => {
          request.current?.abort(); request.current = null; setResult({ state: "cancelled" });
        }}>Cancel lookup</button>}</div>
    </form>
    <div role="status">
      {pending && <p>Looking up official sources…</p>}
      {result.state === "cancelled" && <p>Lookup cancelled. You can start another lookup with fresh consent.</p>}
      {result.state === "error" && <p>Catalog help is unavailable. Your local legal matches and drafts are still available. You can consent and try again.</p>}
      {result.state === "ready" && !result.records.length && <p>No catalog sources were available for this topic on the selected date.</p>}
    </div>
    {result.state === "ready" && result.records.map(entry => <article className="cw-rule" key={entry.id}>
      <strong>{entry.act} · {entry.section}</strong><p>{entry.title}</p><OfficialSource entry={entry} />
    </article>)}
  </details>;
}
