# syntaX maintenance runbook

The handover baseline is Sites **v76**, built from GitHub application source `8219f4a` via Sites source commit `1709e06`. Check the current live version in Sites before operating. [Production workspace](https://syntax-visual-kit.sharphaven514.chatgpt.site/workspace) · [GitHub repository](https://github.com/Pranjal-Verma-1/syntaX)

## Reproduce and triage a bug

1. Record the release, route, browser, viewport, Java or Python mode, and action. Capture the expected result, actual result, HTTP status, and any retry timing. Remove credentials, source, diagnostics, account identifiers, and private project data from reports.
2. Reproduce with a bundled example or synthetic snippet. Check guest and signed-in behavior separately when identity matters. Use an authorized disposable account or emulator project for write tests.
3. Use the [local preview and test commands](../README.md#tests). Build with `node scripts/build.mjs` and mock the analysis endpoint in Chromium. Use Miniflare for D1 and the Firestore emulator for authorization and stale-write checks. Label mock, emulator, and live results separately.
4. For a regression, add a focused check and document its scope. **Run Code remains disabled.** The app analyzes text, and homepage outputs come from preset examples.

## Environment variable names

| Name | Use |
| --- | --- |
| `GEMINI_API_KEY` | Server-side Worker secret |
| `FIREBASE_API_KEY` | Firebase public web configuration |
| `FIREBASE_AUTH_DOMAIN` | Firebase public web configuration |
| `FIREBASE_PROJECT_ID` | Firebase public web configuration and Worker token validation |
| `FIREBASE_APP_ID` | Firebase public web configuration |
| `FIRESTORE_EMULATOR_HOST` | Local rules test only |

`DB` is the Sites-managed D1 binding in the [hosting manifest](../.openai/hosting.json). Store secrets in the hosting secret manager. Keep values out of Git, artifacts, screenshots, and logs. See [Firestore setup](../FIRESTORE.md).

## Credential rotation

- **Sites Git credential.** Record the scope and expiry if exposed. Use a fresh repository-scoped credential for authorized source operations. Request supported revocation through Sites or support if it remains valid. Pass short-lived credentials through hidden stdin after confirming input echo is off.
- **Sites bypass token.** Obtain explicit approval before rotating because rotation invalidates the old token and can interrupt external automation. Use the Sites token rotation action, verify replacement via redacted metadata checks, and update only authorized consumers through their secret stores. Public access and Firebase sign-in use separate paths.
- **Gemini key.** Revoke a compromised key at Google and replace it in the Sites server secret store. Coordinate activation through an authorized release because Sites applies environment changes on deployment. Have a current rollback plan that does not depend on the revoked credential.
- For any exposure, redact accessible copies through supported controls and request hosted trace removal through support when needed. Give support the trace reference without pasting the credential. Record what was exposed, when it expired or was rotated, and any verification gaps.

## Health and quota checks

- **Public smoke test.** Use ordinary requests to verify Home, Workspace, My Projects, and `/api/auth-config` return `200`. Parse only the expected configuration shape. Use a GET on `/api/analyze` to verify `405` without reaching the provider. Check that execution routes and `/__quota-test` return `404`.
- **Firebase.** Verify the correct Firebase project, Google provider settings, and authorized production domain. Check deployed Firestore rules against [the repository rules](../firestore.rules). Use an authorized disposable project for live save, reopen, and delete checks, then remove it. The emulator covers guest and cross-user denial and stale-write handling.
- **D1.** In Sites, confirm the existing `DB` binding and `analysis_quota` table. Check the schema against the [migration](../drizzle/0000_analysis_quota.sql). Inspect aggregate status where available and avoid exporting bucket identifiers. Preserve existing data and bindings.
- **Quota monitoring.** Track aggregate `429` and `503` responses where available, keeping app quota denials and provider throttling distinct when the response identifies the source. The current fixed windows are 3/minute per guest IP bucket, 6/minute per verified account, 8/minute per shared IP bucket, and 10/minute plus 100/UTC day site-wide. Verify concurrency, `Retry-After`, and fail-closed behavior in Miniflare. Avoid draining production quota to test limits.

## Deploy and roll back safely

1. Record the live version ID, deployment ID, source SHA, access mode, and D1 binding before publishing. Confirm the exact candidate tree and passing checks.
2. Build with the supported Node version and package the Worker entry point, hosting manifest, and migration files. Keep applied migrations immutable and review any new migration for rollback compatibility. Preserve the existing Site ID, audience, and D1 binding.
3. Use the supported Sites save-and-deploy workflow for the existing Site. A GitHub push alone does not release the app. After publication, run the public smoke checks and confirm the D1 binding and schema.
4. If production breaks, redeploy the previously recorded known-good saved Sites version and repeat the smoke checks. A code rollback does not reverse D1 migrations or restore data. If a schema change makes the old Worker incompatible, use a reviewed forward repair or supported recovery plan. Never reset or recreate production D1 during rollback.

## Update dependencies

The production build has no npm dependencies. Review Node, the hosted Firebase SDK imports, Gemini model availability, and test tools separately. Pin test tooling where the README gives a version. Upgrade one boundary at a time, review upstream behavioral and security changes, then repeat the targeted browser, D1, and Firebase checks. See the [architecture guide](ARCHITECTURE.md) for source entry points.

## Release checklist

- [ ] Confirm a clean checkout, reviewed commit, and recorded rollback version.
- [ ] Reproduce the issue with synthetic data and pass focused tests plus the production build.
- [ ] Verify guest access, desktop and mobile navigation, and draft recovery as applicable.
- [ ] Verify credentials and authorization checks without capturing secret values.
- [ ] Verify the existing D1 binding and schema, and review migration compatibility.
- [ ] Confirm Run Code remains disabled and test-only routes are absent.
- [ ] Publish only with authorization and confirm the exact version and live smoke results.
- [ ] Record limitations and rollback readiness. Make a live Gemini request only with explicit authorization.
