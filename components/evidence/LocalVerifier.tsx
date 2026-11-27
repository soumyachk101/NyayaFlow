/**
 * [INPUT]: Receives the bundled E4 sample and user-selected manifest, originals or ZIP.
 * [OUTPUT]: Exports LocalVerifier with local comparison controls, results and the byte-change demo.
 * [POS]: Connects /verify to the evidence library without sending or persisting the files.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  EvidenceError, hashComparisonLimit, readManifest, verifyFiles, verifyZip, type VerificationReport,
} from "@/lib/evidence";
import { ByteDemo } from "./ByteDemo";
import { VerificationResults } from "./VerificationResults";
import styles from "./verifier.module.css";

type Mode = "files" | "zip";

export function LocalVerifier({ sampleBase64 }: { sampleBase64: string }) {
  const [mode, setMode] = useState<Mode>("files");
  const [source, setSource] = useState<File | null>(null);
  const [originals, setOriginals] = useState<File[]>([]);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function clearResult() {
    setReport(null);
    setError("");
  }

  function selectMode(next: Mode) {
    setMode(next);
    setSource(null);
    setOriginals([]);
    clearResult();
  }

  async function compare() {
    if (!source || busy) return;
    clearResult();
    setBusy(true);
    try {
      const comparison = mode === "zip"
        ? await verifyZip(source)
        : await verifyFiles(await readManifest(source), originals);
      setReport(comparison);
    } catch (reason) {
      setError(reason instanceof EvidenceError ? reason.message : "The selected files could not be read on this device.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <header className={styles.header}>
          <Link href="/" prefetch={false}>NyayaFlow home</Link>
          <h1>Evidence verifier</h1>
          <p>Compare files with a NyayaFlow evidence manifest. Your files stay on this device.</p>
        </header>
        <section className={styles.panel} aria-labelledby="compare-heading">
          <h2 id="compare-heading">Verify your files</h2>
          <fieldset className={styles.controls} disabled={busy}>
            <legend>Choose an input</legend>
            <div className={styles.modes}>
              <label><input type="radio" name="verify-mode" checked={mode === "files"} onChange={() => selectMode("files")} /> Manifest and files</label>
              <label><input type="radio" name="verify-mode" checked={mode === "zip"} onChange={() => selectMode("zip")} /> ZIP package</label>
            </div>
            <div key={mode} className={styles.pickers}>
              <label>
                {mode === "zip" ? "Evidence ZIP" : "Evidence manifest (JSON)"}
                <input type="file" accept={mode === "zip" ? ".zip,application/zip" : ".json,application/json"}
                  onChange={(event) => { setSource(event.target.files?.[0] ?? null); clearResult(); }} />
              </label>
              {mode === "files" && <label>
                Original evidence files
                <input type="file" multiple aria-describedby="originals-hint"
                  onChange={(event) => { setOriginals(Array.from(event.target.files ?? [])); clearResult(); }} />
              </label>}
            </div>
            {mode === "files" && <p id="originals-hint" className={styles.caption}>Select originals by their filenames or use the ID filenames from the package. Unselected entries appear as missing.</p>}
            <button type="button" className={styles.primary} disabled={!source || busy} onClick={compare}>
              {busy ? "Verifying…" : mode === "zip" ? "Verify ZIP" : "Verify files"}
            </button>
          </fieldset>
          <span className={styles.srOnly} role="status">{busy ? "Verifying files on this device." : report ? "Verification complete. Comparison results are available below." : ""}</span>
          {error && <p className={styles.error} role="alert"><strong>Unable to verify.</strong> {error}</p>}
          {report && <VerificationResults report={report} />}
        </section>
        <section className={styles.limits} aria-labelledby="meaning-heading">
          <h2 id="meaning-heading">What a match establishes</h2>
          <p>{hashComparisonLimit}</p>
        </section>
        <ByteDemo sampleBase64={sampleBase64} />
      </div>
    </main>
  );
}
