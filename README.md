# NyayaFlow

NyayaFlow helps people in India review evidence of cyber-extortion, digital arrest scams and domestic crises. The home page offers emergency telephone links before intake. The synthetic demo builds a source-linked case record, suggests official channels and prepares drafts the user controls.

## Run locally without a key

From the repository root, use Node 22. The project pins 22.22.3 in `.nvmrc`.

```sh
nvm install
nvm use
npm ci
ANALYSIS_MODE=replay npm run dev -- --hostname 127.0.0.1
```

Open [NyayaFlow on port 3000](http://127.0.0.1:3000). Replay works without an environment file. The command selects replay even if an existing local file configures live analysis.

## Try the digital arrest case

For a presentation, follow the [judge walkthrough](docs/14-DEMO-PITCH.md) from the original receipt to the one-byte verification demo.

1. Open [the NF-01 workspace](http://127.0.0.1:3000/case?demo=NF-01). It loads two payment screenshots, a recorded account and a chat. Keep all four selected and choose **Use labelled replay**.
2. Open the payment source links. The screenshots show ₹24,000 sent successfully and a separate ₹6,000 pending. The chat repeats the first payment reference. Review the facts, leave the caller’s identity unverified and choose **Complete review**.
3. Select the originals to include, prepare the packet and download the evidence ZIP. A simulated handoff creates a local `SIM-` receipt for the case, reviewed revision and action, with status `simulated` and the first device timestamp. Repeating it returns the same receipt. It sends no report, payment or message.
4. Open [the independent verifier](http://127.0.0.1:3000/verify) to compare the ZIP against its manifest. For the built-in chat example, choose **Compare original** and then **Change one byte and compare**. Changing the final reference digit from `1` to `9` in a copy produces a mismatch against the same SHA-256 manifest. The original still matches. A match establishes byte equality with that manifest.

Intake, hashing, previews, replay, manual review, legal matching, exports and verification run in the browser. Refresh or quick exit clears the case workspace. In live mode, explicit consent sends the complete selected synthetic files or text and their evidence IDs through the app server to Google Gemini. Google can process or retain the request. Catalog help asks separately for consent to send the selected topic and date and uses public catalog records in the exchange.

## Production and test commands

For a local production build, stop the development server first.

```sh
npm run build
ANALYSIS_MODE=replay npm start -- --hostname 127.0.0.1
```

Run lint, TypeScript, Vitest and the Chromium browser suite from the repository root.

```sh
npm run lint
npm run typecheck
RUN_LIVE_EVAL=0 npm test
npx playwright install chromium
npm run test:e2e
```

Playwright starts its own server on port 3100. For server-only live setup and the opt-in NF-01 smoke command, see the [deployment guide](docs/15-DEPLOYMENT.md). The [evaluation guide](tests/eval/AGENTS.md) covers the broader scenario evaluation.

## Document index

| File | Purpose |
|---|---|
| CLAUDE.md | Persistent coding-agent constraints |
| START_HERE.md | Copy/paste kickoff and session prompts |
| docs/01-PRD.md | Scope, user journeys, acceptance |
| docs/02-TRD.md | Stack, runtime, reliability and configuration |
| docs/03-ARCHITECTURE.md | System boundaries, flows, state and ADRs |
| docs/04-DATA-CONTRACTS.md | Typed schema and evidence provenance |
| docs/05-API.md | HTTP and local adapter contracts |
| docs/06-GEMINI.md | Extraction prompts, orchestration and fallbacks |
| docs/07-LEGAL-RAG.md | Legal rules, source verification and seed plan |
| docs/08-EVIDENCE.md | Hashing, custody manifest and offline verification |
| docs/09-SAFETY-SECURITY.md | Threat model, privacy, survivor safety |
| docs/10-UX-DESIGN.md | Screens, components and design system |
| docs/11-ACTIONS-EXPORTS.md | Reporting handoff, PDF/JSON/ZIP contracts |
| docs/12-TEST-EVAL.md | Automated tests and eval fixtures |
| docs/13-BUILD-PLAN.md | Milestones, critical path and definition of done |
| docs/14-DEMO-PITCH.md | Live demo, judge questions and impact |
| docs/15-DEPLOYMENT.md | Local setup, env, deployment, observability |
| docs/16-SOURCES.md | Official references and verification limitations |
| docs/17-FIXTURES.md | Synthetic demo dataset specification |

The [implementation checkpoint](IMPLEMENTATION_STATUS.md) records measured test results, live smoke runs and open release work. The bundled legal records are source-checked. Public-pilot legal review and public deployment approval remain separate release decisions.
