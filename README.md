# syntaX

syntaX is a browser-based AI code helper for Java and Python. Use it to understand unfamiliar code, investigate a bug, or review a proposed fix before applying it. The live release is **v76** ([application source `8219f4a`](https://github.com/Pranjal-Verma-1/syntaX/commit/8219f4a8a9c7165c24bfb1af23dec4e8c85944f1)).

[Live demo](https://syntax-visual-kit.sharphaven514.chatgpt.site/) · [Workspace](https://syntax-visual-kit.sharphaven514.chatgpt.site/workspace) · [My Projects](https://syntax-visual-kit.sharphaven514.chatgpt.site/projects)

## What you can do

- **Start with your code or an example.** Paste a snippet, open a `.java` or `.py` file, or load a built-in example. The homepage has interactive Java demos for loops, compiler errors, and integer division that can open in the workspace.
- **Ask a focused question.** Choose Explain, Find a bug, or Suggest a fix. Use Explain selection for a specific range, attach Java compiler output or a Python traceback where relevant, and ask a follow-up. Answers can be in English or Hinglish.
- **Review edits before accepting them.** Copy a suggested code block or use Apply fix when the proposed edit matches the current source. Edits can be undone. View changes compares the editor against its baseline and lets you revert or explain individual changes.
- **Edit and recover locally.** The workspace has syntax highlighting, line numbers, find and replace with a preview, local file downloads, and same-tab draft recovery. After an online visit, the cached workspace shell can reopen offline when available. AI analysis and cloud projects need a connection.
- **Save projects with Google sign-in.** Guests can edit and request analysis. Signed-in users can save to Firestore, then search, open, update, rename, duplicate, and delete projects in My Projects. Updates and deletes use the loaded document version to guard against overwriting a newer save.

## Architecture

See the [architecture guide](docs/ARCHITECTURE.md) for diagrams and data flows. The [project walkthrough](docs/PROJECT_WALKTHROUGH.md), [three-minute demo script](docs/DEMO_SCRIPT.md), [résumé entry](docs/RESUME_ENTRY.md), and [interview guide](docs/INTERVIEW_GUIDE.md) cover the portfolio presentation.

| Layer | Implementation |
| --- | --- |
| Browser | HTML, CSS, and JavaScript modules in [`public/`](public/), with a Service Worker for the workspace shell |
| Hosting | ChatGPT Sites deploys a Cloudflare Worker. [`scripts/build.mjs`](scripts/build.mjs) embeds the UI assets and Worker source in `dist/server/index.js`. |
| AI | [`worker/index.js`](worker/index.js) handles `POST /api/analyze`, validates input, and uses Gemini `gemini-3.1-flash-lite` for explanations and proposed edits. |
| Accounts and projects | Firebase Authentication provides Google sign-in. The browser accesses Firestore with the signed-in user's Firebase ID token. [Firestore rules](firestore.rules) enforce project ownership and validate writes. |
| Analysis quotas | [Worker limiter](worker/analysis-quota.js) with the Sites-managed D1 binding `DB` and the [`analysis_quota` migration](drizzle/0000_analysis_quota.sql) |

The limiter checks and reserves all applicable quotas in one atomic D1 write before contacting Gemini. The release uses fixed windows of **3 requests/minute per guest IP bucket**, **6/minute per verified account**, **8/minute per shared IP bucket**, and **10/minute plus 100/day site-wide**. IPv6 addresses are grouped by /64. Limited requests receive HTTP `429` with `Retry-After`. Analysis fails closed when quota storage is unavailable.

## Local setup

Use Node.js 24 for the commands below. The production build has no npm dependencies.

```sh
git clone https://github.com/Pranjal-Verma-1/syntaX.git
cd syntaX
node scripts/build.mjs
```

To preview the built UI locally with external services disabled, run the following from the repository root:

```sh
node --input-type=module <<'JS'
import { createServer } from 'node:http';
import worker from './dist/server/index.js';

createServer(async (request, response) => {
  try {
    const method = request.method;
    const url = new URL(request.url, 'http://127.0.0.1:8788');
    // The local preview deliberately blocks the provider route.
    const result = url.pathname === '/api/analyze' && method === 'POST'
      ? Response.json({ error: 'AI analysis is disabled in this local preview.' }, { status: 503 })
      : await worker.fetch(new Request(url, { method, headers: request.headers }), {});
    response.writeHead(result.status, Object.fromEntries(result.headers));
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch {
    response.writeHead(500).end('Local preview failed.');
  }
}).listen(8788, '127.0.0.1', () => console.log('http://127.0.0.1:8788'));
JS
```

Open [the local workspace](http://127.0.0.1:8788/workspace). Editor tools, drafts, and bundled examples work without service credentials. For your own hosted integration:

1. Create a Firebase project, enable Google sign-in, authorize your app domain, and configure the four public Firebase web settings listed in [`.env.example`](.env.example). Apply [`firestore.rules`](firestore.rules) to your Firestore database. See [Firestore setup](FIRESTORE.md).
2. Set `GEMINI_API_KEY` as a Worker secret if you enable Gemini. The template documents the intended free-tier setup. Copying it into a local file does not provision services.
3. Use a separate Site identity for your hosted copy. The checked-in [hosting manifest](.openai/hosting.json) identifies the live Site. A Sites deployment must provision its own D1 binding `DB` and apply the committed migration.

## Tests

Run the build before the Worker tests. These checks use local services or mocks and need no Gemini key.

- **Analysis quotas and identity.** Use Miniflare 5 to verify the migration, concurrent reservations, Firebase token validation, HTTP `429` and retry timing, window rollover, and fail-closed behavior.

  ```sh
  quota_deps=$(mktemp -d)
  npm install --prefix "$quota_deps" --no-save miniflare@5.20261216.0
  node scripts/check-analysis-quota.mjs "$quota_deps/node_modules/miniflare/dist/src/index.js"
  ```

- **Firestore authorization.** With the Firebase CLI and Firestore emulator installed, run `firebase --project demo-syntax emulators:exec --only firestore 'FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 python3 scripts/check-project-rules.py'` from the repository root. The script checks owner operations, cross-user and anonymous denial, field and timestamp validation, and stale-write rejection.
- **Workspace response rendering.** Install Python Playwright and Chromium, start the local preview, and run `python3 scripts/check-workspace-summary.py http://127.0.0.1:8788`. The browser test intercepts analysis requests and checks Hinglish summary rendering, fallback explanations, and the exact proposed fix.

See the [maintenance runbook](docs/MAINTENANCE.md) for release, rollback, and incident procedures.

## Security, privacy, and current limits

- Snippet analysis and Explain selection send the full snippet to Gemini. Explain selection includes the selected offsets. Change explanations send the selected diff group and nearby context, and requests may also include a current diagnostic or follow-up context where applicable. The workspace discloses that Google may use free-tier submissions to improve its products. Use code you are allowed to share and remove secrets before submitting.
- The Gemini key stays in the Worker. The Firebase web configuration returned to the browser is public. Firestore project access is restricted by the owner's UID, and the quota table stores bucket identifiers, counts, and expiration times.
- Drafts and recent analyses use same-tab session storage. Saving a project writes its source to Firestore. The Service Worker caches workspace assets for offline access.
- **Run Code is disabled.** syntaX analyzes source as text. It has no hosted Java or Python execution endpoint. AI responses can be wrong, so review every proposed change before applying it. The editor accepts up to 12,000 characters, and live analysis depends on both syntaX quotas and Gemini availability.
