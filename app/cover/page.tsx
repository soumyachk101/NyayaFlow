/**
 * [INPUT]: Uses fixed metric kitchen measures and Next.js document metadata.
 * [OUTPUT]: Serves a cooking reference and a neutral document title at /cover.
 * [POS]: The quick exit destination renders independently of workspace state.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "Kitchen measures" },
  description: "A quick reference for metric measuring spoons and cups.",
};

export default function CoverPage() {
  return (
    <main className="cover">
      <h1>Kitchen measures</h1>
      <p>A quick reference for recipes that use a 250 mL metric cup.</p>
      <h2 id="volumes">Spoons and cups</h2>
      <table aria-labelledby="volumes">
        <thead><tr><th scope="col">Measure</th><th scope="col">Volume</th></tr></thead>
        <tbody>
          <tr><td>1 teaspoon</td><td>5 mL</td></tr>
          <tr><td>1 tablespoon</td><td>15 mL</td></tr>
          <tr><td>¼ cup</td><td>62.5 mL</td></tr>
          <tr><td>½ cup</td><td>125 mL</td></tr>
          <tr><td>1 cup</td><td>250 mL</td></tr>
        </tbody>
      </table>
      <h2>Measuring dry ingredients</h2>
      <p>Spoon the ingredient into the measuring cup. For a level measure, sweep a straight edge across the rim.</p>
    </main>
  );
}
