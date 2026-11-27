/**
 * [INPUT]: Uses native telephone links, the shared help dialog and exitToCover.
 * [OUTPUT]: Exports emergency contacts, help openers and the quick exit link.
 * [POS]: The entry and shell share controls independent of case or analysis state.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { Icon } from "../ui/Icon";
import Link from "next/link";
import { exitToCover } from "./exit";
import styles from "./safety.module.css";

export function QuickExitButton() {
  return (
    <a href="/cover" className={styles.exit} aria-describedby="exit-disclosure" onClick={(event) => {
      event.preventDefault();
      exitToCover();
    }}>
      <Icon name="exit" size={18} /> Quick exit
    </a>
  );
}

export function UrgentHelpButton({ languages = false }: { languages?: boolean }) {
  return (
    <Link href="/#urgent-help" prefetch={false} aria-haspopup="dialog" aria-controls="safety-guidance"
      className={languages ? styles.languageLink : styles.urgent}
      onClick={(event) => {
        const dialog = document.getElementById("safety-guidance");
        if (dialog instanceof HTMLDialogElement && typeof dialog.showModal === "function") {
          event.preventDefault();
          if (!dialog.open) dialog.showModal();
        }
      }}>
      <Icon name={languages ? "language" : "phone"} size={18} />
      {languages ? <>Safety guidance <span lang="hi">हिन्दी</span> · <span lang="bn">বাংলা</span></> : "Get urgent help"}
    </Link>
  );
}

export function EmergencyContacts() {
  return (
    <div className={styles.contacts}>
      <a className={styles.contact} href="tel:112">
        <span><span className={styles.contactLabel}>Immediate danger</span><strong className={styles.emergencyNumber}>112</strong></span>
        <span className={styles.callIcon}><Icon name="phone" size={20} /></span>
      </a>
      <p>If you are in physical danger, call if it is safe to speak.</p>
      <a className={styles.contact} href="tel:1930">
        <span><span className={styles.contactLabel}>Financial cyber fraud</span><strong>1930</strong></span>
        <span className={styles.callIcon}><Icon name="phone" size={20} /></span>
      </a>
      <p>If you sent money, call now and contact your bank using its official number.</p>
    </div>
  );
}
