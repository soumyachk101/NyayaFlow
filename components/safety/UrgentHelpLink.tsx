/**
 * [INPUT]: Uses the landing route's focusable urgent-help fragment and the caller's link text.
 * [OUTPUT]: Exports a native link to /#urgent-help.
 * [POS]: The footer and information articles use browser fragment navigation to focus the urgent-help panel.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { ReactNode } from "react";

export function UrgentHelpLink({ children }: { children: ReactNode }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages -- Native fragment navigation lets the browser focus the landing panel.
    <a href="/#urgent-help">{children}</a>
  );
}
