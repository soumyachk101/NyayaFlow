/**
 * [INPUT]: Receives case metadata, file outcomes and package document paths from the verifier.
 * [OUTPUT]: Exports VerificationResults with a package document disclosure and FileComparison with text outcomes, digests and byte lengths.
 * [POS]: Shares file comparisons between the local verifier and the E4 demo. The report layout wraps long identifiers.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { VerificationItem, VerificationReport } from "@/lib/evidence";
import styles from "./verifier.module.css";

const labels = { match: "Match", mismatch: "Mismatch", missing: "Missing", extra: "Extra file" };

function Digest({ title, digest, size }: { title: string; digest: string | null; size: number | null }) {
  return (
    <div className={styles.digest}>
      <dt>{title}{size !== null && <span> · {size.toLocaleString()} bytes</span>}</dt>
      <dd>{digest ? <code>{digest}</code> : "Unavailable"}</dd>
    </div>
  );
}

export function FileComparison({ item }: { item: VerificationItem }) {
  return (
    <div className={styles.comparison}>
      <div className={styles.fileHeading}>
        <strong>{item.path}</strong>
        <span className={styles.outcome} data-status={item.status}>{labels[item.status]}</span>
      </div>
      <dl className={styles.digests}>
        <Digest title="Manifest SHA-256" digest={item.expectedSha256} size={item.expectedSize} />
        <Digest title="File SHA-256" digest={item.actualSha256} size={item.actualSize} />
      </dl>
    </div>
  );
}

export function VerificationResults({ report }: { report: VerificationReport }) {
  return (
    <section aria-label="Comparison results" className={styles.results}>
      <h3>Comparison results</h3>
      <p className={styles.caption}>{report.caseId} · Revision {report.revision}</p>
      {report.items.length === 0 && <p>The manifest and selection contain no evidence files.</p>}
      <ul className={styles.resultList}>
        {report.items.map((item) => <li key={item.path}><FileComparison item={item} /></li>)}
      </ul>
      {report.packageDocuments.length > 0 && (
        <details className={styles.documents}>
          <summary>Package documents outside the manifest ({report.packageDocuments.length})</summary>
          <ul>{report.packageDocuments.map((name) => <li key={name}>{name}</li>)}</ul>
        </details>
      )}
    </section>
  );
}
