/**
 * [INPUT]: Uses a reviewed case revision, retained originals, custody events and WorkspaceDialog's scrollable body and footer.
 * [OUTPUT]: Exports PacketPanel for selecting originals, previewing drafts and consenting to each artifact download in the footer.
 * [POS]: Opens the verifier in a separate tab. On preview dismissal it releases download URLs and focuses the preparation button.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { unzipSync } from "fflate";
import type { CaseRecord } from "@/lib/domain";
import type { CustodyEvent } from "@/lib/evidence";
import { buildPacket } from "@/lib/exports";
import { WorkspaceDialog } from "@/components/intake/WorkspaceDialog";

type Artifact = { label: string; filename: string; blob: Blob; url: string; content?: string; members?: string[] };
type Packet = Awaited<ReturnType<typeof buildPacket>>;
type Props = { record: CaseRecord; originals: ReadonlyMap<string, File>; events: CustodyEvent[] };

async function describe(packet: Packet, prefix: string): Promise<Omit<Artifact, "url">[]> {
  const items: Omit<Artifact, "url">[] = [];
  async function add(label: string, filename: string, blob: Blob | null, preview?: string | null) {
    if (!blob) return;
    const item: Omit<Artifact, "url"> = { label, filename: prefix + "-" + filename, blob };
    if (filename.endsWith(".zip")) {
      const members: string[] = [];
      unzipSync(new Uint8Array(await blob.arrayBuffer()), { filter: entry => { members.push(entry.name); return false; } });
      item.members = members;
    } else {
      item.content = preview ?? await blob.text();
    }
    items.push(item);
  }
  await add("Complaint draft", "complaint-draft.pdf", packet.complaintPdf, packet.complaintPreview);
  await add("Reviewed case", "case.json", packet.caseJson);
  await add("Bank handoff draft", "bank-handoff.json", packet.bankJson);
  await add("Evidence manifest", "evidence-manifest.json", packet.manifestJson);
  await add("Domestic support draft", "domestic-draft.pdf", packet.domesticDraft, packet.domesticPreview);
  await add("Complete evidence package", "evidence.zip", packet.evidenceZip);
  return items;
}

export function PacketPanel({ record, originals, events }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [items, setItems] = useState<Artifact[]>([]);
  const [current, setCurrent] = useState(0);
  const [permit, setPermit] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const prepareButton = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  const urls = useRef<string[]>([]);
  const revoke = () => { urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current = []; };
  useEffect(() => {
    const clear = () => { generation.current++; revoke(); };
    window.addEventListener("nyayaflow:exit", clear);
    return () => { clear(); window.removeEventListener("nyayaflow:exit", clear); };
  }, []);
  useEffect(() => {
    if (status === "Preparation cancelled.") prepareButton.current?.focus();
  }, [status]);
  function close() {
    generation.current++; revoke(); setItems([]); setCurrent(0); setPermit(false); setWorking(false);
  }
  async function prepare() {
    const token = ++generation.current;
    setWorking(true); setError(""); setStatus("Preparing drafts and package…");
    try {
      const packet = await buildPacket(record, originals, selected, events);
      if (generation.current !== token) return;
      const data = await describe(packet, record.caseId + "-r" + record.revision);
      if (generation.current !== token) return;
      const artifacts = data.map(item => {
        const url = URL.createObjectURL(item.blob); urls.current.push(url);
        return { ...item, url };
      });
      setCurrent(0); setPermit(false); setItems(artifacts); setStatus("Preparation complete.");
    } catch {
      if (generation.current === token) { revoke(); setStatus(""); setError("Could not prepare this revision. Check the selected originals and try again."); }
    } finally {
      if (generation.current === token) setWorking(false);
    }
  }
  const item = items[current];
  return <section className="cw-sheet" id="case-downloads" tabIndex={-1}>
    <h2>Prepare your downloads</h2>
    <p>Drafts contain reviewed details and evidence metadata. Select any original files to include in the ZIP.</p>
    {record.evidence.length > 0 ? <fieldset disabled={working}><legend>Originals to include</legend>
      {record.evidence.map(file => <label className="cw-check" key={file.id}>
        <input type="checkbox" checked={selected.includes(file.id)} onChange={e =>
          setSelected(e.target.checked ? [...selected, file.id] : selected.filter(id => id !== file.id))} />
        <span>{file.id} · {file.filename}<small>{(file.size / 1024).toFixed(1)} KiB</small></span>
      </label>)}</fieldset> : <p>No original files in this case.</p>}
    {error && <p role="alert" className="cw-warning">{error}</p>}
    <div className="cw-row"><button ref={prepareButton} type="button" className="cw-primary" disabled={working} onClick={prepare}>{working ? "Preparing preview…" : "Preview drafts and package"}</button>
      {working && <button type="button" onClick={() => { close(); setStatus("Preparation cancelled."); }}>Cancel preparation</button>}</div>
    <p className="cw-status" role="status">{status}</p>
    <p><a href="/verify" target="_blank" rel="noopener noreferrer">Verify downloaded files against a manifest (opens in a new tab)</a></p>
    {item && <WorkspaceDialog title="Preview your downloads" bodyLabel="Preview contents"
      onDismiss={() => { close(); prepareButton.current?.focus(); }}
      footer={<>
        <label className="cw-check"><input type="checkbox" checked={permit} onChange={e => setPermit(e.target.checked)} />
          <span>I reviewed the contents and it is safe to save these drafts. Downloads can leave a trace on this device.</span></label>
        {permit ? <a className="cw-button cw-primary" href={item.url} download={item.filename}>Download {item.label.toLowerCase()}</a>
          : <button type="button" className="cw-primary" disabled>Download {item.label.toLowerCase()}</button>}
        <p className="cw-meta">Drafts are prepared locally. You decide whether to share them.</p>
      </>}>
      <p>{record.caseId} · Revision {record.revision} · {selected.length} selected originals</p>
      <label className="cw-field">Document
        <select value={current} onChange={e => { setCurrent(Number(e.target.value)); setPermit(false); }}>{items.map((entry, index) =>
          <option key={entry.filename} value={index}>{entry.label}</option>)}</select></label>
      {item.content !== undefined && <pre className="cw-document">{item.content}</pre>}
      {item.members && <><h3>Files in the ZIP</h3><ul className="cw-members">{item.members.map(name => <li key={name}>{name}</li>)}</ul></>}
    </WorkspaceDialog>}
  </section>;
}
