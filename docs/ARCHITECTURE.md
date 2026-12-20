# syntaX architecture

This document describes live release **v76** from GitHub application source `8219f4a`. See the [README](../README.md) for the live links and local setup.

## System overview

syntaX is a browser-based assistant for reading and editing Java and Python snippets. The browser owns editing, selection, local drafts, and the homepage demonstrations. The Worker brokers AI requests and enforces quotas. Firebase provides identity and owner-scoped project storage.

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        UI["Homepage, workspace, My Projects"]
        Local["Session storage and workspace asset cache"]
        UI --> Local
    end
    subgraph Sites["ChatGPT Sites hosting"]
        Worker["Cloudflare Worker"]
        D1["D1: analysis_quota"]
        Worker -->|"Atomic quota reservation"| D1
    end
    Auth["Firebase Authentication"]
    Store["Firestore: owner projects"]
    AI["Gemini API"]
    UI -->|"Assets, auth config, and analysis requests"| Worker
    UI -->|"Google sign-in"| Auth
    Auth -->|"Firebase ID token"| UI
    UI -->|"REST with ID token"| Store
    Worker -->|"Admitted analysis with server-side key"| AI
```

| Component | Implementation |
| --- | --- |
| Browser UI | HTML, CSS, and JavaScript modules in [`public/`](../public/). The [workspace controller](../public/workspace.js) connects the textarea editor, syntax highlighting, search, diagnostics, diffs, and assistant. |
| Browser persistence | [Draft recovery](../public/workspace-draft.js) uses same-tab session storage. Recent analyses also use session storage, and theme preferences use local storage. The [Service Worker](../public/workspace-sw.js) caches the workspace shell and its static assets after an online visit. |
| Worker | [`worker/index.js`](../worker/index.js) serves the UI and handles `/api/auth-config` and `POST /api/analyze`. [`worker/analysis-quota.js`](../worker/analysis-quota.js) verifies quota identities and reserves quota in D1. |

## Analysis request and editing flow

```mermaid
sequenceDiagram
    participant UI as Workspace
    participant W as Worker
    participant D as Sites D1
    participant G as Gemini
    UI->>W: POST /api/analyze with snapshot and optional ID token
    W->>W: Validate request and verify bearer token if present
    W->>D: Check and reserve applicable quota buckets
    alt Over quota
        D-->>W: Reservation declined
        W-->>UI: 429 with Retry-After
    else Quota storage unavailable
        D-->>W: Storage error
        W-->>UI: 503 before provider call
    else Admitted
        D-->>W: Reservation committed
        W->>G: Structured analysis request
        G-->>W: Response or provider error
        W->>W: Validate response and any proposed edit
        W-->>UI: Analysis or a safe error message
        UI->>UI: Mark changed context stale and gate Apply fix
    end
```

- The client sends source on explicit analysis actions. Explain selection sends offsets and the full snippet, letting the Worker derive the exact range. A change explanation sends the selected before-and-after group and up to three unchanged lines on each side. A follow-up includes the previous answer and relevant original context.
- The Worker accepts Java and Python and English and Hinglish. It validates the method, same-origin header when present, JSON, and action-specific fields. The body is capped at 180,000 bytes and the editor source at 12,000 characters. It asks `gemini-3.1-flash-lite` for structured JSON and treats submitted text as data.
- Find a bug can return a source location when the quoted excerpt occurs exactly once. Suggest a fix can return an exact original and replacement pair. The Worker rejects ambiguous, no-op, or oversized edits. The browser checks the current snapshot and match again before applying a fix as one undoable edit.
- The browser keeps code editable when an analysis fails. Stop aborts the browser request, and the Worker forwards cancellation when it receives the abort signal. A 25-second upstream timeout bounds its wait. Request identity and stale-state checks prevent a late answer from replacing a newer one. Retry is explicit and honors a supplied countdown.

## Authentication and projects

[Firebase Authentication](../public/account.js) handles the Google sign-in popup. The Worker returns public Firebase web settings through `/api/auth-config`. Guests can edit and request AI analysis. A signed-in browser sends a Firebase ID token for account-based analysis quotas. The Worker checks the token signature against Google's public keys and verifies the configured project, issuer, subject, and time claims.

Project operations go directly from the browser to Firestore through [read](../public/project-reads.js) and [write](../public/project-writes.js) modules. The dashboard lists metadata and loads source when a visitor opens a project. Documents live at `users/{uid}/projects/{projectId}` and store a name, filename, source, language, timestamps, and a revision after the first update.

[Firestore rules](../firestore.rules) restrict reads and mutations to the authenticated owner, exclude anonymous Firebase identities, and validate fields, timestamps, and revision increments. Updates and deletes also send the loaded document's `updateTime` as a Firestore precondition. The rule-level owner check and the client-supplied write precondition serve different purposes. The first enforces access and the second prevents stale app saves or deletes from winning.

## D1 rate limiting

The Worker trusts Cloudflare's `CF-Connecting-IP` at ingress and groups IPv6 addresses by /64. It derives hashed IP and UID bucket keys. Guests share a guest bucket per IP key. When no usable ingress IP is available, requests fall into an unknown-IP bucket.

| Scope | Fixed-window limit |
| --- | --- |
| Guest IP bucket | 3 per minute |
| Verified Firebase UID | 6 per minute |
| Shared IP bucket across guests and accounts | 8 per minute |
| Whole Site | 10 per minute and 100 per UTC day |

The [migration](../drizzle/0000_analysis_quota.sql) defines counters keyed by bucket and expiration. A single conditional SQL write checks and increments all applicable buckets atomically on the D1 primary. Rejected requests leave the counters unchanged. The Worker calculates `Retry-After` from the blocking window and removes expired rows after successful admissions. Reservations count attempts admitted to the provider path, including attempts that later fail upstream.

## Security, errors, and deployment

- **Trust boundaries.** The Gemini API key stays in the Worker, Firebase IDs are verified before using account quotas, and Firestore rules authorize access independently of browser controls. D1 holds quota counters and expiration times. Submitted code is sent to Gemini when the user asks for analysis, or stored in Firestore when the user explicitly saves a project.
- **Error handling.** Invalid input or disallowed request origins are rejected before the provider call. An invalid bearer token receives `401`, missing quota storage returns a fail-closed `503`, and known rate limits provide `429` with `Retry-After` when available. The Worker maps provider errors into safe response messages. Drafts, editor tools, and local downloads remain available offline after a successful workspace cache install.
- **Deployment.** [`scripts/build.mjs`](../scripts/build.mjs) embeds the public assets and Worker source in `dist/server/index.js`. The [hosting manifest](../.openai/hosting.json) declares the Sites project and logical binding `DB`. Sites manages the production Cloudflare Worker and D1 database, applying the hosted migration in its deployment workflow. GitHub hosts source and documentation. Publishing is a separate Sites operation. For v76, the Sites source merge `1709e06` preserved the exact application source tree from `8219f4a` and retained the existing D1 binding and schema.
- **Verification.** The [D1 test](../scripts/check-analysis-quota.mjs) uses Miniflare and a mocked provider. The [Firestore test](../scripts/check-project-rules.py) uses an emulator to verify owner access and stale-write rejection. The [browser rendering test](../scripts/check-workspace-summary.py) covers structured fixes and summary fallbacks. Commands are in the [README](../README.md#tests).

## Known limitations

- **Run Code is disabled.** The live app has no Java or Python execution backend. Homepage walkthroughs are preset demonstrations.
- AI explanations can be inaccurate. Matching a proposed edit to the source does not prove it compiles or fixes the bug.
- Fixed quota windows can permit bursts across a boundary. Guests behind the same IP can share a quota, and the global budget can temporarily block everyone. Gemini also has its own independent availability and limits.
- Offline support covers the workspace shell and same-tab recovery. AI analysis, authentication, and cloud project operations require connectivity. A same-tab draft is not a cross-device backup.
