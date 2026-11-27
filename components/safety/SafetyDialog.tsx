/**
 * [INPUT]: Uses curated guidance, installed local voices and shared safety controls.
 * [OUTPUT]: Exports a native help dialog with persistent close and exit controls above keyboard-scrollable guidance and optional speech controls.
 * [POS]: Reads only the selected guidance. Receives no case or evidence data.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { EXIT_EVENT, stopSpeech } from "./exit";
import { guidance, guidanceLanguages, type GuidanceLanguage } from "./guidance";
import { EmergencyContacts, QuickExitButton } from "./SafetyControls";
import styles from "./safety.module.css";

export function SafetyDialog() {
  const [language, setLanguage] = useState<GuidanceLanguage>("en-IN");
  const [speechState, setSpeechState] = useState<"quiet" | "speaking" | "unavailable">("quiet");
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const copy = guidance[language];

  const silence = useCallback(() => {
    current.current = null;
    stopSpeech();
    setSpeechState("quiet");
  }, []);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) silence(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(EXIT_EVENT, silence);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(EXIT_EVENT, silence);
      current.current = null;
      stopSpeech();
    };
  }, [silence]);

  function readGuidance() {
    const synth = window.speechSynthesis;
    const voice = synth?.getVoices().find((item) =>
      item.localService && item.lang.replaceAll("_", "-").toLowerCase() === language.toLowerCase()
    );
    if (!voice || typeof SpeechSynthesisUtterance === "undefined") {
      setSpeechState("unavailable");
      return;
    }
    const utterance = new SpeechSynthesisUtterance([copy.physical, copy.money, copy.pressure].join(" "));
    utterance.voice = voice;
    utterance.lang = language;
    current.current = utterance;
    utterance.onend = () => { if (current.current === utterance) setSpeechState("quiet"); };
    utterance.onerror = () => { if (current.current === utterance) setSpeechState("unavailable"); };
    setSpeechState("speaking");
    synth.speak(utterance);
  }

  return (
    <dialog id="safety-guidance" className={styles.dialog} aria-labelledby="safety-title" onClose={silence}>
      <div className={styles.dialogBar}>
        <form method="dialog"><button className="button button-quiet" type="submit" autoFocus><Icon name="close" size={16} /> Close</button></form>
        <QuickExitButton />
      </div>
      <section className={styles.dialogBody} aria-label="Emergency contacts and safety guidance" tabIndex={0}>
        <h2 id="safety-title">Get urgent help</h2>
        <EmergencyContacts />
        <div className={styles.guidance}>
          <label htmlFor="guidance-language">Guidance language</label>
          <select id="guidance-language" className="field" value={language} onChange={(event) => {
            silence();
            setLanguage(event.target.value as GuidanceLanguage);
          }}>
            {guidanceLanguages.map((tag) => <option lang={tag} value={tag} key={tag}>{guidance[tag].name}</option>)}
          </select>
          <section lang={language} aria-labelledby="curated-title">
            <h3 id="curated-title">{copy.title}</h3>
            <p>{copy.physical}</p><p>{copy.money}</p><p>{copy.pressure}</p>
            <button type="button" className="button button-secondary" onClick={speechState === "speaking" ? silence : readGuidance}>
              <Icon name={speechState === "speaking" ? "stop" : "sound"} size={17} />
              {speechState === "speaking" ? copy.stop : copy.listen}
            </button>
            <p role="status" className={styles.voiceStatus}>{speechState === "unavailable" ? copy.unavailable : ""}</p>
          </section>
        </div>
        <a href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer" className={styles.portal}>
          Open official cybercrime reporting website <Icon name="external" size={16} />
        </a>
        <details className={styles.trace}>
          <summary>What does Quick exit do?</summary>
          <p>Quick exit closes this workspace, stops audio and opens a page about kitchen measures. Browser history, downloads, synced tabs, screenshots and network or device records can remain. A call can also appear in your phone’s call history.</p>
        </details>
      </section>
    </dialog>
  );
}
