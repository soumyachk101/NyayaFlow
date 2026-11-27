/**
 * [INPUT]: Receives route choices, synthetic generators, local fixtures, intake operations and review revisions.
 * [OUTPUT]: Exports CaseWorkspace, the browser owner of the pasted draft, originals, custody and case stages.
 * [POS]: Routes operation feedback to intake or the generator and binds consent to one revision. Only a confirmed current revision reaches ActionBoard.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ActionBoard } from "@/components/actions/ActionBoard";
import { IntakePanel, type IntakePhase } from "@/components/intake/IntakePanel";
import { WorkspaceDialog } from "@/components/intake/WorkspaceDialog";
import { CaseReview } from "@/components/review/CaseReview";
import { kindLabels, modeLabels } from "@/components/review/fields";
import { SourceViewer, type OpenSource } from "@/components/review/SourceViewer";
import { EXIT_EVENT } from "@/components/safety/exit";
import { hasCurrentReview } from "@/lib/actions";
import { applyExtraction, confirmReview, type CaseRecord, type Ref } from "@/lib/domain";
import { EvidenceError, recordReview } from "@/lib/evidence";
import { loadScenario, scenarios } from "@/lib/fixtures";
import { generateSynthetic, type SyntheticRecipe } from "@/lib/fixtures/generated";
import { AnalysisError, analyzeSelection } from "./analyze";
import { capture, clearResults, intactSample, isEligible, newIntake, type Intake } from "./intake";

const choices = scenarios.map(({ id, title }) => ({ id, label: `${id} · ${title}` }));
const stages = { intake: "Evidence intake", review: "Review your case", actions: "Actions and downloads" } as const;
type Stage = keyof typeof stages;
type Source = { id: string; ref?: Ref };
const heroTranscript = "Synthetic demo. Not a real transaction. Evidence E three. Someone on a video call said they were an officer and threatened me with arrest. They demanded a payment and told me not to contact anyone. I transferred twenty-four thousand rupees. Another transfer is still pending.";

export function CaseWorkspace({ kind, demo }: { kind: CaseRecord["kind"]; demo: string | null }) {
  const [intake, setIntake] = useState<Intake | null>(null);
  const [pasted, setPasted] = useState("");
  const [exited, setExited] = useState(false);
  const current = useRef<Intake | null>(null);
  const work = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<Stage>("intake");
  const [phase, setPhase] = useState<IntakePhase>("idle");
  const [generatorFeedback, setGeneratorFeedback] = useState(false);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(false);
  const [source, setSource] = useState<Source | null>(null);
  const [changingEvidence, setChangingEvidence] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStage = useRef<Stage>("intake");
  const previousCase = useRef<string | undefined>(undefined);
  const caseId = intake?.record.caseId;

  const publish = useCallback((data: Intake) => {
    current.current = data;
    setIntake(data);
  }, []);
  const stop = useCallback(() => {
    work.current?.abort();
    work.current = null;
  }, []);
  const begin = useCallback((next: IntakePhase, fromGenerator = false) => {
    stop();
    const op = new AbortController();
    work.current = op;
    setError(""); setSource(null); setPending([]); setRetry(false); setPhase(next);
    setGeneratorFeedback(fromGenerator);
    return op;
  }, [stop]);
  const finish = useCallback((op: AbortController) => {
    if (work.current !== op) return;
    work.current = null;
    setPending([]); setPhase("idle");
  }, []);

  const chooseScenario = useCallback(async (id: string) => {
    const option = scenarios.find(item => item.id === id);
    if (!option || !current.current) return;
    const op = begin("loading");
    try {
      const sample = await loadScenario(id);
      if (op.signal.aborted) return;
      setPending(sample.files.map(entry => entry.file.name)); setPhase("hashing");
      const data = await capture(newIntake(option.kind), sample.files, op.signal);
      if (op.signal.aborted) return;
      publish({ ...data, sample: { id, hashes: new Map(data.record.evidence.map(item => [item.id, item.sha256])), extraction: sample.extraction } });
      setStage("intake");
    } catch (cause) {
      if (!op.signal.aborted) setError(cause instanceof EvidenceError ? cause.message : "Could not load this sample. Load it again or continue with manual review.");
    } finally { finish(op); }
  }, [begin, finish, publish]);

  useEffect(() => {
    let active = true;
    const release = () => {
      active = false;
      stop();
      current.current?.originals.clear();
      current.current = null;
    };
    const exit = () => {
      release(); setExited(true); setIntake(null); setPasted(""); setSource(null); setChangingEvidence(false); setPending([]); setError(""); setRetry(false); setPhase("idle");
    };
    window.addEventListener(EXIT_EVENT, exit);
    queueMicrotask(() => {
      if (!active) return;
      publish(newIntake(kind));
      if (demo) void chooseScenario(demo);
    });
    return () => { window.removeEventListener(EXIT_EVENT, exit); release(); };
  }, [kind, demo, chooseScenario, publish, stop]);

  useEffect(() => {
    const replaced = previousCase.current && caseId && previousCase.current !== caseId;
    if (stage !== previousStage.current || (replaced && document.activeElement === document.body)) heading.current?.focus();
    previousStage.current = stage;
    previousCase.current = caseId;
  }, [stage, caseId]);

  if (!intake) return <main className="cw-workspace" aria-busy={!exited}><p role="status">{exited ? "Workspace cleared." : "Opening workspace…"}</p></main>;
  const { record, sample, originals } = intake;
  const selected = record.evidence.filter(item => intake.selected.includes(item.id));
  const eligible = (item: CaseRecord["evidence"][number]) => isEligible(intake, item);
  const liveAllowed = selected.length > 0 && selected.every(eligible);
  const replayAllowed = intactSample(intake);
  const consentByGenerator = generatorFeedback || intake.generated.size > 0;
  const sameIntake = () => current.current === intake && !work.current;
  const open: OpenSource = (id, ref) => {
    if (current.current === intake && originals.has(id)) setSource({ id, ref });
  };
  const sourceEvidence = source && record.evidence.find(item => item.id === source.id);
  const sourceFile = source && originals.get(source.id);

  async function addFiles(files: File[]) {
    if (!files.length || !intake || !sameIntake()) return false;
    const op = begin("hashing");
    setPending(files.map(file => file.name));
    try {
      const next = await capture(intake, files.map(file => ({ id: `E-${crypto.randomUUID()}`, file })), op.signal);
      if (op.signal.aborted) return false;
      publish(next);
      return true;
    } catch (cause) {
      if (!op.signal.aborted) setError(cause instanceof EvidenceError ? cause.message : "The original files could not be read. Choose them again or continue with manual review.");
      return false;
    } finally { finish(op); }
  }

  async function addGenerated(scenario: SyntheticRecipe["scenario"], payment: SyntheticRecipe["payment"]) {
    if (!intake || !sameIntake()) return;
    const op = begin("hashing", true);
    try {
      const recipe: SyntheticRecipe = { scenario, payment, seed: crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000 };
      const file = new File([generateSynthetic(recipe)], "synthetic-generated.txt", { type: "text/plain" });
      const id = `E-${crypto.randomUUID()}`;
      setPending([file.name]);
      const next = await capture(intake, [{ id, file }], op.signal);
      if (op.signal.aborted) return;
      const item = next.record.evidence.find(entry => entry.id === id)!;
      const generated = new Map(next.generated);
      generated.set(id, { recipe, sha256: item.sha256 });
      publish({ ...next, generated, selected: [...next.selected, id] });
    } catch (cause) {
      if (!op.signal.aborted) setError(cause instanceof EvidenceError ? cause.message : "Could not create synthetic evidence. Try again.");
    } finally { finish(op); }
  }

  function cancel() {
    const analyzing = phase === "analyzing";
    stop(); setPending([]); setPhase("idle"); setRetry(analyzing);
    setError(analyzing ? "Analysis cancelled. You can continue manually or review consent to try again." : "Operation cancelled. Your previous intake is available.");
  }
  function remove(id: string) {
    if (!intake || !sameIntake()) return;
    const files = new Map(originals);
    files.delete(id);
    const generated = new Map(intake.generated);
    generated.delete(id);
    publish({ ...intake, generated, originals: files, selected: intake.selected.filter(value => value !== id), record: clearResults(record, record.evidence.filter(item => item.id !== id)) });
    setSource(null); setError(""); setRetry(false); setGeneratorFeedback(false);
  }
  function select(id: string) {
    if (!intake || !sameIntake() || !record.evidence.some(item => item.id === id && eligible(item))) return;
    const ids = intake.selected.includes(id) ? intake.selected.filter(value => value !== id) : [...intake.selected, id];
    publish({ ...intake, selected: ids, record: clearResults(record) });
    setError(""); setRetry(false); setGeneratorFeedback(false);
  }
  function enterReview(next: CaseRecord) {
    if (!intake) return;
    publish({ ...intake, record: next });
    setSource(null); setError(""); setRetry(false); setGeneratorFeedback(false); setStage("review");
  }
  function replay() {
    if (sample && replayAllowed && sameIntake()) enterReview(applyExtraction(record, sample.extraction, "replay"));
  }
  async function analyze(consentedRevision: number) {
    if (!intake || !sameIntake() || !liveAllowed || consentedRevision !== record.revision) return;
    const op = begin("analyzing", consentByGenerator);
    const timeout = window.setTimeout(() => {
      if (work.current !== op) return;
      stop(); setPhase("idle"); setRetry(true); setError("Live analysis timed out. Your originals are available for another attempt or manual review.");
    }, 45_000);
    try {
      const next = await analyzeSelection(intake, crypto.randomUUID(), op.signal);
      if (!op.signal.aborted && current.current === intake) enterReview(next);
    } catch (cause) {
      if (!op.signal.aborted) {
        setRetry(true);
        setError(cause instanceof AnalysisError ? cause.message : "The analysis server could not be reached. Check your connection or continue with manual review.");
      }
    } finally { window.clearTimeout(timeout); finish(op); }
  }
  function complete() {
    if (!intake || !sameIntake()) return;
    try {
      const next = confirmReview(record);
      if (!hasCurrentReview(next)) {
        publish({ ...intake, record: next });
        setError(next.conflicts.length ? `Resolve these conflicts before completing review. ${next.conflicts.join(" · ")}` : "Resolve the disputed fields before completing review.");
        return;
      }
      publish({ ...intake, record: next, custody: [...intake.custody, recordReview(next.evidence.map(item => item.id))] });
      setSource(null); setError(""); setStage("actions");
    } catch { setError("This revision could not be confirmed. Check the reported facts and resolve any conflicts."); }
  }

  return <main className="cw-workspace">
    <ol className="cw-stages" role="list" aria-label="Case stages">{(Object.keys(stages) as Stage[]).map((step, i) =>
      <li key={step} aria-current={step === stage ? "step" : undefined}><span aria-hidden="true">{i + 1}</span>{stages[step]}</li>)}</ol>
    <header className="cw-heading"><div>
      <h1 tabIndex={-1} ref={heading}>{stages[stage]}</h1>
      <p>{kindLabels[record.kind]}{stage !== "intake" && <> · {modeLabels[record.extractionMode]} · Revision {record.revision}</>}</p>
    </div>{stage === "review" && <button type="button" onClick={() => setChangingEvidence(true)}>Change evidence</button>}</header>
    {stage === "intake" && <IntakePanel key={record.caseId} record={record} phase={phase} error={error} retry={retry} pendingFiles={pending}
      generatorFeedback={generatorFeedback} consentByGenerator={consentByGenerator}
      scenario={sample?.id ?? null} choices={choices} selected={selected} select={select} isSupplied={eligible} liveAllowed={liveAllowed} replayAllowed={replayAllowed}
      open={open} addFiles={addFiles} pasted={pasted} setPasted={setPasted} addText={value => addFiles([new File([value], "pasted-text.txt", { type: "text/plain" })])}
      chooseScenario={chooseScenario} addGenerated={addGenerated} remove={remove} cancel={cancel} manual={() => { if (sameIntake()) enterReview(record); }} replay={replay} analyze={analyze} />}
    {stage === "review" && <>
      {error && <p className="cw-warning" role="alert">{error}</p>}
      <CaseReview record={record} onChange={next => {
        if (sameIntake() && next.caseId === record.caseId && next.revision >= record.revision) enterReview({ ...next, reviewComplete: false });
      }} onComplete={complete} open={open} />
    </>}
    {stage === "actions" && hasCurrentReview(record) && <ActionBoard key={`${record.caseId}/${record.revision}`}
      record={record} originals={originals} events={intake.custody} open={open} edit={() => {
        if (sameIntake()) enterReview({ ...record, reviewComplete: false, revision: record.revision + 1 });
      }} />}
    {sourceEvidence && sourceFile && <SourceViewer key={sourceEvidence.id} evidence={sourceEvidence} file={sourceFile} source={source?.ref}
      transcript={sample?.id === "NF-01" && sourceEvidence.id === "E3" ? heroTranscript : undefined} dismiss={() => setSource(null)} />}
    {changingEvidence && <WorkspaceDialog title="Return to evidence intake?" onDismiss={() => setChangingEvidence(false)}>
      <p>This clears the current review. Your original files and capture history stay in this tab.</p>
      <div className="cw-row"><button type="button" onClick={() => setChangingEvidence(false)}>Keep reviewing</button>
        <button type="button" onClick={() => {
          if (!sameIntake()) return;
          publish({ ...intake, record: clearResults(record) }); setChangingEvidence(false); setError(""); setStage("intake");
        }}>Return to intake</button></div>
    </WorkspaceDialog>}
  </main>;
}
