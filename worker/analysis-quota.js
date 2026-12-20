const minute = 60;
const day = 86400;
const firebaseKeysUrl = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let firebaseKeys;
let firebaseKeysExpire = 0;

// Materialize the admission decision before any counter changes. The entire
// statement commits atomically on the D1 primary, even across Worker isolates.
const reserveQuota = `
WITH limits AS MATERIALIZED (
  SELECT json_extract(value, '$[0]') AS bucket,
         json_extract(value, '$[1]') AS expires_at,
         json_extract(value, '$[2]') AS max_hits
  FROM json_each(?1)
), denied AS MATERIALIZED (
  SELECT 1 FROM limits JOIN analysis_quota USING (bucket, expires_at)
  WHERE hits >= max_hits LIMIT 1
)
INSERT INTO analysis_quota (bucket, expires_at, hits)
SELECT bucket, expires_at, 1 FROM limits WHERE NOT EXISTS (SELECT 1 FROM denied)
ON CONFLICT (bucket, expires_at) DO UPDATE SET hits = hits + 1`;

const blockedWindow = `
SELECT MAX(q.expires_at) AS retry_at
FROM json_each(?1) AS l JOIN analysis_quota AS q
ON q.bucket = json_extract(l.value, '$[0]') AND q.expires_at = json_extract(l.value, '$[1]')
WHERE q.hits >= json_extract(l.value, '$[2]')`;

function decodeTokenPart(part) {
  return Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
}

async function signingKeys(signal) {
  if (!firebaseKeys || Date.now() >= firebaseKeysExpire) {
    const response = await fetch(firebaseKeysUrl, { signal });
    if (!response.ok) throw new Error("Firebase keys unavailable");
    const { keys } = await response.json();
    if (!Array.isArray(keys) || !keys.length) throw new Error("Firebase keys unavailable");
    const maxAge = Number(response.headers.get("Cache-Control")?.match(/\bmax-age=(\d+)/i)?.[1] ?? 0);
    firebaseKeys = keys;
    firebaseKeysExpire = Date.now() + Math.min(maxAge, 3600) * 1000;
  }
  return firebaseKeys;
}

// Use only signed Firebase ID tokens for account quotas. Guests have no bearer.
async function verifyAnalysisIdentity(token, project, signal) {
  if (!project || token.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const [headerPart, payloadPart, signaturePart] = token.split(".");
  const decoder = new TextDecoder();
  let header, payload, signature;
  try {
    header = JSON.parse(decoder.decode(decodeTokenPart(headerPart)));
    payload = JSON.parse(decoder.decode(decodeTokenPart(payloadPart)));
    signature = decodeTokenPart(signaturePart);
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (header?.alg !== "RS256" || typeof header.kid !== "string" ||
      payload?.aud !== project || payload.iss !== "https://securetoken.google.com/" + project ||
      typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128 ||
      !Number.isInteger(payload.exp) || payload.exp <= now ||
      !Number.isInteger(payload.iat) || payload.iat > now ||
      !Number.isInteger(payload.auth_time) || payload.auth_time > now ||
      payload.firebase?.sign_in_provider === "anonymous") return null;
  const jwk = (await signingKeys(signal)).find(key => key.kid === header.kid);
  if (!jwk) return null;
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
  const valid = await crypto.subtle.verify(algorithm, key, signature, new TextEncoder().encode(headerPart + "." + payloadPart));
  return valid ? payload.sub : null;
}

async function quotaBucket(kind, value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(kind + ":" + value));
  return kind + ":" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function analysisIp(request) {
  // Cloudflare supplies this header at ingress. Never accept X-Forwarded-For.
  const ip = request.headers.get("CF-Connecting-IP")?.trim();
  if (!ip || !/^[\da-f:.]{3,45}$/i.test(ip)) return "unknown";
  if (!ip.includes(":")) return ip;
  try {
    const canonical = new URL("http://[" + ip + "]").hostname.slice(1, -1);
    const [start, end] = canonical.split("::");
    const left = start ? start.split(":") : [];
    const right = end ? end.split(":") : [];
    const parts = end === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
    // Group IPv6 privacy addresses within a /64.
    return parts.slice(0, 4).join(":") + "::/64";
  } catch {
    return "unknown";
  }
}

async function checkAnalysisQuota(request, env) {
  if (!env.DB) throw new Error("Quota storage unavailable");
  const auth = request.headers.get("Authorization");
  const uid = auth?.startsWith("Bearer ")
    ? await verifyAnalysisIdentity(auth.slice(7), env.FIREBASE_PROJECT_ID?.trim(), request.signal)
    : null;
  if (auth && !uid) return { status: 401, error: "Your sign-in expired. Refresh the workspace or sign out to continue as a guest." };
  if (request.signal.aborted) return { status: 499, error: "Analysis stopped." };
  const now = Math.floor(Date.now() / 1000);
  const minuteEnd = now - (now % minute) + minute;
  const dayEnd = now - (now % day) + day;
  const ip = await quotaBucket("ip", analysisIp(request));
  const limits = [
    [ip, minuteEnd, 8],
    ["global-minute", minuteEnd, 10],
    ["global-day", dayEnd, 100],
    uid ? [await quotaBucket("account", uid), minuteEnd, 6] : ["guest-" + ip, minuteEnd, 3],
  ];
  const args = JSON.stringify(limits);
  const reservation = await env.DB.prepare(reserveQuota).bind(args).run();
  if (!reservation.success) throw new Error("Quota reservation failed");
  if (reservation.meta.changes === limits.length) {
    // Bound retained identifiers without allocating rows for denied requests.
    return { cleanup: () => env.DB.prepare("DELETE FROM analysis_quota WHERE expires_at <= ?").bind(now).run() };
  }
  if (reservation.meta.changes !== 0) throw new Error("Incomplete quota reservation");
  // A stale replica could miss a rejection. Use a primary session when offered.
  const db = env.DB.withSession?.("first-primary") ?? env.DB;
  const retryAt = await db.prepare(blockedWindow).bind(args).first("retry_at");
  const retryAfterSeconds = Math.max(1, (retryAt ?? minuteEnd) - Math.floor(Date.now() / 1000));
  return { status: 429, error: "syntaX is limiting analysis requests. Try again when Retry is available.", retryAfterSeconds };
}
