/**
 * [INPUT]: Untrusted provider JSON, the selected evidence IDs and the shared field schemas.
 * [OUTPUT]: The provider JSON schema and validateExtraction, including optional sourced bank names shown on receipts.
 * [POS]: Extraction trust boundary for the server adapter and replay adapter.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { z } from "zod";
import {
  EventSchema, RefSchema, SignalSchema, TransactionSchema, ValidatedExtractionSchema, boundedText, directions, eventValues,
  idSchema, kindValues, limits, notesSchema, paymentStatuses, signalValues, transactionValues, uniqueRefs,
  type ValidatedExtraction,
} from "./schemas";
import { normalizeTransactions } from "./transactions";

type JsonSchema = Record<string, unknown>;
function object(properties: Record<string, JsonSchema>, required = Object.keys(properties)): JsonSchema {
  return { type: "object", properties, required, additionalProperties: false };
}
// Gemini compiles each constraint. Apply cardinality and integer limits in the strict parser below.
function array(items: JsonSchema): JsonSchema {
  return { type: "array", items };
}
const string = { type: "string" };
const enumeration = (values: readonly string[]) => ({ type: "string", enum: values });
const nullable = (schema: JsonSchema) => ({ anyOf: [schema, { type: "null" }] });
const ref = object({ evidenceId: string, locator: string, excerpt: nullable(string) });
function fact(value: JsonSchema): JsonSchema {
  return object({ value: nullable(value), refs: array(ref), note: string }, ["value", "refs"]);
}

export const providerJsonSchema = object({
  kind: enumeration(kindValues),
  events: array(object({ occurredAt: fact(string), description: fact(string) })),
  transactions: array(object({
    amountPaise: fact({ type: "integer" }), currency: enumeration(["INR"]),
    reference: fact(string), recipientVpa: fact(string), recipientAccountMasked: fact(string), occurredAt: fact(string),
    status: fact(enumeration(paymentStatuses)), direction: fact(enumeration(directions)),
    displayedBank: fact(string),
  }, ["amountPaise", "currency", "reference", "recipientVpa", "recipientAccountMasked", "occurredAt", "status", "direction"])),
  signals: array(object({ code: enumeration(signalValues), refs: array(ref), description: string })),
  missing: array(string), conflicts: array(string),
});

function providerSchema(ids: ReadonlySet<string>) {
  const providerRef = RefSchema.extend({
    locator: z.string().transform(value => value.replace(/^text:line (?=\d)/, "text:lines ")).pipe(RefSchema.shape.locator),
    excerpt: z.string().max(limits.excerpt).transform(value => value.replace(/[\r\n\t]+/g, " ").trim() || null)
      .nullable().pipe(RefSchema.shape.excerpt),
  });
  const selectedRefs = z.array(providerRef).max(limits.refs).transform(uniqueRefs)
    .refine(refs => refs.every(ref => ids.has(ref.evidenceId)), "Unknown evidence");
  const note = z.preprocess(value => value === "" ? undefined : value, boundedText(limits.text).optional());
  function providerFact<S extends z.ZodTypeAny>(value: S) {
    return z.object({ value: value.nullable(), refs: selectedRefs, note: note.optional() }).strict()
      .transform((fact, ctx) => {
        if (!("value" in fact) || (fact.value === null) !== (fact.refs.length === 0)) {
          ctx.addIssue({ code: "custom", message: "Invalid fact provenance" });
          return z.NEVER;
        }
        return { ...fact, status: fact.value === null ? "unknown" as const : "extracted" as const };
      });
  }

  return z.object({
    kind: z.enum(kindValues),
    events: z.array(z.object({
      occurredAt: providerFact(eventValues.occurredAt), description: providerFact(eventValues.description),
    }).strict()).max(limits.events),
    transactions: z.array(z.object({
      currency: z.literal("INR"), reference: providerFact(transactionValues.reference),
      amountPaise: providerFact(transactionValues.amountPaise), occurredAt: providerFact(transactionValues.occurredAt),
      recipientVpa: providerFact(transactionValues.recipientVpa), recipientAccountMasked: providerFact(transactionValues.recipientAccountMasked),
      displayedBank: providerFact(transactionValues.displayedBank).optional(),
      status: providerFact(transactionValues.status), direction: providerFact(transactionValues.direction),
    }).strict()).max(limits.transactions),
    signals: z.array(SignalSchema.extend({ refs: selectedRefs.refine(refs => refs.length > 0, "Missing signal evidence") })).max(limits.signals),
    missing: notesSchema, conflicts: notesSchema,
  }).strict();
}

export function validateExtraction(raw: unknown, evidenceIds: readonly string[]): ValidatedExtraction {
  try {
    const selected = new Set(evidenceIds);
    if (selected.size !== evidenceIds.length || evidenceIds.some(id => !idSchema.safeParse(id).success)) throw new Error();
    const data = providerSchema(selected).parse(raw);
    const events = data.events.map((event, i) => EventSchema.parse({ ...event, id: `event-${i + 1}` }));
    const rows = data.transactions.map((tx, i) => TransactionSchema.parse({ ...tx, id: `tx-${i + 1}` }));
    const { transactions, conflicts } = normalizeTransactions(rows);
    return ValidatedExtractionSchema.parse({ ...data, events, transactions, conflicts: [...new Set([...data.conflicts, ...conflicts])] });
  } catch {
    // Zod issues can contain input strings. Provider text must never reach an API error or log.
    throw new Error("Invalid extraction.");
  }
}
