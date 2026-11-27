/**
 * [INPUT]: Uses a fixed set of line drawings and the surrounding text color.
 * [OUTPUT]: Exports Icon and IconName for labeled actions and evidence types.
 * [POS]: Shared visual vocabulary for the entry page and safety controls.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { ReactNode } from "react";

const paths = {
  papers: <><path d="M8 2h11v15H8z" /><path d="M5 6H3v15h12v-2M11 7h5m-5 4h5" /></>,
  phone: <path d="M7.3 3H4.5A1.6 1.6 0 0 0 3 4.8c.6 8.4 7.8 15.6 16.2 16.2a1.6 1.6 0 0 0 1.8-1.5v-2.8l-5.1-2-1.8 2a15.8 15.8 0 0 1-6.8-6.8l2-1.8L7.3 3Z" />,
  exit: <><path d="M10 4H5v16h5m4-13 5 5-5 5m-6-5h11" /></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  chevron: <path d="m9 5 7 7-7 7" />,
  external: <path d="M8 5h11v11m0-11L5 19" />,
  video: <><rect x="2.5" y="5.5" width="13" height="13" rx="2.5" /><path d="m15.5 10 5.5-3v10l-5.5-3" /></>,
  wallet: <><path d="M19 7V4.5a1 1 0 0 0-1.3-1L4.5 7.1M4 7h15a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 20H5a2 2 0 0 1-2-2V9a2 2 0 0 1 1-2Z" /><path d="M21 11h-5a2.5 2.5 0 0 0 0 5h5" /></>,
  message: <><path d="M20.5 12.5a5 5 0 0 1-5 5H10L4 21v-4.2a4.5 4.5 0 0 1-2-3.8V7a4 4 0 0 1 4-4h10.5a4 4 0 0 1 4 4Z" /><path d="M7 8h9m-9 4h6" /></>,
  home: <><path d="m2.5 10.8 9.5-8 9.5 8M5 9v11h14V9" /><path d="M10 20v-6h4v6" /></>,
  unsure: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 4.4 1.7c-1 .9-1.9 1.2-1.9 3m0 3h.01" /></>,
  verify: <><path d="M14 2.5H5v19h14v-14l-5-5ZM14 3v5h5" /><path d="m8.5 14 2.3 2.3 4.7-5" /></>,
  language: <><path d="M2.5 5.5h12M8 3v2.5m3.5 0c-.6 5.3-3.5 8.7-8.5 10.7m2.2-7.7c1.2 2.5 3.2 4.5 6.3 5.7M13 21l4.3-11 4.2 11m-6.9-3.7h5.3" /></>,
  sound: <><path d="m11 5-5 4H3v6h3l5 4V5Z" /><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /></>,
  stop: <rect x="5" y="5" width="14" height="14" rx="2" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
