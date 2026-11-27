/**
 * [INPUT]: Case schemas, provider extraction validation and case review operations.
 * [OUTPUT]: Public domain types, strict schemas and workspace mutations for evidence facts and local reporting details.
 * [POS]: Shared import boundary for the analyzer, workspace, legal engine and exports.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export {
  RefSchema, FactSchema, EvidenceSchema, TransactionSchema, EventSchema, SignalSchema, CaseRecordSchema,
  LegalCandidateSchema, LegalFactSchema, ValidatedExtractionSchema,
  type Ref, type Fact, type Evidence, type Transaction, type Event, type Signal, type CaseRecord, type ReportingDetails,
  type LegalCandidate, type LegalFact, type ValidatedExtraction, type TransactionField, type EventField, type HistoryEntry,
} from "./schemas";
export { providerJsonSchema, validateExtraction } from "./extraction";
export {
  createCase, applyExtraction, editCaseKind, editEventFact, editTransactionFact, resolveTransactionConflict,
  resolveReportedConflict, setLegalFacts, setReportingDetail, confirmReview, confirmedOutgoingPaise,
} from "./review";
