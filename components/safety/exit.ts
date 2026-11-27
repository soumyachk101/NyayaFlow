/**
 * [INPUT]: Uses same-window events, speech synthesis and replacement navigation.
 * [OUTPUT]: Exports EXIT_EVENT, stopSpeech, clearWorkspace and exitToCover.
 * [POS]: Case and verifier owners subscribe before starting temporary work.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export const EXIT_EVENT = "nyayaflow:exit";

export function stopSpeech() {
  window.speechSynthesis?.cancel();
}

export function clearWorkspace() {
  window.dispatchEvent(new Event(EXIT_EVENT));
  stopSpeech();
}

export function exitToCover() {
  document.documentElement.dataset.leaving = "true";
  try {
    clearWorkspace();
  } finally {
    window.location.replace("/cover");
  }
}
