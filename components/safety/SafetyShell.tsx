/**
 * [INPUT]: Uses the route, browser history lifecycle, ResizeObserver, exit signal and help dialog.
 * [OUTPUT]: Exports the shared shell with persistent safety controls and supplies the masthead height for document scroll padding.
 * [POS]: The root layout mounts the shell. The cover bypasses all workspace chrome.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "../ui/Icon";
import { clearWorkspace, exitToCover } from "./exit";
import { QuickExitButton, UrgentHelpButton } from "./SafetyControls";
import { SafetyDialog } from "./SafetyDialog";
import styles from "./safety.module.css";

export function SafetyShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const cover = pathname === "/cover" || pathname === "/cover/";
  const mastheadRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (cover) return;
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (navigation?.type === "back_forward") {
      exitToCover();
      return;
    }

    const onHide = () => {
      // A frozen history entry must already be blank before the browser restores it.
      document.documentElement.dataset.leaving = "true";
      clearWorkspace();
    };
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) exitToCover(); };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, [cover]);

  useEffect(() => {
    const masthead = mastheadRef.current;
    if (!masthead || typeof ResizeObserver === "undefined") return;

    const root = document.documentElement;
    const measure = () => {
      const height = Math.ceil(masthead.getBoundingClientRect().height);
      root.style.setProperty("--masthead-height", `${height}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(masthead, { box: "border-box" });
    measure();

    return () => {
      observer.disconnect();
      root.style.removeProperty("--masthead-height");
    };
  }, [cover]);

  if (cover) return children;
  return (
    <>
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      <header ref={mastheadRef} className={styles.masthead}>
        <div className={styles.headerInner}>
          <Link className={styles.wordmark} href="/" prefetch={false} aria-label="NyayaFlow home">
            <Icon name="papers" size={27} /><span>Nyaya<span>Flow</span></span>
          </Link>
          <nav className={styles.actions} aria-label="Safety controls">
            <UrgentHelpButton /><QuickExitButton />
          </nav>
        </div>
        <p id="exit-disclosure" className={styles.disclosure}>Quick exit opens kitchen measures. Browser and device traces can remain.</p>
      </header>
      <div id="workspace-content" tabIndex={-1}>{children}</div>
      <SafetyDialog key={pathname} />
    </>
  );
}
