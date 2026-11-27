/**
 * [INPUT]: Receives a bounded synthetic recipe with no user-authored text.
 * [OUTPUT]: Exports SyntheticRecipe, parseSyntheticRecipe and generateSynthetic.
 * [POS]: Shared browser and server source for reproducible fictional evidence bytes.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export type SyntheticRecipe = {
  scenario: "officer" | "delivery" | "loan";
  payment: "paid" | "pending";
  seed: number;
};

export function parseSyntheticRecipe(value: unknown): SyntheticRecipe | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== 3 || !["scenario", "payment", "seed"].every(key => Object.hasOwn(value, key))) return null;
  const recipe = value as Record<string, unknown>;
  if ((recipe.scenario !== "officer" && recipe.scenario !== "delivery" && recipe.scenario !== "loan") ||
      (recipe.payment !== "paid" && recipe.payment !== "pending") ||
      typeof recipe.seed !== "number" || !Number.isInteger(recipe.seed) || recipe.seed < 0 || recipe.seed > 999999) return null;
  return { scenario: recipe.scenario, payment: recipe.payment, seed: recipe.seed };
}

export function generateSynthetic(recipe: SyntheticRecipe): string {
  const day = String(recipe.seed % 28 + 1).padStart(2, "0");
  const amount = 1000 + (recipe.seed % 90) * 100;
  const incident = {
    officer: "A caller claimed to be an officer and threatened arrest unless a payment was made.",
    delivery: "A caller claimed a parcel was blocked and demanded a payment to release it.",
    loan: "A caller promised a loan and demanded an advance payment before releasing it.",
  }[recipe.scenario];
  const payment = recipe.payment === "paid"
    ? `A fictional payment of INR ${amount} was made.`
    : `A fictional payment of INR ${amount} was requested but remains unpaid.`;
  return [
    "SYNTHETIC DEMONSTRATION ONLY. This account and all events are fictional.",
    `Demonstration variation: ${recipe.seed}.`,
    `Fictional incident date: 2025-01-${day}.`,
    incident,
    payment,
  ].join("\n");
}
