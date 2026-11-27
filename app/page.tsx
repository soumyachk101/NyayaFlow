/**
 * [INPUT]: Uses shared emergency contacts, guidance controls and decorative icons.
 * [OUTPUT]: Serves the crisis choices, synthetic demo and verifier links at /.
 * [POS]: Places direct calls before any workspace entry in document order.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { EmergencyContacts, UrgentHelpButton } from "../components/safety/SafetyControls";
import { Icon, type IconName } from "../components/ui/Icon";

const situations = [
  { kind: "digital_arrest", icon: "video", title: "Someone threatened me with arrest", detail: "A caller claimed to be police or another official." },
  { kind: "cyber_extortion", icon: "message", title: "Someone is blackmailing me online", detail: "They threatened to share private information or images." },
  { kind: "financial_fraud", icon: "wallet", title: "I may have lost money to fraud", detail: "I sent money or noticed a payment I don’t recognise." },
  { kind: "domestic_crisis", icon: "home", title: "I feel unsafe at home", detail: "I want to see my options quietly." },
  { kind: "unknown", icon: "unsure", title: "I’m not sure what happened", detail: "Start without choosing a type of incident." },
] satisfies { kind: string; icon: IconName; title: string; detail: string }[];

export default function HomePage() {
  return (
    <main className="entry container">
      <aside className="entry-help" id="urgent-help" aria-labelledby="help-title">
        <h2 id="help-title">Urgent help in India</h2>
        <EmergencyContacts />
        <UrgentHelpButton languages />
      </aside>
      <section aria-labelledby="situation-title" className="entry-intake">
        <h1 id="situation-title">What happened?</h1>
        <p>Choose the situation closest to yours. This demo uses synthetic evidence only.</p>
        <ul className="situations">
          {situations.map(({ kind, title, detail, icon }) => (
            <li key={kind}>
              <a href={`/case?kind=${kind}`}>
                <span className="situation-icon"><Icon name={icon} size={22} /></span>
                <span className="situation-copy"><strong>{title}</strong><span>{detail}</span></span>
                <Icon name="chevron" size={17} />
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Demo and verification" className="entry-tools">
        <a href="/case?demo=NF-01">
          <Icon name="papers" size={25} />
          <span><strong>Open the synthetic demo</strong><small>Explore sample case NF-01.</small></span>
          <Icon name="arrow" size={19} />
        </a>
        <a href="/verify">
          <Icon name="verify" size={25} />
          <span><strong>Verify an evidence package</strong><small>Check a package on this device.</small></span>
          <Icon name="arrow" size={19} />
        </a>
      </section>
    </main>
  );
}
