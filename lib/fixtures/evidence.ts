/**
 * [INPUT]: The two public manifests assign stable IDs to the shipped originals.
 * [OUTPUT]: evidenceIndex lists each case and its evidence paths relative to public/.
 * [POS]: The loader and the server allowlist share this evidence-only inventory.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import hero from "../../public/demo/fixture.json";
import variants from "../../public/scenarios/index.json";

function entries(directory: string, manifest: { caseId: string; evidence: typeof variants.cases[number]["evidence"] }) {
  return {
    caseId: manifest.caseId,
    evidence: manifest.evidence.map(({ id, filename, sourceKind, mime }) => ({
      id, filename, sourceKind, mime, path: `${directory}/${filename}`,
    })),
  };
}

export const evidenceIndex = [
  entries("demo", hero),
  ...variants.cases.map(manifest => entries("scenarios", manifest)),
];
