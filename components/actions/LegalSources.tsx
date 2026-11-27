/**
 * [INPUT]: Reads local legal candidates, catalog source status and the workspace evidence opener.
 * [OUTPUT]: Exports LegalSources for separate offence and civil guidance lists, and OfficialSource for dated source links.
 * [POS]: Shares source attribution with CatalogHelp. Candidate lists retain their incident evidence.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { LegalCandidate } from "@/lib/domain";
import { caseRules, type CatalogEntry } from "@/lib/legal/catalog";
import { SourceLinks, type OpenSource } from "@/components/review/SourceViewer";

export function OfficialSource({ entry }: { entry: CatalogEntry }) {
  return <>
    <a href={entry.officialSourceUrl} target="_blank" rel="noopener noreferrer">Official source · {entry.sourceEdition}</a>
    <small className="cw-meta">{entry.locator} · {entry.reviewStatus === "legal_reviewed" ? "Legally reviewed" : "Source checked only"}
      {" · "}{entry.verifiedAt}</small>
  </>;
}

export function LegalSources({ title, items, empty, open }: {
  title: string; items: LegalCandidate[]; empty: string; open: OpenSource;
}) {
  return <section><details><summary>{title}</summary>
    {items.length ? items.map(item => {
      const entry = caseRules.find(rule => rule.id === item.ruleId);
      return <article className="cw-rule" key={item.ruleId}>
        <strong>{item.act} · {item.section}</strong><p>{entry?.title}</p>
        <p>{item.state === "possible" ? "Possible relevance" : "More facts needed"} · {item.reason}</p>
        {entry && <OfficialSource entry={entry} />}
        <SourceLinks refs={item.refs} open={open} />
      </article>;
    }) : <p>{empty}</p>}
  </details></section>;
}
