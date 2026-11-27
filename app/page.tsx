/**
 * [INPUT]: Uses EmergencyContacts, the shared safety guidance and icons, LandingStage, SiteFooter and landing.css.
 * [OUTPUT]: Serves home metadata, urgent help, case entry, workflow, verifier navigation and the public footer.
 * [POS]: The home route anchors urgent-help navigation at a panel with direct calls before the native language disclosure. SiteFooter follows its main landmark.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";
import { guidance } from "../components/safety/guidance";
import { EmergencyContacts } from "../components/safety/SafetyControls";
import { SiteFooter } from "../components/site/SiteFooter";
import { Icon, type IconName } from "../components/ui/Icon";
import { LandingStage } from "./LandingStage";
import "./landing.css";

export const metadata: Metadata = {
  title: "Evidence review and reporting drafts · NyayaFlow",
  description: "Organise screenshots, recordings and notes into a case. Review your evidence, prepare reporting drafts or try a synthetic demo.",
};

const situations = [
  { kind: "digital_arrest", icon: "video", title: "Someone threatened me with arrest", detail: "A caller claimed to be police or another official." },
  { kind: "cyber_extortion", icon: "message", title: "Someone is blackmailing me online", detail: "They threatened to share private information or images." },
  { kind: "financial_fraud", icon: "wallet", title: "I may have lost money to fraud", detail: "I sent money or noticed a payment I don’t recognise." },
  { kind: "domestic_crisis", icon: "home", title: "I feel unsafe at home", detail: "I want to see my options quietly." },
  { kind: "unknown", icon: "unsure", title: "I’m not sure what happened", detail: "Start without choosing a type of incident." },
] satisfies { kind: string; icon: IconName; title: string; detail: string }[];

export default function HomePage() {
  return (
    <>
      <main className="landing container">
        <aside className="landing-help" id="urgent-help" aria-labelledby="help-title" tabIndex={-1}>
          <h2 id="help-title">Urgent help in India</h2>
          <div className="landing-contacts"><EmergencyContacts /></div>
          <details className="landing-guidance">
            <summary>
              Safety guidance <span lang="hi-IN">{guidance["hi-IN"].name}</span> ·{" "}
              <span lang="bn-IN">{guidance["bn-IN"].name}</span>
            </summary>
            {(["hi-IN", "bn-IN"] as const).map((language) => {
              const copy = guidance[language];
              return (
                <section key={language} lang={language}>
                  <h3>{copy.title}</h3>
                  <p>{copy.physical}</p>
                  <p>{copy.money}</p>
                  <p>{copy.pressure}</p>
                </section>
              );
            })}
          </details>
        </aside>

        <section className="landing-hero">
          <div className="landing-intro">
            <h1>Organise evidence for a report</h1>
            <p>Bring screenshots, recordings and notes together. Check what they show, then prepare drafts for your bank or the police.</p>
            <div className="landing-actions">
              <a className="button landing-primary" href="/case?demo=NF-01">
                Open the synthetic demo <Icon name="arrow" size={18} />
              </a>
              <a className="button button-secondary" href="/case?kind=unknown">Start a manual case</a>
            </div>
          </div>

          <LandingStage />
        </section>

        <section className="landing-workflow">
          <h2>From evidence to drafts</h2>
          <ol className="landing-steps" role="list">
            <li>
              <h3>Add evidence</h3>
              <p>Attach screenshots or recordings, or paste text. The demo offers a labelled replay with prepared results.</p>
            </li>
            <li>
              <h3>Review the details</h3>
              <p>Check details against their sources. Correct errors and mark what you don’t know.</p>
            </li>
            <li>
              <h3>Download drafts</h3>
              <p>Confirm your review, then download drafts and an evidence package. You decide what to share.</p>
            </li>
          </ol>
          <p className="landing-boundary">Manual review, replay and simulated handoffs run on this device. If live analysis is enabled, Gemini receives only the synthetic evidence you select, after you consent.</p>
        </section>

        <div className="landing-options">
          <section>
            <h2>What happened?</h2>
            <ul className="landing-situations" role="list">
              {situations.map(({ kind, title, detail, icon }) => (
                <li key={kind}>
                  <a href={`/case?kind=${kind}`}>
                    <Icon name={icon} size={21} />
                    <span><strong>{title}</strong><small>{detail}</small></span>
                    <Icon name="chevron" size={17} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <aside className="landing-verifier" aria-labelledby="verifier-title">
            <Icon name="verify" size={26} />
            <h2 id="verifier-title">Evidence verifier</h2>
            <p>Check whether your files match an evidence manifest. Verification runs on this device.</p>
            <a className="button button-secondary" href="/verify">
              Verify an evidence package <Icon name="arrow" size={18} />
            </a>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
