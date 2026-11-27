/**
 * [INPUT]: Reads the versioned statute records, official snapshot register and domain date parser.
 * [OUTPUT]: Resolves exact citations and searches dated, eligible source records by selected topic.
 * [POS]: Owns the citation allowlist for source browsing and case matching.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import catalog from "../../data/legal/catalog.json";
import register from "../../data/legal/source-register.json";
import { dateSchema } from "../domain/schemas";

export const CATALOG_VERSION = catalog.catalogVersion;
export type CatalogEntry = Omit<(typeof catalog.entries)[number], "effectiveTo"> & { effectiveTo: string | null };
export type LegalAudience = "synthetic_demo" | "public_pilot";

const pinnedSources = new Map(register.sources.map(source => [source.id, source]));
const entries = catalog.entries.filter(entry => {
  const source = pinnedSources.get(entry.sourceId);
  return register.catalogVersion === CATALOG_VERSION && source &&
    ["source_checked", "legal_reviewed"].includes(source.reviewStatus) &&
    source.officialSourceUrl === entry.officialSourceUrl && source.sourceEdition === entry.sourceEdition &&
    source.sourceSha256 === entry.sourceSha256 && /^[a-f0-9]{64}$/.test(source.sourceSha256) &&
    ["source_checked", "legal_reviewed"].includes(entry.reviewStatus);
});
const byId = new Map(entries.map(entry => [entry.id, entry]));

export function indianDate(value: string | null) {
  const result = dateSchema.safeParse(value);
  if (!result.success) return null;
  if (result.data.length === 10) return result.data;
  const time = Date.parse(result.data);
  if (!Number.isFinite(time)) return null;
  return new Date(time + 330 * 60_000).toISOString().slice(0, 10);
}

export function activeOn(entry: CatalogEntry, day: string, allowSourceChecked: boolean) {
  const until: string | null = entry.effectiveTo;
  return (entry.reviewStatus === "legal_reviewed" || (allowSourceChecked && entry.reviewStatus === "source_checked")) &&
    entry.effectiveFrom <= day && (!until || day <= until) && day <= entry.verifiedAt;
}

function citationId(input: string) {
  const match = /^(BNS|IT|PWDVA|BNSS|BSA)(?:-|\s+(?:(?:s\.|section)\s*)?)([0-9]+[A-Z]?|SCHEDULE)((?:-[0-9A-Z]+)*|(?:\([0-9A-Z]+\))*)$/i.exec(input);
  if (!match) return undefined;
  const [, act, section, subsection] = match;
  return (act + "-" + section + subsection.replaceAll("(", "-").replaceAll(")", "")).toUpperCase();
}

/** Resolves only a specific active record. Parent sections cannot stand in for a subsection. */
export function resolveCatalogEntry(id: string, version: string, asOfDate: string, audience: LegalAudience = "synthetic_demo") {
  const day = indianDate(asOfDate);
  const entry = byId.get(citationId(id) ?? "");
  if (version !== CATALOG_VERSION || !day || !entry || !activeOn(entry, day, audience === "synthetic_demo")) return undefined;
  return structuredClone(entry);
}

const sectionFamilies = new Set(entries.map(entry => entry.id.split("-").slice(0, 2).join("-")));

/** Source browsing has no case input. A whole-section query lists its available subsections. */
export function lookupCatalog(query: string, asOfDate: string, audience: LegalAudience = "synthetic_demo", version = CATALOG_VERSION): CatalogEntry[] {
  if (typeof query !== "string" || query.length > 128 || version !== CATALOG_VERSION) return [];
  const day = indianDate(asOfDate);
  if (!day) return [];
  const topic = query.trim().toLowerCase();
  if (!topic) return [];
  const id = citationId(topic);
  const sourceChecked = audience === "synthetic_demo";
  return entries.filter(entry => {
    if (!activeOn(entry, day, sourceChecked)) return false;
    if (!id) return entry.topics.includes(topic);
    return entry.id === id || (sectionFamilies.has(id) && entry.id.startsWith(id + "-"));
  }).map(entry => structuredClone(entry));
}

export const caseRules: readonly CatalogEntry[] = entries.filter(entry => entry.requiredSignals.length > 0);
