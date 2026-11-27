/**
 * [INPUT]: Reads the retained File, capture metadata, selected locator and measured receipt regions.
 * [OUTPUT]: Exports the original-file viewer with keyboard-scrollable text and links to cited evidence locations.
 * [POS]: Connects intake and review to the same original bytes. Native dialogs restore source-link focus.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useEffect, useRef, useState } from "react";
import type { CaseRecord } from "@/lib/domain";
import { WorkspaceDialog } from "@/components/intake/WorkspaceDialog";
import { getReceiptRegion } from "./receiptRegions";

type Evidence = CaseRecord["evidence"][number];
type SourceRef = CaseRecord["events"][number]["description"]["refs"][number];
export type OpenSource = (id: string, ref?: SourceRef) => void;

function locationLabel(locator: string) {
  const range = readRange(locator);
  if (range) return range[0] === range[1] ? "Line " + range[0] : "Lines " + range.join("–");
  return locator.replace(/^image:/, "Image · ").replace(/^audio:/, "Audio · ");
}

export function SourceLinks({ refs, open }: { refs: SourceRef[]; open: OpenSource }) {
  const locations = new Map<string, SourceRef>();
  for (const ref of refs) {
    const key = ref.evidenceId + "|" + ref.locator;
    const previous = locations.get(key);
    // Several excerpts can support a fact at one location. Open the whole location in that case.
    locations.set(key, previous && previous.excerpt !== ref.excerpt ? { ...ref, excerpt: null } : ref);
  }
  return <span className="cw-sources">{Array.from(locations, ([key, ref]) =>
    <button className="cw-source" type="button" key={key}
      aria-label={`View source ${ref.evidenceId}, ${locationLabel(ref.locator)}`}
      onClick={() => open(ref.evidenceId, ref)}>{ref.evidenceId} · {locationLabel(ref.locator)}</button>
  )}</span>;
}

function readRange(locator?: string) {
  const match = locator?.match(/^text:lines?\s+(\d+)(?:\s*[-–]\s*(\d+))?/i);
  return match ? [Number(match[1]), Number(match[2] ?? match[1])] : null;
}

function audioStart(locator?: string) {
  const match = locator?.match(/^audio:(\d{1,3}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function SourceViewer({ evidence, file, source, dismiss, transcript }: {
  evidence: Evidence;
  file: File;
  source?: SourceRef;
  dismiss: () => void;
  transcript?: string;
}) {
  const image = useRef<HTMLImageElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let current = true;
    let url: string | undefined;
    if (evidence.sourceKind === "text") {
      file.text().then(value => { if (current) setContent(value); }).catch(() => { if (current) setError(true); });
    } else {
      url = URL.createObjectURL(file);
      const element = image.current ?? audio.current;
      if (element) element.src = url;
    }
    const release = () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
    window.addEventListener("nyayaflow:exit", release, { once: true });
    return () => { window.removeEventListener("nyayaflow:exit", release); release(); };
  }, [file, evidence.sourceKind]);
  const range = readRange(source?.locator);
  const start = audioStart(source?.locator);
  const region = evidence.sourceKind === "image" && source ? getReceiptRegion(evidence.sha256, source.locator) : null;
  return <WorkspaceDialog title={evidence.filename} onDismiss={dismiss}>
    <p className="cw-meta">{evidence.id} · {evidence.sourceKind === "text" ? "UTF-8 text" : "Original file"} · {(file.size / 1024).toFixed(1)} KiB</p>
    {source && <div className="cw-callout"><strong>{locationLabel(source.locator)}</strong>
      {source.excerpt && <blockquote>{source.excerpt}</blockquote>}</div>}
    {evidence.sourceKind === "image" && <div className="cw-image-preview">
      <picture><img ref={image} className="cw-preview-image" alt={`Original evidence ${evidence.filename}`} onError={() => setError(true)} /></picture>
      {region && !error && <svg className="cw-receipt-outline" viewBox={`0 0 ${region.width} ${region.height}`} aria-hidden="true">
        <rect {...region.rect} />
      </svg>}
    </div>}
    {evidence.sourceKind === "audio" && <>
      <audio controls ref={audio} preload="metadata" aria-label={evidence.filename} onError={() => setError(true)}
        onLoadedMetadata={event => { if (start !== null && start < event.currentTarget.duration) event.currentTarget.currentTime = start; }} />
      {transcript && <details><summary>Recording transcript</summary><p>{transcript}</p></details>}
    </>}
    {evidence.sourceKind === "text" && content !== null && (
      <div className="cw-text-preview" role="region" aria-label="Original text" tabIndex={0}>
        <ol>{content.split(/\r\n|\n|\r/).map((line, i) => (
          <li key={i}>{range && i + 1 >= range[0] && i + 1 <= range[1] ? <mark>{line}</mark> : line}</li>
        ))}</ol>
      </div>
    )}
    {error && <p role="alert">This browser could not display the original.</p>}
    <details><summary>Capture details</summary><p>Captured on this device at {evidence.capturedAt}. Device time is unverified.</p>
      <p>SHA-256</p><code className="cw-hash">{evidence.sha256}</code></details>
  </WorkspaceDialog>;
}
