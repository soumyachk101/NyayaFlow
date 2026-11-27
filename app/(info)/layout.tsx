/**
 * [INPUT]: Receives a child article and uses SiteFooter and info.css.
 * [OUTPUT]: Wraps each information article in one main landmark and follows it with the public footer.
 * [POS]: The information route group shares this layout beneath the root safety shell.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { ReactNode } from "react";
import { SiteFooter } from "../../components/site/SiteFooter";
import "./info.css";

export default function InfoLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <main className="info-content container">{children}</main>
      <SiteFooter />
    </>
  );
}
