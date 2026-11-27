/**
 * [INPUT]: Uses the case workspace, local exports, quick exit and Gemini request boundaries.
 * [OUTPUT]: Exports privacy metadata and the demo privacy notice.
 * [POS]: The information layout wraps this article with the main landmark and footer.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy · NyayaFlow",
  description: "See what stays in your browser and what NyayaFlow’s optional live features send to Google Gemini.",
};

export default function PrivacyPage() {
  return (
    <article>
      <h1>Privacy Policy</h1>
      <p>Use fictional material in this demo. Keep real evidence and personal information out of the workspace.</p>

      <section>
        <h2>What stays in your browser</h2>
        <p>
          NyayaFlow keeps your case draft, original files, pasted text, review edits and evidence history in the tab’s
          memory. Leaving or reloading the workspace clears that draft. Manual review, sample replay, draft preparation
          and simulated handoffs run in the browser. So does the <Link href="/verify" prefetch={false}>evidence verifier</Link>.
        </p>
      </section>

      <section>
        <h2>Website requests</h2>
        <p>
          The hosting service receives request details when you visit, such as your network address and the page
          you requested. Any access logs and their retention depend on where the demo is hosted.
        </p>
      </section>

      <section>
        <h2>What goes to Google Gemini</h2>
        <p>NyayaFlow contacts Gemini only when live mode is configured and you consent to the specific request.</p>
        <p>
          <strong>Live analysis.</strong> When you consent, your selected synthetic originals and their fingerprints go
          to the NyayaFlow server along with case and request IDs. The server checks the files and passes the selected
          content and evidence IDs to Gemini. Your other files, review edits and reporting details stay in the tab.
          The app processes the submitted content without saving a server-side case.
        </p>
        <p>
          <strong>Catalog help.</strong> When you consent to a lookup, the server sends Gemini the catalog topic and
          date you chose. It can send matching entries from the bundled legal catalog back to Gemini during the lookup.
          This request carries no case record, evidence or free-text notes.
        </p>
        <p>
          Google’s unpaid service terms allow it to use submitted content and responses to improve its products and to
          have people review them. Its paid service terms describe temporary logging of prompts and responses for safety,
          security and required disclosures. Which terms apply depends on the Gemini account used to run this demo.
          The <a href="https://aistudio.google.com/docs/terms">Gemini API Additional Terms of Service</a> explain which rules apply.
        </p>
      </section>

      <section>
        <h2>Downloads, quick exit and external links</h2>
        <p>
          Drafts can contain reviewed details and evidence metadata. An evidence ZIP can also contain any originals you
          choose to include. Downloaded files can remain on your device or in synced folders and backups.
        </p>
        <p>
          Quick exit clears the active workspace, cancels pending requests from the tab and replaces the current page
          with a kitchen reference. Earlier browser history, download records, saved files and copied text can remain.
          Data already received by another service is subject to that service’s practices.
        </p>
        <p>
          External links open the destination without attaching your case. The destination can record your visit and
          keep information you submit under its own policies. Calls can leave records on your device or with your phone provider.
        </p>
      </section>

      <section>
        <h2>Terms and contact</h2>
        <p>Read the <Link href="/terms" prefetch={false}>Terms &amp; Conditions</Link> for demo use. For questions, see <Link href="/contact" prefetch={false}>Contact</Link>.</p>
      </section>
    </article>
  );
}
