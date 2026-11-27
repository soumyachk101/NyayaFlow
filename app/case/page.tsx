/**
 * [INPUT]: Reads the incident kind and optional sample ID from App Router search parameters.
 * [OUTPUT]: Serves the case workspace at /case.
 * [POS]: A change of entry parameters starts a separate in-memory workspace.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";
import { kindValues } from "@/lib/domain/schemas";
import { CaseWorkspace } from "./CaseWorkspace";
import "./case.css";

export const metadata: Metadata = { title: "Case workspace · NyayaFlow" };

type Query = Promise<Record<string, string | string[] | undefined>>;

export default async function CasePage({ searchParams }: { searchParams: Query }) {
  const query = await searchParams;
  const kind = kindValues.find(value => value === query.kind) ?? "unknown";
  const demo = typeof query.demo === "string" && /^NF-(0[1-9]|1[0-4])$/.test(query.demo) ? query.demo : null;
  return <CaseWorkspace key={`${kind}/${demo ?? ""}`} kind={kind} demo={demo} />;
}
