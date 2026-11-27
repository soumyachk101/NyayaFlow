/**
 * [INPUT]: Bundled public evidence bytes, their inventory, authored replays and domain validation.
 * [OUTPUT]: scenarios for the picker and loadScenario(id) for an explicit local replay.
 * [POS]: Reconstructs original Files offline and returns a separately validated extraction for review.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { validateExtraction, type ValidatedExtraction } from "../domain";
import bundledBytes from "./evidence-bytes.json";
import { evidenceIndex } from "./evidence";
import { replayCases } from "./replays";

const packed: Readonly<Record<string, string>> = bundledBytes;
const replays = new Map(Object.entries(replayCases));

export const scenarios = Array.from(replays, ([id, replay]) => ({
  id, title: replay.title, kind: replay.extraction.kind,
}));

export async function loadScenario(id: string): Promise<{
  files: { id: string; file: File }[];
  extraction: ValidatedExtraction;
}> {
  const replay = replays.get(id);
  const originals = evidenceIndex.find(item => item.caseId === id);
  if (!replay || !originals) throw new Error("Unknown synthetic scenario.");

  const files = await Promise.all(originals.evidence.map(async entry => {
    const compressed = Uint8Array.from(atob(packed[entry.path]), char => char.charCodeAt(0));
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    const bytes = await new Response(stream).arrayBuffer();
    return { id: entry.id, file: new File([bytes], entry.filename, { type: entry.mime, lastModified: 0 }) };
  }));
  return { files, extraction: validateExtraction(replay.extraction, files.map(item => item.id)) };
}
