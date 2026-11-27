/**
 * [INPUT]: Receives the original public E4 bytes with the initial route response.
 * [OUTPUT]: Compares E4 and a one-byte copy against the same retained manifest.
 * [POS]: Demonstrates the production hashing and comparison functions without a fetch.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useState } from "react";
import {
  buildManifest, captureEvidence, EvidenceError, recordCapture, recordHash, verifyFiles,
  type EvidenceManifest, type VerificationItem,
} from "@/lib/evidence";
import { FileComparison } from "./VerificationResults";
import styles from "./verifier.module.css";

interface Original {
  file: File;
  manifest: EvidenceManifest;
  result: VerificationItem;
}

function safeMessage(error: unknown) {
  return error instanceof EvidenceError ? error.message : "The sample could not be compared on this device.";
}

export function ByteDemo({ sampleBase64 }: { sampleBase64: string }) {
  const [original, setOriginal] = useState<Original | null>(null);
  const [changed, setChanged] = useState<VerificationItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");

  async function compareOriginal() {
    setBusy(true);
    setError("");
    setAnnouncement("Comparing the original sample.");
    try {
      const file = original?.file ?? new File(
        [Uint8Array.from(atob(sampleBase64), (character) => character.charCodeAt(0))],
        "chat.txt", { type: "text/plain" },
      );
      let manifest = original?.manifest;
      if (!manifest) {
        const item = await captureEvidence("E4", file);
        manifest = buildManifest(
          { caseId: "NF-01", revision: 1, evidence: [item] },
          [item.id], [recordCapture(item), recordHash(item)],
        );
      }
      const [result] = (await verifyFiles(manifest, [file])).items;
      setOriginal({ file, manifest, result });
      setAnnouncement(`Original comparison complete. Result: ${result.status}.`);
    } catch (reason) {
      setError(safeMessage(reason));
      setAnnouncement("");
    } finally {
      setBusy(false);
    }
  }

  async function compareCopy() {
    if (!original) return;
    setBusy(true);
    setError("");
    setAnnouncement("Comparing the changed copy.");
    try {
      const bytes = new Uint8Array(await original.file.arrayBuffer());
      const reference = new TextEncoder().encode("000123450001");
      const start = bytes.findIndex((_, index) => reference.every((byte, offset) => bytes[index + offset] === byte));
      if (start < 0) throw new EvidenceError("The sample does not contain the demonstration reference.");
      bytes[start + reference.length - 1] = 0x39; // Change ASCII 1 to ASCII 9 in a fresh copy.
      const copy = new File([bytes], original.file.name, { type: original.file.type });
      const [result] = (await verifyFiles(original.manifest, [copy])).items;
      setChanged(result);
      setAnnouncement(`Changed copy comparison complete. Result: ${result.status}.`);
    } catch (reason) {
      setError(safeMessage(reason));
      setAnnouncement("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="demo-heading" className={styles.demo}>
      <p className={styles.kicker}>Synthetic sample</p>
      <h2 id="demo-heading">What changes with one byte?</h2>
      <p>Compare the sample chat with its manifest. Then change the last digit of a payment reference from 1 to 9 in a copy and compare it with the same manifest.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} disabled={busy} onClick={compareOriginal}>
          {original ? "Compare original again" : "Compare original"}
        </button>
        <button type="button" className={styles.secondary} disabled={!original || busy} onClick={compareCopy}>Change one byte and compare</button>
      </div>
      <span className={styles.srOnly} role="status">{announcement}</span>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {original && <div className={styles.demoResult}><h3>Original chat</h3><FileComparison item={original.result} /></div>}
      {changed && <div className={styles.demoResult}><h3>Changed copy</h3><FileComparison item={changed} /></div>}
    </section>
  );
}
