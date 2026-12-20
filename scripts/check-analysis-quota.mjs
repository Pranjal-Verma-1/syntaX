import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import worker from "../dist/server/index.js";

// Supply a local Miniflare installation as the first argument.
const { Miniflare } = await import(process.argv[2] ?? "miniflare");
const manifest = JSON.parse(await readFile(new URL("../.openai/hosting.json", import.meta.url)));
const journal = JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json", import.meta.url)));
assert.equal(manifest.d1, "DB");
const mf = new Miniflare({ workers: [{ config: {
  name: "quota-test",
  compatibilityDate: "2026-12-01",
  manifest: { mainModule: "index.js", modules: {
    "index.js": { type: "esm", contents: "export default { fetch() { return new Response(null, { status: 204 }); } };" },
  } },
  env: { [manifest.d1]: { type: "d1", id: "analysis-quota-tests" } },
} }] });
const now = Date.now;
const fetchReal = globalThis.fetch;
const base = Date.UTC(2026, 11, 19, 12, 0, 10);
let time = base;
let upstream = 0;
const project = "test-firebase-project";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-key", alg: "RS256", use: "sig" };
const env = { GEMINI_API_KEY: "test-key-never-return", FIREBASE_PROJECT_ID: project };
const origin = "https://syntax.example";
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");

function token(uid, overrides = {}, key = privateKey) {
  const seconds = Math.floor(time / 1000);
  const encoded = encode({ alg: "RS256", kid: jwk.kid }) + "." + encode({
    aud: project, iss: "https://securetoken.google.com/" + project,
    iat: seconds, auth_time: seconds, exp: seconds + 3600, sub: uid,
    firebase: { sign_in_provider: "google.com" }, ...overrides,
  });
  return encoded + "." + sign("RSA-SHA256", Buffer.from(encoded), key).toString("base64url");
}

function request(ip, bearer, options = {}) {
  return worker.fetch(new Request(origin + "/api/analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json", Origin: origin,
      ...(ip ? { "CF-Connecting-IP": ip } : {}),
      ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
      ...options.headers,
    },
    body: JSON.stringify(options.body ?? { code: "print(1)", action: "explain", codeLanguage: "python" }),
  }), options.env ?? env);
}

async function limits(response, seconds) {
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), String(seconds));
  const body = await response.json();
  assert.equal(body.retryAfterSeconds, seconds);
  assert.match(body.error, /Try again/);
  assert.doesNotMatch(JSON.stringify(body), /test-key-never-return|print\(1\)/);
}

try {
  Date.now = () => time;
  globalThis.fetch = async url => {
    if (url === "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com") {
      return Response.json({ keys: [jwk] }, { headers: { "Cache-Control": "public, max-age=3600" } });
    }
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    upstream++;
    return Response.json({ candidates: [{ finishReason: "STOP", content: {
      parts: [{ text: JSON.stringify({ summary: "Test", explanation: "Prints one.", correction: "" }) }],
    } }] });
  };
  const db = env.DB = await mf.getD1Database(manifest.d1);
  for (const entry of journal.entries) {
    const sql = await readFile(new URL("../drizzle/" + entry.tag + ".sql", import.meta.url), "utf8");
    await db.batch(sql.split("--> statement-breakpoint").map(statement => db.prepare(statement.trim())));
  }

  const guests = await Promise.all(Array.from({ length: 18 }, (_, index) =>
    request("192.0.2.1", null, { headers: { "X-Forwarded-For": "198.51.100." + index } })));
  assert.equal(guests.filter(response => response.ok).length, 3);
  for (const response of guests.filter(response => !response.ok)) await limits(response, 50);
  assert.equal(upstream, 3);

  const account = token("account-1");
  const signed = await Promise.all(Array.from({ length: 14 }, (_, index) => request("198.51.100." + index, account)));
  assert.equal(signed.filter(response => response.ok).length, 6);
  for (const response of signed.filter(response => !response.ok)) await limits(response, 50);
  assert.equal(upstream, 9);
  for (const invalid of [token("a", {}, otherKey), token("a", { aud: "wrong-project" }),
    token("a", { exp: 1 }), token("a", { firebase: { sign_in_provider: "anonymous" } }), "malformed"]) {
    assert.equal((await request("203.0.113.1", invalid)).status, 401);
  }
  assert.equal(upstream, 9);
  assert.equal((await request("203.0.113.1")).status, 200);
  await limits(await request("203.0.113.2"), 50);

  time += 60_000;
  const sharedIp = await Promise.all(Array.from({ length: 12 }, (_, index) =>
    request("2001:db8::" + (index + 1).toString(16), token("shared-" + index))));
  assert.equal(sharedIp.filter(response => response.ok).length, 8);
  for (const response of sharedIp.filter(response => !response.ok)) await limits(response, 50);
  assert.equal(upstream, 18);
  assert.equal((await request("2001:db8:0:1::1")).status, 200);

  // Leave one global daily slot, then race distinct IPs through it.
  const dayEnd = base / 1000 - (base / 1000) % 86400 + 86400;
  await db.prepare("UPDATE analysis_quota SET hits = 99 WHERE bucket = 'global-day'").run();
  time += 60_000;
  const global = await Promise.all(Array.from({ length: 12 }, (_, index) => request("192.0.2." + (index + 10))));
  assert.equal(global.filter(response => response.ok).length, 1);
  for (const response of global.filter(response => !response.ok)) await limits(response, dayEnd - time / 1000);
  assert.equal(upstream, 20);
  assert.equal((await db.prepare("SELECT hits FROM analysis_quota WHERE bucket = 'global-day'").first()).hits, 100);

  assert.equal((await request("192.0.2.2", null, { env: { ...env, DB: undefined } })).status, 503);
  assert.equal((await request("192.0.2.2", null, { env: { ...env, DB: { prepare() { throw Error("offline"); } } } })).status, 503);
  assert.equal(upstream, 20);
  time = dayEnd * 1000;
  assert.equal((await request("192.0.2.2")).status, 200);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM analysis_quota WHERE expires_at <= ?")
    .bind(dayEnd).first()).n, 0);
  console.log("D1 migration and binding, concurrent guest/account/IP/global quotas, 429 retry, Firebase identity, rollover and fail-closed checks passed.");
} finally {
  Date.now = now;
  globalThis.fetch = fetchReal;
  await mf.dispose();
}
