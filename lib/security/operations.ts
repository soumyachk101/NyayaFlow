/**
 * [INPUT]: Receives validated per-case and per-operation IDs and the caller signal.
 * [OUTPUT]: Rejects recent duplicate IDs and aborts superseded work for a case.
 * [POS]: Stores only ephemeral operation state within one server process.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { check, checkActive } from "./http";

export function createOperations() {
  const active = new Map<string, AbortController>();
  const recent = new Map<string, number>();
  return (caseId: string, operationId: string, signal: AbortSignal) => {
    const now = Date.now();
    for (const [id, end] of recent) if (end <= now) recent.delete(id);
    checkActive(signal);
    check(!recent.has(operationId));
    recent.set(operationId, now + 5 * 60_000);
    active.get(caseId)?.abort();
    const controller = new AbortController();
    active.set(caseId, controller);
    return {
      signal: AbortSignal.any([controller.signal, signal]),
      finish() {
        if (active.get(caseId) === controller) active.delete(caseId);
      },
    };
  };
}
