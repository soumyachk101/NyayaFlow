/**
 * [INPUT]: Receives a consented synthetic selection, generated recipes, an operation ID and a cancellation signal.
 * [OUTPUT]: Submits original bytes and returns a live case revision with validated source references.
 * [POS]: CaseWorkspace invokes this boundary only from the intake consent dialog.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { z } from "zod";
import { applyExtraction, ValidatedExtractionSchema } from "@/lib/domain";
import { isEligible, type Intake } from "./intake";

const responseSchema = z.strictObject({
  operationId: z.string(), mode: z.literal("live"), extraction: ValidatedExtractionSchema,
  modelId: z.string().optional(), modelVersion: z.string().optional(),
  warnings: z.array(z.string()), durationMs: z.number().nonnegative(),
});
const reasons = {
  NOT_CONFIGURED: "Live Gemini extraction is unavailable. This server needs a configured live model and key.",
  PROVIDER_TIMEOUT: "Gemini did not finish before the time limit.",
  INVALID_MODEL_OUTPUT: "Gemini could not return a complete, valid extraction.",
  RATE_LIMITED: "The analysis request limit has been reached. Wait a minute before trying again.",
  INVALID_INPUT: "The server could not accept this selection or the operation ended.",
  TOO_LARGE: "The request exceeds the server’s size limit. Select fewer sample files.",
  UNSUPPORTED_MEDIA: "The server could not read the selected sample media.",
  CONSENT_REQUIRED: "Review the selected synthetic files and give consent again.",
  PROVIDER_ERROR: "Gemini could not complete this request.",
};
const failureSchema = z.object({ operationId: z.string().nullable(), error: z.object({ code: z.enum(Object.keys(reasons) as (keyof typeof reasons)[]) }) });
export class AnalysisError extends Error {}

export async function analyzeSelection(intake: Intake, operationId: string, signal: AbortSignal) {
  const evidence = intake.record.evidence.filter(item => intake.selected.includes(item.id));
  if (!evidence.length || evidence.length !== intake.selected.length || !evidence.every(item => isEligible(intake, item))) {
    throw new AnalysisError("Select at least one synthetic file to analyze.");
  }
  const form = new FormData();
  form.set("caseId", intake.record.caseId);
  form.set("operationId", operationId);
  form.set("consent", "true");
  form.set("demoAttestation", "synthetic-only");
  form.set("metadata", JSON.stringify(evidence.map((item, fileIndex) => ({ evidenceId: item.id, fileIndex, sha256: item.sha256, ...(intake.generated.has(item.id) ? { recipe: intake.generated.get(item.id)!.recipe } : {}) }))));
  for (const item of evidence) {
    const file = intake.originals.get(item.id);
    if (!file) throw new AnalysisError("This original is unavailable. Load the sample again.");
    // The server needs only the original bytes and declared MIME, never a user-chosen filename.
    form.append("files[]", file.type === item.mime ? file : file.slice(0, file.size, item.mime), item.id + "." + item.mime.split("/")[1]);
  }
  const response = await fetch("/api/analyze", { method: "POST", body: form, signal, cache: "no-store", redirect: "error" });
  const value: unknown = await response.json().catch(() => null);
  signal.throwIfAborted();
  if (!response.ok) {
    const failure = failureSchema.safeParse(value);
    if (failure.success && (failure.data.operationId === null || failure.data.operationId === operationId)) {
      throw new AnalysisError(reasons[failure.data.error.code]);
    }
  }
  const parsed = responseSchema.safeParse(value);
  if (response.ok && parsed.success && parsed.data.operationId === operationId) {
    try {
      const reviewed = applyExtraction({ ...intake.record, evidence }, parsed.data.extraction, "live");
      return { ...reviewed, evidence: intake.record.evidence };
    } catch { /* An otherwise valid response can refer to a file outside the consented selection. */ }
  }
  throw new AnalysisError("The server returned an unreadable or mismatched analysis. Your originals are still here.");
}
