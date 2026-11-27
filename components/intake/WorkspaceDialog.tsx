/**
 * [INPUT]: Receives the dialog contents and dismissal callback. Uses shared urgent help and exitToCover.
 * [OUTPUT]: Exports WorkspaceDialog for consent, source inspection and draft previews.
 * [POS]: Provides one native modal surface across the case workspace.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { exitToCover } from "@/components/safety/exit";
import { UrgentHelpButton } from "@/components/safety/SafetyControls";

export function WorkspaceDialog({ title, onDismiss, children }: {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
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
    <dialog ref={dialog} className="cw-dialog" aria-labelledby={titleId}
      onClose={event => { if (!event.currentTarget.open) onDismiss(); }}>
      <div className="cw-dialog-top">
        <button className="cw-link" type="button" onClick={() => dialog.current?.close()} autoFocus>Close</button>
        <UrgentHelpButton />
        <button className="cw-link" type="button" onClick={exitToCover}>Quick exit</button>
      </div>
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}
