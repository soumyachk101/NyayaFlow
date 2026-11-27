/**
 * [INPUT]: Uses UrgentHelpLink and the project's public GitHub issue tracker.
 * [OUTPUT]: Exports contact metadata and an article with immediate help and project feedback links at /contact.
 * [POS]: Directs urgent needs to emergency resources and app feedback to the public tracker.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";
import { UrgentHelpLink } from "@/components/safety/UrgentHelpLink";

export const metadata: Metadata = {
  title: "Contact · NyayaFlow",
  description: "Find immediate help in India or share feedback about the NyayaFlow app.",
};

export default function ContactPage() {
  return (
    <article>
      <h1>Contact</h1>

      <section>
        <h2>Immediate help</h2>
        <p>See <UrgentHelpLink>Urgent help in India</UrgentHelpLink> for emergency contacts.</p>
      </section>

      <section>
        <h2>Project feedback</h2>
        <p>The project’s issue tracker is public. Leave out evidence, case details and identifying information when you post.</p>
        <p><a href="https://github.com/soumyachk101/NyayaFlow/issues">NyayaFlow issues on GitHub (public)</a></p>
      </section>
    </article>
  );
}
