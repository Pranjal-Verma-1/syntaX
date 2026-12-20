# syntaX project walkthrough

syntaX helps developers understand and edit Java and Python snippets in the browser. The live release is **v76**, built from GitHub application source [`8219f4a`](https://github.com/Pranjal-Verma-1/syntaX/commit/8219f4a8a9c7165c24bfb1af23dec4e8c85944f1).

## From example to edit

1. Open the [integer-division preview](https://syntax-visual-kit.sharphaven514.chatgpt.site/#preview-a-fix). The preset Java example shows why storing `17 / 2` in a `double` produces `8.0`. Casting an operand before division changes the preset result to `8.5`. This demonstration runs in local UI state.
2. Select **Open in workspace** to load the displayed version. The [Workspace](https://syntax-visual-kit.sharphaven514.chatgpt.site/workspace) also accepts pasted source and local `.java` or `.py` files. Desktop panes resize by keyboard or drag, and smaller screens use Code and Assistant tabs.
3. Choose **Explain**, **Find a bug**, or **Suggest a fix**, then select **Analyze code**. With **Explain selection**, the full snippet and exact offsets give the model context. Review any proposed edit before selecting **Apply fix**. The app applies an exact, unambiguous replacement to the matching source snapshot as an undoable editor operation.
4. Continue as a guest or use Google sign-in to save. [My Projects](https://syntax-visual-kit.sharphaven514.chatgpt.site/projects) lists the signed-in user's projects and supports opening, renaming, duplicating, and deleting them. Saving an opened project can update the existing record.

## Why the components are separate

| Boundary | Implementation and reason |
| --- | --- |
| Browser | HTML, CSS, and JavaScript handle editing, highlighting, diffs, demos, and local file operations. Same-tab drafts help recover unsaved work. The Service Worker caches the workspace shell and assets after an online visit. |
| AI | A Cloudflare Worker validates `POST /api/analyze`, reserves quota, then calls Gemini `gemini-3.1-flash-lite` using a server-side key. It validates structured responses before returning them. The UI treats responses as suggestions and gives visitors explicit control over edits and retries. |
| Authentication and projects | Firebase Authentication provides Google sign-in. The browser uses a Firebase ID token for Firestore requests. Rules enforce owner-only access under `users/{uid}/projects/{projectId}`; Firestore version preconditions guard updates and deletes against a newer save. |
| Quota | One conditional D1 write checks and reserves all applicable fixed-window counters on the shared database. Limits are 3/minute per guest IP bucket, 6/minute per verified account, 8/minute per shared IP bucket, and 10/minute plus 100/UTC day for the Site. Denials return `429` with `Retry-After`. Unavailable quota storage stops analysis before a provider call. |
| Deployment | A Node build embeds the browser assets and Worker in `dist/server/index.js`. ChatGPT Sites publishes the Worker and keeps the existing D1 `DB` binding. The v76 Sites source merge preserved the GitHub application tree. GitHub documentation updates have a separate release lifecycle. |

## Security and verification

- **User data.** Local editing and preset demos do not submit code for analysis. AI requests can send source, selected change context, and applicable diagnostics or follow-up context to Gemini. Explicit project saves store source in Firestore. The UI discloses potential use of free-tier submissions to improve Google's products.
- **Live evidence.** The homepage, Workspace, and My Projects returned HTTP `200` on v76. A single authorized production Explain request correctly described that the Java sample prints `4`. Sites reported the existing `DB` binding and `analysis_quota` table.
- **Test evidence.** The D1 integration suite uses a mocked provider. The Firestore emulator verifies owner operations, guest and cross-user denial, and stale-write rejection. Browser response checks use mocks. The v76 live verification left Google sign-in, Firestore project mutations, and mobile navigation untested when shared browser control disconnected.
- **Known limit. Run Code is disabled.** The product analyzes code as text and has no hosted Java or Python execution endpoint. Exact edit matching does not establish that a suggestion compiles or fixes the bug.

See the [architecture guide](ARCHITECTURE.md) for diagrams and code references, the [README](../README.md#tests) for test commands, and the [demo script](DEMO_SCRIPT.md) for a presentation sequence.
