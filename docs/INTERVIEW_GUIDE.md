# syntaX interview guide

Use this guide to describe **v76**. The [architecture document](ARCHITECTURE.md) and [README](../README.md) map the claims below to the source and test scripts.

## 60-second introduction

I built syntaX, a browser-based AI code helper for Java and Python. A user can paste a snippet or load an example, ask for a targeted explanation, investigate a bug, and review a suggested change before applying it. The editor keeps drafts in the current tab and checks that a fix still matches the source before changing it. A Cloudflare Worker validates requests, reserves quota in D1, and calls Gemini with a server-side key. Google sign-in is optional. Signed-in users can manage projects in Firestore, where owner rules and version preconditions protect saved work. The most interesting engineering work was handling uncertainty from the model and concurrency in the app. I used exact-source edit checks, atomic quota reservations, and emulator and mock tests to verify those boundaries. The live app analyzes source as text, and code execution is disabled.

## Technology stack

| Technology | What it does here |
| --- | --- |
| HTML, CSS, JavaScript | Drives the editor and responsive UI, local state, file tools, and demonstrations. The project uses browser modules and a custom build script. |
| Service Worker | Caches the workspace shell after an online visit and coordinates updates across workspace tabs. |
| ChatGPT Sites and Cloudflare Workers | Hosts the UI and the server-side analysis endpoint. The Worker owns request validation, quota enforcement, and provider credentials. |
| Gemini | Returns structured explanations and optional edits for Java and Python. The app validates the response and requires an explicit Apply fix action. |
| Firebase Authentication and Firestore | Provide Google sign-in and owner-scoped project persistence through authenticated Firestore requests. |
| Cloudflare D1 | Persists shared quota counters and checks all applicable limits atomically across concurrent Worker requests. |

## Résumé bullets

- Built and deployed a browser-based Java and Python assistant with selection-aware analysis, diagnostics, source diffs, and reviewable, undoable AI edits.
- Implemented an atomic D1 quota limiter for guest, account, IP, and site-wide traffic, with `429` retry guidance and fail-closed handling when storage is unavailable.
- Integrated Google sign-in and owner-scoped Firestore project management with revision validation and stale-write protection, tested against the Firestore emulator.

## Technical interview Q&A

### 1. Why use a Worker between the browser and Gemini?

The browser sends structured requests to a same-origin endpoint. The Worker keeps the Gemini key server-side, validates requests, enforces shared quotas, and normalizes provider errors before returning an answer.

### 2. How do you explain a selection when the same code appears twice?

The browser sends the submitted snippet and character offsets. The Worker checks the bounds and slices the snippet at those offsets, which identifies the correct occurrence. A change explanation uses the selected diff group and nearby context instead.

### 3. What makes Apply fix safe enough to expose?

The proposed original text must occur exactly once and differ from the replacement. The browser also checks that the editor still matches the submitted source. The visitor sees a before-and-after preview, applies it explicitly, and can undo it. This verifies the edit location and state, while correctness still needs review.

### 4. How do you stop a slow or stale request?

Stop aborts the browser request. The Worker propagates the abort when it receives the signal and sets an upstream timeout. The client tracks request identity and the relevant snapshot, so a late reply cannot overwrite a newer analysis or enable a fix on changed text.

### 5. How do guest and signed-in quotas differ?

Guests share a per-IP guest bucket. A signed-in request with a verified Firebase ID token gets an account bucket keyed by UID. Both also count toward shared-IP and global buckets, and an invalid supplied token is rejected.

### 6. Why use D1 for the quotas?

Worker instances need shared state to enforce the same limits. One conditional SQL write reserves every applicable bucket atomically. Concurrent requests cannot all read the same remaining slot and take it. A rejected reservation leaves the counters unchanged.

### 7. How does the UI handle provider throttling and storage failure?

A local quota rejection returns `429` with `Retry-After`, which the workspace turns into a countdown. It also handles provider throttling and unavailable quota storage. The user keeps their code and explicitly retries after the deadline when one is available.

### 8. How do you keep Firestore projects private?

The browser authenticates Firestore requests with the Firebase ID token. Rules check that the authenticated UID matches the owner in the document path, deny anonymous identities, and validate allowable fields on writes.

### 9. What prevents one tab from overwriting another tab's save?

The app submits the loaded Firestore `updateTime` as a precondition on updates and deletes. Rules also enforce revision increments for updates. If another save changed the document first, the stale app request is rejected and the local text remains available.

### 10. What works offline?

The service worker can reopen the cached workspace shell after a successful online visit. The editor, local file tools, and same-tab drafts work locally. Fresh AI answers, authentication, and cloud project operations need an online connection.

### 11. How did you test without consuming Gemini quota?

The D1 integration test uses Miniflare and a mocked provider for concurrent reservations and error paths. The Firestore rules suite uses the emulator to test ownership and stale writes. The Playwright response test intercepts analysis calls and checks the rendered answer and fix preview.

### 12. Why is Run Code disabled?

Submitting source for analysis is different from executing arbitrary programs. Execution would need a verified isolation boundary, no sandbox networking or host credentials, strict resource and output limits, and reliable cleanup. The live app includes no execution backend.

### 13. What data leaves the browser when I explain selected code?

The full snippet provides context, and the selection offsets identify the exact range. A diff explanation sends the selected before-and-after group with up to three unchanged lines on either side. Local editing and the preset homepage demos work without an analysis request. Saving a project is a separate operation that writes the source to Firestore.

### 14. Why is the Firebase web configuration public while the Gemini key stays private?

The Firebase web configuration tells the frontend which project to use. A Firebase ID token establishes identity, and Firestore rules enforce which documents that identity can access. The Gemini key authorizes provider calls, so only the Worker reads it from its server environment.

### 15. How do you ship a UI update without replacing the quota database?

The build packages the browser assets and Worker into one entry point. Sites deploys that entry point using the existing Site ID and the `DB` binding declared in the hosting manifest. For v76 the migration and production schema were unchanged, and post-release checks confirmed the binding and table still existed. GitHub updates and Sites publishing are separate.

## Engineering challenges and tradeoffs

- **AI edits versus editor state.** Exact-match checks reject ambiguous edits, so some responses are explanation-only or copyable. This sacrifices automatic application when the target is unclear and preserves the user's current text.
- **Quota consistency versus availability.** Atomic D1 reservations protect the shared budget. An unavailable database blocks AI requests while local editing remains available. Fixed windows are easy to explain and test, and traffic can burst around a boundary.
- **Guest access versus fairness.** Guest use has low friction, and shared-IP limits can group unrelated users on the same network. Verified accounts add a separate quota without removing the global safeguards.
- **Offline recovery versus cloud persistence.** Same-tab drafts provide fast local recovery. Firestore projects require an explicit save and identity, with conflict handling for cloud writes.

## Future improvements

These are proposals, outside the v76 implementation.

- Evaluate execution in an isolated test environment only after network denial, resource enforcement, cleanup, and budget controls are verified.
- Evaluate sliding-window quotas or a fairer policy for users sharing a network, using measured usage before changing the deployed limits.
- Add privacy-conscious operational reporting for aggregate quota denials, provider failures, and latency without retaining submitted source.
