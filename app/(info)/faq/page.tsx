/**
 * [INPUT]: Uses UrgentHelpLink and Next.js links to case entry, privacy, verification and project feedback.
 * [OUTPUT]: Exports FAQ metadata and an article with native disclosures at /faq.
 * [POS]: Explains the case workflow and its limits independently of the workspace.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";
import Link from "next/link";
import { UrgentHelpLink } from "@/components/safety/UrgentHelpLink";

export const metadata: Metadata = {
  title: "Frequently asked questions · NyayaFlow",
  description: "How to try the NF-01 replay, review evidence, prepare drafts and use quick exit.",
};

export default function FaqPage() {
  return (
    <article>
      <h1 id="faq-title">Frequently asked questions</h1>
      <p>If you need help now, see <UrgentHelpLink>Urgent help in India</UrgentHelpLink>.</p>

      <section aria-labelledby="faq-title">
        <details>
          <summary>How do I start the NF-01 replay?</summary>
          <p>
            <Link href="/case?demo=NF-01" prefetch={false}>Open the synthetic demo</Link>, keep the full sample selected and choose
            {" "}<strong>Use labelled replay</strong>. Replay uses prepared results on this device.
          </p>
        </details>

        <details>
          <summary>When does evidence leave my device?</summary>
          <p>
            Manual review and replay keep evidence on this device. If live analysis is available,
            {" "}<strong>Review Gemini consent</strong> lists the selected synthetic files. Choosing
            {" "}<strong>I consent. Send synthetic evidence</strong> sends those files in full and their evidence IDs
            to Google Gemini through NyayaFlow’s server. See the <Link href="/privacy" prefetch={false}>Privacy Policy</Link> for details.
          </p>
        </details>

        <details>
          <summary>How do I prepare drafts or simulate a handoff?</summary>
          <p>
            Check the case details and choose <strong>Complete review</strong>, then
            {" "}<strong>Preview drafts and package</strong>. You choose what to save and share.
            {" "}<strong>Simulate handoff locally</strong> creates a sample receipt on this device.
            For a real incident, use <UrgentHelpLink>Urgent help in India</UrgentHelpLink> for official channels.
          </p>
        </details>

        <details>
          <summary>What does the evidence verifier prove?</summary>
          <p>
            The <Link href="/verify" prefetch={false}>Evidence verifier</Link> checks on this device whether a file’s byte length
            and SHA-256 fingerprint match the supplied manifest. Authorship, authenticity, completeness,
            capture time and legal admissibility require independent checks.
          </p>
        </details>

        <details>
          <summary>What traces can remain after Quick exit?</summary>
          <p>
            <strong>Quick exit</strong> clears the workspace from this tab and opens <strong>Kitchen measures</strong>.
            Browser history, downloaded files and clipboard contents can remain.
          </p>
        </details>
      </section>

      <p>For bugs or feedback, <Link href="/contact" prefetch={false}>contact the project</Link>.</p>
    </article>
  );
}
