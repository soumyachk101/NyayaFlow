/**
 * [INPUT]: Receives dialog contents, a dismissal callback and an optional footer with a body label. Uses shared urgent help and exitToCover.
 * [OUTPUT]: Exports WorkspaceDialog with native dismissal and an opt-in keyboard-scrollable body above the footer.
 * [POS]: Provides the common modal for consent, source inspection and draft previews.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { exitToCover } from "@/components/safety/exit";
import { UrgentHelpButton } from "@/components/safety/SafetyControls";

export function WorkspaceDialog({ title, onDismiss, children, footer, bodyLabel = title }: {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
  footer?: ReactNode;
  bodyLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);

  return (
    <dialog ref={dialog} className={footer ? "cw-dialog cw-dialog--with-footer" : "cw-dialog"} aria-labelledby={titleId}
      onClose={event => { if (!event.currentTarget.open) onDismiss(); }}>
      <div className="cw-dialog-top">
        <button className="cw-link" type="button" onClick={() => dialog.current?.close()} autoFocus>Close</button>
        <UrgentHelpButton />
        <button className="cw-link" type="button" onClick={exitToCover}>Quick exit</button>
      </div>
      <h2 id={titleId}>{title}</h2>
      {footer ? <>
        <div className="cw-dialog-body" role="region" aria-label={bodyLabel} tabIndex={0}>{children}</div>
        <footer className="cw-dialog-footer">{footer}</footer>
      </> : children}
    </dialog>
  );
}
