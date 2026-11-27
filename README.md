
<div align="center">

<img src="./public/nyayaflow-banner.svg" alt="NyayaFlow — From Panic to Action" width="100%"/>

<br/>

[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-101820?style=flat-square&logo=googlegemini&logoColor=5EEAD4)](https://ai.google.dev/)
[![Next.js](https://img.shields.io/badge/Next.js-101820?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-101820?style=flat-square&logo=typescript&logoColor=3178C6)](https://www.typescriptlang.org/)
![SHA-256](https://img.shields.io/badge/SHA--256-101820?style=flat-square&logoColor=5EEAD4)
[![HackerRank](https://img.shields.io/badge/Prompt%20Wars-101820?style=flat-square&logo=hackerrank&logoColor=00EA64)](https://www.hackerrank.com/)

**An AI-powered crisis-to-action compiler that transforms fragmented digital evidence into structured intelligence, verifiable records, and practical reporting actions.**

[Overview](#overview) ·
[Capabilities](#capabilities) ·
[Architecture](#architecture) ·
[Demo](#flagship-demo) ·
[Quickstart](#quickstart)

</div>

---

## Overview

> The evidence exists. The technology exists. The missing piece is the bridge.

A threatening video call. A collection of payment screenshots. A voice recording filled with coercion. A fragmented chat transcript.

For someone experiencing digital arrest, cyber-extortion, financial fraud, or domestic abuse, these fragments may contain everything needed to understand an incident.

But converting them into structured information that banks, police officers, and support institutions can act upon is an entirely different challenge.

**NyayaFlow bridges that gap.**

It combines Google Gemini's multimodal intelligence with deterministic validation, statutory retrieval, cryptographic evidence verification, and human-controlled reporting workflows.

Instead of asking a person in crisis to become a forensic analyst, NyayaFlow helps organize the evidence they already have.

### The transformation

```text
  FRAGMENTED EVIDENCE                 STRUCTURED ACTION
  ───────────────────                 ─────────────────

  Voice recordings    ──┐          ┌── Incident timeline
  Payment screenshots ──┤          ├── Transaction records
  Threat messages     ──┼─ Nyaya ──┼── Legal candidates
  Chat transcripts    ──┤  Flow    ├── Reporting drafts
  Incident details    ──┘          └── Verifiable evidence
```

The unit of intelligence is not a message.

**It is a case.**

---

## Capabilities

<table>
<tr>
<td width="50%" valign="top">

<h3>01 · Multimodal Chaos Intake</h3>

Accept fragmented screenshots, recordings, conversations, and incident descriptions within a unified case workspace.

</td>
<td width="50%" valign="top">

<h3>02 · Gemini Intelligence</h3>

Extract structured observations, transaction references, threat indicators, and relevant entities from heterogeneous evidence.

</td>
</tr>

<tr>
<td width="50%" valign="top">

<h3>03 · Forensic Reconstruction</h3>

Construct chronological, evidence-linked incident timelines with transaction reconciliation and duplicate detection.

</td>
<td width="50%" valign="top">

<h3>04 · Legal Grounding</h3>

Match reviewed observations against a curated statutory catalog instead of relying on unsupported model-generated legal citations.

</td>
</tr>

<tr>
<td width="50%" valign="top">

<h3>05 · Cryptographic Integrity</h3>

Compute SHA-256 digests from original file bytes and create independently verifiable evidence manifests.

</td>
<td width="50%" valign="top">

<h3>06 · Crisis Action Compiler</h3>

Transform reviewed cases into financial fraud reporting packets, complaint drafts, structured JSON, and evidence archives.

</td>
</tr>

<tr>
<td width="50%" valign="top">

<h3>07 · Crisis Safety</h3>

Provide emergency contact access, explicit consent controls, contextual guidance, and privacy-conscious interaction boundaries.

</td>
<td width="50%" valign="top">

<h3>08 · Independent Verification</h3>

Verify exported evidence against its recorded manifest and demonstrate detectable file modifications.

</td>
</tr>
</table>

### Crisis coverage

| Crisis | Application focus |
| :--- | :--- |
| Digital arrest | Authority impersonation, coercion, and fraudulent detention claims |
| Cyber-extortion | Threat interpretation and evidence reconstruction |
| Financial cyber fraud | Transaction identification, reconciliation, and reporting preparation |
| Domestic crisis | Safety-conscious access to support and reporting pathways |

Digital arrest is the flagship end-to-end demonstration. Broader crisis workflows represent the platform's expanding scope.

---

## Architecture

NyayaFlow separates probabilistic AI interpretation from deterministic engineering controls.

```mermaid
flowchart TB
    subgraph INPUT["01 — EVIDENCE INTAKE"]
        direction LR
        A["Audio"]
        B["Screenshots"]
        C["Messages"]
        D["Text"]
    end

    subgraph TRUST["02 — TRUST BOUNDARY"]
        E["Consent and Input Validation"]
        F["SHA-256 Hashing"]
        G["Evidence Manifest"]
    end

    subgraph AI["03 — INTELLIGENCE"]
        H{"Analysis Mode"}
        I["Google Gemini"]
        J["Synthetic Replay"]
        K["Structured Output Validation"]
        L["Unified Case Record"]
    end

    subgraph CONTROL["04 — REVIEW AND GROUNDING"]
        M["Human Review"]
        N["Legal Retrieval"]
        O["Crisis Safety"]
        P["Transaction Reconciliation"]
    end

    subgraph ACTION["05 — ACTION COMPILER"]
        Q["Reporting JSON"]
        R["Complaint PDF"]
        S["Evidence ZIP"]
        T["Simulated Handoff"]
    end

    A --> E
    B --> E
    C --> E
    D --> E

    E --> F
    F --> G
    F --> H

    H -->|Live| I
    H -->|Replay| J

    I --> K
    J --> K
    K --> L
    L --> M

    M --> N
    M --> O
    M --> P

    N --> R
    O --> R
    P --> Q
    M --> S
    G --> S
    Q --> T

    S --> U["Independent Evidence Verifier"]

    classDef ai fill:#164E63,stroke:#22D3EE,color:#FFFFFF
    classDef trust fill:#134E4A,stroke:#14B8A6,color:#FFFFFF
    classDef core fill:#101820,stroke:#64748B,color:#FFFFFF

    class I ai
    class F,G,U trust
    class K,L,M,N,O,P,Q,R,S,T core
```

### Engineering decisions

| Architectural decision | Rationale |
| :--- | :--- |
| Multimodal structured extraction | Convert heterogeneous evidence into machine-readable observations |
| Runtime schema validation | Reject malformed model output |
| Client-side hashing | Record original file integrity before interpretation |
| Server-side AI integration | Protect provider credentials |
| Source attribution | Maintain traceability between observations and evidence |
| Deterministic legal retrieval | Establish controlled boundaries for statutory references |
| Human review | Prevent uncertain observations from becoming unquestioned facts |
| Portable exports | Enable independent use and verification |
| Synthetic replay | Support reproducible demonstrations without API credentials |

---

## Gemini Intelligence

<div align="center">

[![Google Gemini](https://img.shields.io/badge/POWERED%20BY-GOOGLE%20GEMINI-164E63?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

</div>

Gemini is the semantic transformation layer of NyayaFlow.

A payment screenshot may reveal a transaction reference. A voice recording may contain a threat. A chat transcript may repeat a payment already visible in another file.

NyayaFlow connects these observations while preserving their originating sources.

```mermaid
flowchart LR
    A["Audio"] --> E["Gemini"]
    B["Images"] --> E
    C["Messages"] --> E

    E --> F["Extraction"]
    F --> G["Validation"]
    G --> H["Source Attribution"]
    H --> I["Reviewed Case"]

    style E fill:#164E63,color:#FFFFFF,stroke:#22D3EE
    style I fill:#134E4A,color:#FFFFFF,stroke:#14B8A6
```

The intelligence pipeline includes:

- Native multimodal evidence processing
- Google GenAI SDK integration
- Structured response generation
- Runtime schema enforcement
- Evidence identifier attribution
- Transaction reconciliation
- Provider timeout and cancellation handling
- Explicit separation of live analysis and synthetic replay

### Illustrative case representation

```json
{
  "case_type": "suspected_digital_arrest",
  "observations": [
    {
      "type": "authority_impersonation",
      "source": "audio-001",
      "review_status": "pending"
    },
    {
      "type": "payment_coercion",
      "source": "chat-001",
      "review_status": "pending"
    }
  ],
  "transactions": [
    {
      "amount": 24000,
      "currency": "INR",
      "status": "successful",
      "source": "screenshot-001"
    },
    {
      "amount": 6000,
      "currency": "INR",
      "status": "pending",
      "source": "screenshot-002"
    }
  ]
}
```

<sub>Illustrative synthetic data, not the literal application API contract.</sub>

**Gemini provides intelligence. Deterministic engineering establishes its boundaries.**

---

## Evidence Integrity

AI interprets evidence. Cryptography checks whether recorded file bytes have changed.

NyayaFlow treats these as separate responsibilities.

For an original evidence file $E$, the recorded digest is:

$$
h = \operatorname{SHA256}(E)
$$

A file presented for later verification is checked against that recorded digest.

```mermaid
flowchart LR
    A["Original File"] --> B["SHA-256"]
    B --> C["Recorded Manifest"]

    D["Verification File"] --> E["Recompute Hash"]
    C --> F{"Match?"}
    E --> F

    F -->|Yes| G["Integrity Passed"]
    F -->|No| H["Mismatch Detected"]

    style G fill:#065F46,color:#FFFFFF
    style H fill:#7F1D1D,color:#FFFFFF
```

### The one-byte challenge

One of NyayaFlow's technical demonstrations verifies an original file, modifies a copy by one byte, and checks the modified file against the original manifest.

```text
 ORIGINAL EVIDENCE             MODIFIED EVIDENCE
 ─────────────────             ─────────────────

 Original file bytes           One byte changed
         │                             │
         ▼                             ▼
   SHA-256 digest                SHA-256 digest
         │                             │
         ▼                             ▼
   Manifest match                Manifest mismatch

      VERIFIED                       FAILED
```

### Portable evidence package

```text
Evidence Package
├── Original evidence files
├── SHA-256 digests
├── Collection metadata
├── Evidence identifiers
├── Structured case observations
├── Reporting artifacts
└── Verification information
```

> [!IMPORTANT]
> Cryptographic integrity is not proof of authenticity, authorship, trusted collection time, or legal admissibility. The manifest must also be protected against unauthorized modification. Bharatiya Sakshya Adhiniyam Section 63 requirements must be evaluated independently.

---

## Legal Grounding

A fabricated legal reference in a crisis-response application can mislead someone at the worst possible moment.

NyayaFlow introduces a controlled statutory retrieval layer between AI interpretation and legal information.

```mermaid
flowchart LR
    A["Reviewed Facts"] --> B["Legal Retrieval"]
    C[("Statutory Catalog")] --> B
    B --> D["Citation Validation"]
    D --> E["Legal Candidates"]
    E --> F["Complaint Draft"]

    style C fill:#134E4A,color:#FFFFFF
    style D fill:#101820,color:#FFFFFF
```

| Statutory framework | Application relevance |
| :--- | :--- |
| Bharatiya Nyaya Sanhita | Potential criminal offence categories |
| Information Technology Act | Relevant cybercrime provisions |
| Bharatiya Sakshya Adhiniyam | Electronic evidence considerations |
| Protection of Women from Domestic Violence Act | Domestic crisis-related legal information |

The statutory catalog includes source references, statutory identifiers, effective dates, source digests, applicability conditions, and review status.

Legal candidates are presented for review, not as binding legal determinations. Further qualified legal review is required before real-world institutional use.

---

## Flagship Demo

<div align="center">

<sub>NYAYAFLOW / CASE INTELLIGENCE</sub>

<h2>NF-01 — Digital Arrest</h2>

![Synthetic](https://img.shields.io/badge/SCENARIO-SYNTHETIC-101820?style=flat-square)
![Incident](https://img.shields.io/badge/INCIDENT-DIGITAL%20ARREST-7F1D1D?style=flat-square)

</div>

A synthetic victim receives threatening communications from someone impersonating a law enforcement authority.

The available evidence consists of payment screenshots, audio, and chat messages.

### Financial reconstruction

| Evidence | Amount | Classification |
| :--- | ---: | :--- |
| Payment screenshot A | ₹24,000 | Successful |
| Payment screenshot B | ₹6,000 | Pending |
| Repeated chat reference | ₹24,000 | Duplicate observation |

A naive extraction pipeline could incorrectly count all three observations as separate financial losses.

NyayaFlow's reconciliation workflow distinguishes them.

<table>
<tr>
<td width="33%" align="center">
<h2>₹24,000</h2>
<b>Confirmed</b>
<br/>
<sub>Successful payment</sub>
</td>
<td width="33%" align="center">
<h2>₹6,000</h2>
<b>Pending</b>
<br/>
<sub>Not confirmed</sub>
</td>
<td width="33%" align="center">
<h2>₹24,000</h2>
<b>Excluded</b>
<br/>
<sub>Duplicate reference</sub>
</td>
</tr>
</table>

<sub>Illustrative synthetic scenario values, not real-world impact metrics.</sub>

### End-to-end workflow

```mermaid
sequenceDiagram
    actor User
    participant N as NyayaFlow
    participant G as Gemini
    participant V as Validation
    participant A as Action Compiler

    User->>N: Load synthetic evidence
    N->>N: Compute SHA-256 digests
    N->>G: Analyze with consent
    G-->>N: Structured observations
    N->>V: Validate and reconcile
    V-->>N: Evidence-linked case
    N-->>User: Review timeline and observations
    User->>N: Confirm information
    N->>A: Compile reporting materials
    A-->>User: PDF, JSON and ZIP
    User->>N: Verify evidence
    N-->>User: Integrity verification result
```

| Step | Demonstration |
| :---: | :--- |
| `01` | Load fragmented synthetic evidence |
| `02` | Execute Gemini analysis or labelled replay |
| `03` | Inspect extracted transactions and source attribution |
| `04` | Review the reconstructed incident timeline |
| `05` | Inspect potential statutory relevance |
| `06` | Generate reporting materials |
| `07` | Export and independently verify evidence |
| `08` | Modify an evidence copy and detect the mismatch |

> [!NOTE]
> Synthetic replay is explicitly distinguished from live Gemini output. Permitted synthetic inputs are used for the demonstration. Institutional handoffs are simulated and do not freeze bank accounts or submit official complaints.

---

## Technology Stack

<div align="center">

<img src="https://skillicons.dev/icons?i=nextjs,react,ts,tailwind,nodejs,npm,git,github&theme=dark" alt="Technology stack"/>

</div>

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16 |
| Interface | React 19 |
| Language | TypeScript 5 |
| Styling | Tailwind CSS 4 |
| Multimodal AI | Google Gemini |
| AI SDK | `@google/genai` |
| Runtime validation | Zod 4 |
| Cryptography | Web Crypto API |
| Integrity algorithm | SHA-256 |
| PDF generation | `pdf-lib` |
| Font embedding | `@pdf-lib/fontkit` |
| Evidence packaging | `fflate` |
| Legal retrieval | Versioned statutory catalog |
| Unit testing | Vitest |
| Browser testing | Playwright |
| Runtime | Node.js 22 |

---

## Quickstart

NyayaFlow supports two analysis modes:

| Mode | Gemini API key | Purpose |
| :--- | :---: | :--- |
| Replay | Not required | Reproducible synthetic demonstration |
| Live | Required | Actual Gemini multimodal analysis of permitted evidence |

### Installation

```bash
git clone https://github.com/soumyachk101/NyayaFlow.git
cd NyayaFlow

nvm install
nvm use

npm ci
```

### Run the synthetic demo

```bash
ANALYSIS_MODE=replay npm run dev -- --hostname 127.0.0.1
```

Open **[localhost:3000](http://localhost:3000)**.

### Enable live Gemini analysis

```bash
cp .env.example .env.local
```

Configure `.env.local`:

```env
APP_ENV=local
ANALYSIS_MODE=live
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
ALLOW_REAL_EVIDENCE=false
```

Obtain an API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm run dev -- --hostname 127.0.0.1
```

The configured model must be available to your Gemini API account.

> [!CAUTION]
> Never commit API credentials or expose them to browser-side code. Keep real-evidence processing disabled for development and public demonstrations.

### Production build

```bash
npm run build
ANALYSIS_MODE=replay npm start -- --hostname 127.0.0.1
```

Public deployment requires approval, security and privacy review, a security contact, an incident plan, and public-pilot legal sign-off. Hosted live mode requires HTTPS, server-only credentials, and managed rate limiting.

---

## Engineering Quality

```bash
# Static analysis
npm run lint

# Type checking
npm run typecheck

# Unit and integration tests
RUN_LIVE_EVAL=0 npm test

# Browser testing
npx playwright install chromium
npm run test:e2e

# Production build
npm run build
```

### Validation priorities

| Failure condition | Expected system behavior |
| :--- | :--- |
| Malformed evidence | Safe rejection |
| Invalid model output | Schema validation failure |
| Duplicate transactions | Duplicate accounting prevention |
| Uncertain observations | Explicit review requirement |
| Unsupported legal citations | Controlled retrieval and rejection |
| Modified evidence | Integrity mismatch detection |
| Prompt injection | Untrusted evidence handling |
| Provider failure | Transparent recovery path |
| Sensitive information | Consent and processing boundaries |

GitHub Actions runs these checks in replay mode with Chromium. Synthetic replay tests and live-model evaluation serve different purposes. Deterministic test results alone do not establish real-world AI reliability.

The [extended showcase](README-showcase.md) preserves the alternate project overview.

---

## Repository Structure

```text
NyayaFlow/
├── app/                 # Application and API routes
├── components/          # Interface and workflow components
├── data/
│   └── legal/           # Statutory catalog
├── lib/
│   └── gemini/          # Multimodal intelligence
├── public/              # Application assets
├── tests/               # Automated verification
├── .env.example        # Environment configuration
└── package.json        # Dependencies and scripts
```

Selected application directories and configuration files.

---

## Security & Responsible AI

NyayaFlow processes information that may contain private conversations, financial details, and sensitive personal circumstances.

Security is therefore a system requirement, not an optional feature.

<table>
<tr>
<td width="50%" valign="top">

<h3>Application Security</h3>

<ul>
<li>Server-side credentials</li>
<li>Content Security Policy</li>
<li>Same-origin validation</li>
<li>File signature checks</li>
<li>Upload restrictions</li>
<li>Request rate limiting</li>
<li>Server-side hash revalidation</li>
</ul>

</td>
<td width="50%" valign="top">

<h3>Responsible Intelligence</h3>

<ul>
<li>Explicit processing consent</li>
<li>Evidence source attribution</li>
<li>Human review</li>
<li>Controlled statutory retrieval</li>
<li>Uncertainty preservation</li>
<li>Synthetic demonstration data</li>
<li>Transparent simulation boundaries</li>
</ul>

</td>
</tr>
</table>

### Operational boundaries

NyayaFlow is a hackathon-stage assistance platform.

It does not replace emergency services, banks, law enforcement, or qualified legal professionals.

- Institutional handoffs are simulated.
- Fund recovery and account freezes are not guaranteed.
- AI-generated observations require human review.
- Legal candidates are not definitive legal conclusions.
- Evidence hashes do not establish authenticity or admissibility.
- Quick-exit functionality cannot guarantee removal of browser history or device-level records.
- Live processing is subject to applicable provider data-processing policies.

### Official crisis resources

> [!IMPORTANT]
> During an actual crisis, do not delay contacting appropriate authorities while waiting for AI analysis.

| Emergency | Official channel |
| :--- | :--- |
| Immediate physical danger | [112 — Emergency Response Support System](https://112.gov.in/) |
| Financial cyber fraud | [1930 — Cyber Crime Reporting Portal](https://cybercrime.gov.in/) |
| Women's support | [National Commission for Women](https://www.ncw.gov.in/) |
| Unauthorized transactions | Your bank's official fraud reporting channel |

Use a safe device where possible.

---

## Future Horizons

```mermaid
flowchart TD
    A["NyayaFlow"]

    A --> B["Institutional Interoperability"]
    A --> C["Multilingual Intelligence"]
    A --> D["Evidence Infrastructure"]
    A --> E["Accessible Crisis Interfaces"]

    B --> F["Authorized Banking and Reporting"]
    C --> G["Regional Language Assistance"]
    D --> H["Secure Preservation and Verification"]
    E --> I["Survivor-Informed Workflows"]

    style A fill:#134E4A,color:#FFFFFF,stroke:#14B8A6
```

Future development focuses on authorized institutional integrations, expanded legal coverage, regional language intelligence, independent model evaluation, accessibility, and secure evidence preservation for approved pilots.

These are development directions, not claims of deployed capabilities.

---

## Built for Prompt Wars

<div align="center">

[![HackerRank](https://img.shields.io/badge/HACKERRANK-PROMPT%20WARS-101820?style=for-the-badge&logo=hackerrank&logoColor=00EA64)](https://www.hackerrank.com/)

</div>

NyayaFlow explores generative AI as a universal bridge between human intent and complex systems.

| Dimension | Contribution |
| :--- | :--- |
| Artificial intelligence | Multimodal interpretation and structured extraction |
| Systems engineering | Deterministic validation and artifact compilation |
| Cybersecurity | Cryptographic evidence integrity |
| Legal technology | Source-grounded statutory retrieval |
| Human-centered design | Reduced cognitive burden during distress |
| Societal impact | Lowering barriers to accessing crisis-response systems |

The objective is not another conversational assistant.

It is a system that converts fragmented information into practical, reviewable action.

---

## Creator

<div align="center">

<a href="https://github.com/soumyachk101">
  <img src="https://github.com/soumyachk101.png?size=200" width="85" alt="Soumya Chakraborty"/>
</a>

<h3>Soumya Chakraborty</h3>

AI Systems Builder · Full-Stack Engineer

[![GitHub](https://img.shields.io/badge/GitHub-101820?style=flat-square&logo=github&logoColor=white)](https://github.com/soumyachk101)
[![Portfolio](https://img.shields.io/badge/Portfolio-101820?style=flat-square&logo=googlechrome&logoColor=5EEAD4)](https://soumyachakraborty.dev)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-101820?style=flat-square&logo=linkedin&logoColor=0A66C2)](https://www.linkedin.com/in/soumyachakraborty101)

</div>

---

<div align="center">

**NyayaFlow — From Panic to Action.**

<sub>Designed for humanity. Engineered for trust.</sub>

</div>
