/**
 * [INPUT]: Uses Next.js links, UrgentHelpLink, the shared papers icon and the footer style module.
 * [OUTPUT]: Renders the NyayaFlow wordmark and grouped public links with native urgent-help navigation.
 * [POS]: The home route and information layout mount this footer after their main landmark.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import Link from "next/link";
import { UrgentHelpLink } from "../safety/UrgentHelpLink";
import { Icon } from "../ui/Icon";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <Link className={styles.brand} href="/" prefetch={false} aria-label="NyayaFlow home">
          <Icon name="papers" size={27} /><span>Nyaya<span>Flow</span></span>
        </Link>

        <nav className={styles.navigation} aria-label="Footer">
          <div>
            <h2>Use NyayaFlow</h2>
            <ul>
              <li><Link href="/case?demo=NF-01" prefetch={false}>Synthetic demo</Link></li>
              <li><Link href="/case?kind=unknown" prefetch={false}>Start a case</Link></li>
              <li><Link href="/verify" prefetch={false}>Evidence verifier</Link></li>
            </ul>
          </div>

          <div>
            <h2>Help</h2>
            <ul>
              <li><UrgentHelpLink>Urgent help</UrgentHelpLink></li>
              <li><Link href="/faq" prefetch={false}>FAQ</Link></li>
              <li><Link href="/contact" prefetch={false}>Contact</Link></li>
            </ul>
          </div>

          <div className={styles.policies}>
            <h2>Policies</h2>
            <ul>
              <li><Link href="/privacy" prefetch={false}>Privacy Policy</Link></li>
              <li><Link href="/terms" prefetch={false}>Terms &amp; Conditions</Link></li>
            </ul>
          </div>
        </nav>
      </div>
    </footer>
  );
}
