const enc = new TextEncoder();
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
function detectReplyLanguage(message, requested = "auto") {
  const value = String(message || "").normalize("NFC");
  const explicitTargets = [...value.matchAll(/\b(?:in|into|reply(?:\s+in)?|answer(?:\s+in)?|write(?:\s+in)?|speak(?:\s+in)?|respond(?:\s+in)?)\s+(roman\s+urdu|urdu|hindi|arabic|english)\b|\b(roman\s+urdu|urdu|hindi|arabic|english)\s+(?:mein|me|in)\b/giu)];
  if (explicitTargets.length) {
    const target = (explicitTargets[explicitTargets.length - 1][1] || explicitTargets[explicitTargets.length - 1][2]).toLowerCase();
    if (/roman\s*urdu/.test(target)) return "Roman Urdu";
    return target[0].toUpperCase() + target.slice(1);
  }
  const preference = String(requested || "auto").trim().toLowerCase();
  if (preference && preference !== "auto") {
    if (/roman\s*urdu/.test(preference)) return "Roman Urdu";
    if (/urdu/.test(preference)) return "Urdu";
    if (/hindi/.test(preference)) return "Hindi";
    if (/arabic/.test(preference)) return "Arabic";
    if (/english/.test(preference)) return "English";
    return String(requested).trim().slice(0, 40);
  }
  if (/[ऀ-ॿ]/u.test(value)) return "Hindi";
  if (/[؀-ۿݐ-ݿ]/u.test(value)) return /[ٹڈڑںھہےچژگپۀہۂے]/u.test(value) ? "Urdu" : "Arabic";
  const markers = value.toLowerCase().match(/\b(?:main|mein|mujhe|mujhay|mujh|aap|ap|tum|kya|kia|kyun|kaise|kaisay|hai|hain|hoon|hun|nahi|nahin|haan|han|acha|achha|theek|karna|krna|karo|raha|rahi|rahe|mera|meri|mere|apka|aapka|ka|ki|ke|ko|se|liye|aur|batao|samjhao|masla|madad|shukriya|zaroor|chahiye|sakta|sakti|gaya|gayi)\b/gu) || [];
  return markers.length >= 2 ? "Roman Urdu" : "English";
}
function responseQualityIssues(reply, language) {
  const value = String(reply || "").trim(), issues = [];
  const devanagari = /[ऀ-ॿ]/u.test(value);
  const arabicLetters = (value.match(/[؀-ۿݐ-ݿ]/g) || []).length;
  const latinLetters = (value.match(/[A-Za-z]/g) || []).length;
  if (language === "Urdu" && (devanagari || (value.length > 24 && arabicLetters < 3 && latinLetters > 8))) issues.push("wrong Urdu script");
  if (language === "Roman Urdu" && (devanagari || arabicLetters > 0)) issues.push("wrong Roman Urdu script");
  if (language === "Hindi" && !devanagari && value.length > 20) issues.push("Hindi script mismatch");
  if (language === "Arabic" && arabicLetters === 0 && value.length > 20) issues.push("Arabic script mismatch");
  if (/([\p{L}\p{N}]+(?:\s+[\p{L}\p{N}]+){1,8})\s+\1/iu.test(value)) issues.push("repeated phrase");
  const words = value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const counts = new Map(); words.forEach(word => counts.set(word, (counts.get(word) || 0) + 1));
  if ([...counts.values()].some(count => count >= 5 && words.length >= 10)) issues.push("excessive repeated word");
  const sentences = value.split(/[.!?؟۔\n]+/u).map(part => part.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()).filter(part => part.length >= 18);
  const sentenceCounts = new Map(); sentences.forEach(sentence => sentenceCounts.set(sentence, (sentenceCounts.get(sentence) || 0) + 1));
  if ([...sentenceCounts.values()].some(count => count >= 2)) issues.push("duplicated sentence");
  if (value.length > 100 && /(?:\b[a-z]{1,3}\s+){2,}[a-z]{1,5}[?!.]?$/i.test(value)) issues.push("broken trailing fragment");
  return issues;
}
function extractAssistantText(result) {
  const choice = value => value?.choices?.[0]?.message?.content ?? value?.choices?.[0]?.text ?? value?.output?.[0]?.content ?? value?.output_text;
  const candidates = [result?.response, result?.result?.response, result?.text, result?.result?.text, choice(result), choice(result?.result), result?.result?.output_text];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    if (Array.isArray(candidate)) {
      const text = candidate.map(part => typeof part === "string" ? part : (part?.text || part?.content || "")).filter(Boolean).join("");
      if (text.trim()) return text.trim();
    }
    if (candidate && typeof candidate === "object" && typeof candidate.text === "string" && candidate.text.trim()) return candidate.text.trim();
  }
  return "";
}
const hex = (bytes) => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (value) => hex(await crypto.subtle.digest("SHA-256", enc.encode(value)));
const randomHex = (n = 32) => { const b = new Uint8Array(n); crypto.getRandomValues(b); return hex(b); };
const safeEqual = (a, b) => { if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
async function passwordHash(password, saltHex) {
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map(x => parseInt(x, 16)));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256));
}
function cookieValue(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const item = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
function setCookie(token) { return "__Host-shamsoft_exec=" + encodeURIComponent(token) + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000"; }
function clearCookie() { return "__Host-shamsoft_exec=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"; }
async function getUser(request, env) {
  const token = cookieValue(request, "__Host-shamsoft_exec");
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.EXEC_DB.prepare("SELECT u.id,u.email,u.role,u.display_name,s.expires_at FROM sessions s JOIN app_users u ON u.id=s.user_id WHERE s.id_hash=?1").bind(hash).first();
  if (!row || row.expires_at < Math.floor(Date.now() / 1000)) {
    if (row) await env.EXEC_DB.prepare("DELETE FROM sessions WHERE id_hash=?1").bind(hash).run();
    return null;
  }
  return { id: row.id, email: row.email, role: row.role, display_name: row.display_name || "" };
}
async function bodyJson(request, maxLength = 20000) {
  const raw = await request.text();
  if (raw.length > maxLength) throw new Error("Request too large");
  return raw ? JSON.parse(raw) : {};
}

function base64Url(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function sendPushToUser(env, userId, title, body) {
  if (!env.FCM_PROJECT_ID || !env.FCM_CLIENT_EMAIL || !env.FCM_PRIVATE_KEY) return;
  try {
    const devices = await env.EXEC_DB.prepare("SELECT token FROM push_devices WHERE user_id=?1").bind(userId).all();
    const tokens = (devices.results || []).map(row => row.token).filter(Boolean);
    if (!tokens.length) return;
    const now = Math.floor(Date.now() / 1000);
    const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64Url(JSON.stringify({ iss: env.FCM_CLIENT_EMAIL, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
    const unsigned = header + "." + claims;
    const pem = String(env.FCM_PRIVATE_KEY).replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
    const keyBytes = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
    const assertion = unsigned + "." + base64Url(new Uint8Array(signature));
    const authResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
    });
    if (!authResponse.ok) throw new Error("FCM OAuth token request failed: " + authResponse.status);
    const auth = await authResponse.json();
    for (const token of tokens) {
      const response = await fetch("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(env.FCM_PROJECT_ID) + "/messages:send", {
        method: "POST",
        headers: { authorization: "Bearer " + auth.access_token, "content-type": "application/json" },
        body: JSON.stringify({ message: { token, notification: { title: String(title).slice(0, 80), body: String(body).slice(0, 220) }, android: { priority: "high", notification: { channel_id: "shamsoft-ai-updates", sound: "default" } } } })
      });
      if (response.status === 404 || response.status === 400) {
        await env.EXEC_DB.prepare("DELETE FROM push_devices WHERE token=?1").bind(token).run();
      } else if (!response.ok) {
        console.warn("FCM send failed", response.status, (await response.text()).slice(0, 300));
      }
    }
  } catch (error) {
    console.error("FCM delivery unavailable", String(error?.message || error));
  }
}
async function activity(env, userId, event, metadata = null) {
  await env.EXEC_DB.prepare("INSERT INTO activity_log(id,user_id,event,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5)")
    .bind(crypto.randomUUID(), userId, event, metadata ? JSON.stringify(metadata) : null, new Date().toISOString()).run();
}
async function createSession(env, userId) {
  const token = randomHex(32), hash = await sha256(token), now = Math.floor(Date.now() / 1000);
  await env.EXEC_DB.prepare("INSERT INTO sessions(id_hash,user_id,expires_at,created_at) VALUES(?1,?2,?3,?4)")
    .bind(hash, userId, now + 2592000, new Date().toISOString()).run();
  return token;
}
let qfCachedToken = null, qfTokenExpiresAt = 0, qfTokenPromise = null;
async function qfApi(env, apiPath) {
  if (!env.QF_CLIENT_ID || !env.QF_CLIENT_SECRET) throw new Error("Quran Foundation credentials are not configured");
  const envName = env.QF_ENV === "prelive" ? "prelive" : "production";
  const authBase = envName === "prelive" ? "https://prelive-oauth2.quran.foundation" : "https://oauth2.quran.foundation";
  const apiBase = envName === "prelive" ? "https://apis-prelive.quran.foundation" : "https://apis.quran.foundation";
  const scopes = "search content.quran.read content.translations.read content.tafsirs.read content.metadata.read content.audio.read";
  const getToken = async (force = false) => {
    if (force) { qfCachedToken = null; qfTokenExpiresAt = 0; }
    if (!qfCachedToken || Date.now() >= qfTokenExpiresAt - 30000) {
      if (!qfTokenPromise) qfTokenPromise = (async () => {
        const basic = btoa(String(env.QF_CLIENT_ID) + ":" + String(env.QF_CLIENT_SECRET));
        const tokenResponse = await fetch(authBase + "/oauth2/token", {
          method: "POST",
          headers: { Authorization: "Basic " + basic, "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "ShamSoftAI/1.0" },
          body: new URLSearchParams({ grant_type: "client_credentials", scope: scopes }),
          signal: AbortSignal.timeout(8000)
        });
        if (!tokenResponse.ok) {
          const detail = await tokenResponse.text();
          throw new Error("Quran Foundation OAuth HTTP " + tokenResponse.status + ": " + detail.slice(0, 240));
        }
        const tokenData = await tokenResponse.json();
        if (!tokenData.access_token) throw new Error("Quran Foundation did not return an access token");
        qfCachedToken = tokenData.access_token;
        qfTokenExpiresAt = Date.now() + Number(tokenData.expires_in || 3600) * 1000;
        return qfCachedToken;
      })().finally(() => { qfTokenPromise = null; });
      await qfTokenPromise;
    }
    return qfCachedToken;
  };
  const call = async (retry) => {
    const token = await getToken(retry);
    const response = await fetch(apiBase + apiPath, {
      headers: { "x-auth-token": token, "x-client-id": String(env.QF_CLIENT_ID), "Accept": "application/json", "User-Agent": "ShamSoftAI/1.0" },
      signal: AbortSignal.timeout(8000)
    });
    if (response.status === 401 && !retry) return call(true);
    if (!response.ok) {
      const detail = await response.text();
      throw new Error("Quran Foundation API HTTP " + response.status + ": " + detail.slice(0, 240));
    }
    return response.json();
  };
  return call(false);
}

function extractQuranReferences(text) {
  const refs = new Set();
  const pattern = /(?:\b(?:surah|surat|ayah|ayat|verse)\s*)?(\d{1,3})\s*[:/]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/gi;
  for (const match of String(text || "").matchAll(pattern)) {
    const surah = Number(match[1]), first = Number(match[2]), last = Number(match[3] || match[2]);
    if (surah < 1 || surah > 114 || first < 1 || last < first || last - first > 7) continue;
    for (let ayah = first; ayah <= last && refs.size < 8; ayah++) refs.add(surah + ":" + ayah);
    if (refs.size >= 8) break;
  }
  return [...refs];
}
async function runAiWithTimeout(ai, model, input, timeoutMs = 20000) {
  let timer;
  try {
    return await Promise.race([
      ai.run(model, input),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("AI service timed out after " + Math.round(timeoutMs / 1000) + " seconds. Please retry.")), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function getVerifiedQuranRecitations(env, reply) {
  const references = extractQuranReferences(reply);
  if (!references.length || !env.QF_CLIENT_ID || !env.QF_CLIENT_SECRET) return [];
  try {
    const catalogs = await qfResources(env);
    const recitations = catalogs.recitations?.recitations || [];
    const normalize = value => String(value || "").normalize("NFKD").toLowerCase().replace(/[’‘']/g, "'").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
    const reciter = recitations.find(item => /yasser al dosari|yasser aldosari|yasir al dosari|yasir aldosari/.test(normalize((item.reciter_name || "") + " " + (item.translated_name?.name || ""))));
    if (!reciter?.id) { console.warn("Configured Quran reciter Yasser Al-Dosari was not found in Quran Foundation catalogue"); return []; }
    const audioItems = await Promise.all(references.map(async reference => {
      try {
        const params = new URLSearchParams({ audio: String(reciter.id), fields: "text_uthmani,chapter_id,verse_number" });
        const data = await qfApi(env, "/content/api/v4/verses/by_key/" + encodeURIComponent(reference) + "?" + params.toString());
        const rawUrl = data?.verse?.audio?.url;
        if (!rawUrl) return null;
        const audioUrl = /^https:\/\//i.test(rawUrl) ? rawUrl : "https://verses.quran.foundation/" + String(rawUrl).replace(/^\/+/, "");
        const parsed = new URL(audioUrl);
        if (parsed.protocol !== "https:" || !/(^|\.)quran\.foundation$/i.test(parsed.hostname)) return null;
        return { reference, reciter: "Sheikh Yasser Al-Dosari", audio_url: parsed.toString() };
      } catch (error) { console.warn("Quran recitation unavailable for " + reference, String(error?.message || error)); return null; }
    }));
    return audioItems.filter(Boolean);
  } catch (error) {
    console.warn("Verified Quran recitation lookup unavailable", String(error?.message || error));
    return [];
  }
}

let qfResourceCatalogCache = null, qfResourceCatalogExpiresAt = 0, qfResourceCatalogPromise = null;
async function qfResources(env) {
  if (qfResourceCatalogCache && Date.now() < qfResourceCatalogExpiresAt) return qfResourceCatalogCache;
  if (!qfResourceCatalogPromise) qfResourceCatalogPromise = Promise.all([
    qfApi(env, "/content/api/v4/resources/translations?language=ur"),
    qfApi(env, "/content/api/v4/resources/tafsirs?language=ur"),
    qfApi(env, "/content/api/v4/resources/recitations?language=en")
  ]).then(([translations, tafsirs, recitations]) => {
    qfResourceCatalogCache = { translations, tafsirs, recitations };
    qfResourceCatalogExpiresAt = Date.now() + 6 * 60 * 60 * 1000;
    return qfResourceCatalogCache;
  }).finally(() => { qfResourceCatalogPromise = null; });
  return qfResourceCatalogPromise;
}
export async function onRequest({ request, env, waitUntil }) {
  const url = new URL(request.url), path = url.pathname.replace(/^\/api\/?/, "").replace(/\/$/, "");
  const method = request.method.toUpperCase();
  if (method === "OPTIONS") return new Response(null, { status: 204, headers: { "Allow": "GET,POST,PATCH,DELETE,OPTIONS" } });
  if (!["GET", "POST", "PATCH", "DELETE"].includes(method)) return json({ error: "Method not allowed" }, 405);
  if (["POST", "PATCH", "DELETE"].includes(method)) {
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return json({ error: "Origin rejected" }, 403);
  }
  let failureStage = "request_validation";
  const requestId = (request.headers.get("x-request-id") || crypto.randomUUID()).replace(/[^a-zA-Z0-9-]/g, "").slice(0, 80);
  if (path === "assistant" || path === "conversations") console.info("ShamSoft request received", { requestId, path, method });
  try {
    if (path === "status" && method === "GET") {
      const row = await env.EXEC_DB.prepare("SELECT COUNT(*) AS n FROM app_users").first();
      return json({ configured: Number(row?.n || 0) > 0 });
    }
    if (path === "setup" && method === "POST") {
      const input = await bodyJson(request);
      const email = String(input.email || "").trim().toLowerCase();
      const password = String(input.password || "");
      const bootstrap = String(input.bootstrap || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 200 || bootstrap.length < 20) return json({ error: "Enter a valid email, a password of at least 12 characters, and the setup code." }, 400);
      failureStage = "database_check";
      const count = await env.EXEC_DB.prepare("SELECT COUNT(*) AS n FROM app_users").first();
      if (Number(count?.n || 0) > 0) return json({ error: "Initial setup has already been completed." }, 409);
      failureStage = "bootstrap_validation";
      const setting = await env.EXEC_DB.prepare("SELECT value FROM app_settings WHERE key='bootstrap_hash'").first();
      if (!setting || !safeEqual(await sha256(bootstrap), setting.value)) return json({ error: "Setup code is invalid." }, 403);
      failureStage = "password_hashing";
      const id = crypto.randomUUID(), salt = randomHex(16), hash = await passwordHash(password, salt), now = new Date().toISOString();
      failureStage = "owner_database_commit";
      await env.EXEC_DB.batch([
        env.EXEC_DB.prepare("INSERT INTO app_users(id,email,password_salt,password_hash,role,created_at) VALUES(?1,?2,?3,?4,'owner',?5)").bind(id,email,salt,hash,now),
        env.EXEC_DB.prepare("DELETE FROM app_settings WHERE key='bootstrap_hash'"),
        env.EXEC_DB.prepare("INSERT INTO activity_log(id,user_id,event,metadata_json,created_at) VALUES(?1,?2,'Owner account created',NULL,?3)").bind(crypto.randomUUID(),id,now)
      ]);
      failureStage = "session_creation";
      const token = await createSession(env, id);
      return json({ ok: true, user: { id, email, role: "owner" } }, 201, { "set-cookie": setCookie(token) });
    }
    if (path === "register" && method === "POST") {
      const input = await bodyJson(request);
      const email = String(input.email || "").trim().toLowerCase();
      const password = String(input.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 200) {
        return json({ error: "Enter a valid email and a password of at least 12 characters." }, 400);
      }
      failureStage = "account_registration";
      const existing = await env.EXEC_DB.prepare("SELECT id FROM app_users WHERE email=?1").bind(email).first();
      if (existing) return json({ error: "An account with this email already exists. Please sign in." }, 409);
      const id = crypto.randomUUID(), salt = randomHex(16), hash = await passwordHash(password, salt), now = new Date().toISOString();
      try {
        await env.EXEC_DB.prepare("INSERT INTO app_users(id,email,password_salt,password_hash,role,created_at) VALUES(?1,?2,?3,?4,'viewer',?5)")
          .bind(id,email,salt,hash,now).run();
      } catch (error) {
        if (/unique|constraint/i.test(String(error?.message || error))) return json({ error: "An account with this email already exists. Please sign in." }, 409);
        throw error;
      }
      await activity(env,id,"Workspace account created");
      const token = await createSession(env,id);
      return json({ ok:true, user:{id,email,role:"member"} },201,{ "set-cookie": setCookie(token) });
    }
    if (path === "login" && method === "POST") {
      const input = await bodyJson(request);
      const email = String(input.email || "").trim().toLowerCase(), password = String(input.password || "");
      const ipHash = await sha256(request.headers.get("CF-Connecting-IP") || "unknown");
      const now = Math.floor(Date.now() / 1000);
      const attempt = await env.EXEC_DB.prepare("SELECT attempts,window_start FROM auth_attempts WHERE ip_hash=?1").bind(ipHash).first();
      if (attempt && now - attempt.window_start < 900 && attempt.attempts >= 10) return json({ error: "Too many login attempts. Try again in 15 minutes." }, 429);
      const user = await env.EXEC_DB.prepare("SELECT id,email,role,password_salt,password_hash FROM app_users WHERE email=?1").bind(email).first();
      const candidate = user ? await passwordHash(password, user.password_salt) : await sha256("invalid-user-" + password);
      if (!user || !safeEqual(candidate, user.password_hash)) {
        if (!attempt || now - attempt.window_start >= 900) await env.EXEC_DB.prepare("INSERT OR REPLACE INTO auth_attempts(ip_hash,attempts,window_start) VALUES(?1,1,?2)").bind(ipHash,now).run();
        else await env.EXEC_DB.prepare("UPDATE auth_attempts SET attempts=attempts+1 WHERE ip_hash=?1").bind(ipHash).run();
        return json({ error: "Email or password is incorrect." }, 401);
      }
      await env.EXEC_DB.prepare("DELETE FROM auth_attempts WHERE ip_hash=?1").bind(ipHash).run();
      const token = await createSession(env, user.id);
      await activity(env, user.id, "Signed in");
      return json({ ok: true, user: { id: user.id, email: user.email, role: user.role } }, 200, { "set-cookie": setCookie(token) });
    }
    if (path === "logout" && method === "POST") {
      const token = cookieValue(request, "__Host-shamsoft_exec");
      if (token) await env.EXEC_DB.prepare("DELETE FROM sessions WHERE id_hash=?1").bind(await sha256(token)).run();
      return json({ ok: true }, 200, { "set-cookie": clearCookie() });
    }
    const user = await getUser(request, env);
    if (!user) return json({ error: "Authentication required." }, 401);
    if (path === "dots" && method === "GET") {
      await env.EXEC_DB.batch([
        env.EXEC_DB.prepare("CREATE TABLE IF NOT EXISTS dot_profiles (user_id TEXT PRIMARY KEY, instructions TEXT NOT NULL DEFAULT '', proactive_enabled INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)"),
        env.EXEC_DB.prepare("CREATE TABLE IF NOT EXISTS dot_responsibilities (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', cadence TEXT NOT NULL DEFAULT 'once', run_at TEXT, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_run_at TEXT)"),
        env.EXEC_DB.prepare("CREATE INDEX IF NOT EXISTS idx_dot_responsibilities_user ON dot_responsibilities(user_id, updated_at DESC)"),
        env.EXEC_DB.prepare("CREATE TABLE IF NOT EXISTS dot_notes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL)")
      ]);
      const [profile, responsibilities, notes, activityRows] = await Promise.all([
        env.EXEC_DB.prepare("SELECT instructions,proactive_enabled,updated_at FROM dot_profiles WHERE user_id=?1").bind(user.id).first(),
        env.EXEC_DB.prepare("SELECT id,title,description,cadence,run_at,status,created_at,updated_at,last_run_at FROM dot_responsibilities WHERE user_id=?1 ORDER BY updated_at DESC LIMIT 100").bind(user.id).all(),
        env.EXEC_DB.prepare("SELECT id,note,created_at FROM dot_notes WHERE user_id=?1 ORDER BY created_at DESC LIMIT 100").bind(user.id).all(),
        env.EXEC_DB.prepare("SELECT event,metadata_json,created_at FROM activity_log WHERE user_id=?1 AND event LIKE 'Dot:%' ORDER BY created_at DESC LIMIT 30").bind(user.id).all()
      ]);
      return json({profile:profile||{instructions:"",proactive_enabled:0},responsibilities:responsibilities.results||[],notes:notes.results||[],activity:activityRows.results||[]});
    }
    if (path === "dots/profile" && method === "POST") {
      await env.EXEC_DB.prepare("CREATE TABLE IF NOT EXISTS dot_profiles (user_id TEXT PRIMARY KEY, instructions TEXT NOT NULL DEFAULT '', proactive_enabled INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)").run();
      const input=await bodyJson(request), now=new Date().toISOString();
      const instructions=String(input.instructions||"").slice(0,6000), proactive=input.proactive_enabled?1:0;
      await env.EXEC_DB.prepare("INSERT INTO dot_profiles(user_id,instructions,proactive_enabled,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(user_id) DO UPDATE SET instructions=excluded.instructions,proactive_enabled=excluded.proactive_enabled,updated_at=excluded.updated_at").bind(user.id,instructions,proactive,now).run();
      await activity(env,user.id,"Dot: Instructions updated",{});
      return json({ok:true});
    }
    if (path === "dots/responsibilities" && method === "POST") {
      await env.EXEC_DB.prepare("CREATE TABLE IF NOT EXISTS dot_responsibilities (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', cadence TEXT NOT NULL DEFAULT 'once', run_at TEXT, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_run_at TEXT)").run();
      const input=await bodyJson(request), title=String(input.title||"").trim();
      if(!title||title.length>180)return json({error:"Enter a responsibility title (maximum 180 characters)."},400);
      const cadence=["once","daily","weekly"].includes(input.cadence)?input.cadence:"once";
      const runAt=input.run_at?String(input.run_at).slice(0,40):null;
      const id=crypto.randomUUID(),now=new Date().toISOString();
      await env.EXEC_DB.prepare("INSERT INTO dot_responsibilities(id,user_id,title,description,cadence,run_at,status,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,'active',?7,?7)").bind(id,user.id,title,String(input.description||"").slice(0,3000),cadence,runAt,now).run();
      await activity(env,user.id,"Dot: Responsibility created",{title});
      return json({responsibility:{id,title,description:String(input.description||""),cadence,run_at:runAt,status:"active",created_at:now,updated_at:now}},201);
    }
    const dotItem=path.match(/^dots\/responsibilities\/([a-f0-9-]+)$/i);
    if(dotItem&&method==="PATCH"){
      const input=await bodyJson(request), status=["active","paused","done"].includes(input.status)?input.status:null;
      if(!status)return json({error:"Invalid responsibility status."},400);
      const result=await env.EXEC_DB.prepare("UPDATE dot_responsibilities SET status=?1,updated_at=?2 WHERE id=?3 AND user_id=?4").bind(status,new Date().toISOString(),dotItem[1],user.id).run();
      return json({ok:!!result.meta?.changes});
    }
    if(dotItem&&method==="DELETE"){
      const result=await env.EXEC_DB.prepare("DELETE FROM dot_responsibilities WHERE id=?1 AND user_id=?2").bind(dotItem[1],user.id).run();
      return json({ok:!!result.meta?.changes});
    }
    if(path==="dots/run"&&method==="POST"){
      const input=await bodyJson(request), id=String(input.id||"");
      const item=await env.EXEC_DB.prepare("SELECT id,title,description,cadence,run_at FROM dot_responsibilities WHERE id=?1 AND user_id=?2 AND status='active'").bind(id,user.id).first();
      if(!item)return json({error:"Active responsibility not found."},404);
      const now=new Date().toISOString();
      await env.EXEC_DB.prepare("UPDATE dot_responsibilities SET last_run_at=?1,updated_at=?1 WHERE id=?2 AND user_id=?3").bind(now,id,user.id).run();
      await activity(env,user.id,"Dot: Responsibility run started",{title:item.title});
      const [profile,notes]=await Promise.all([
        env.EXEC_DB.prepare("SELECT instructions FROM dot_profiles WHERE user_id=?1").bind(user.id).first(),
        env.EXEC_DB.prepare("SELECT note FROM dot_notes WHERE user_id=?1 ORDER BY created_at DESC LIMIT 30").bind(user.id).all()
      ]);
      return json({ok:true,title:item.title,description:item.description,instructions:profile?.instructions||"",memories:(notes.results||[]).map(x=>x.note),cadence:item.cadence});
    }
    if(path==="dots/notes"&&method==="POST"){
      await env.EXEC_DB.prepare("CREATE TABLE IF NOT EXISTS dot_notes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL)").run();
      const input=await bodyJson(request),note=String(input.note||"").trim();
      if(!note||note.length>4000)return json({error:"Note must contain 1–4000 characters."},400);
      const id=crypto.randomUUID(),now=new Date().toISOString();
      await env.EXEC_DB.prepare("INSERT INTO dot_notes(id,user_id,note,created_at) VALUES(?1,?2,?3,?4)").bind(id,user.id,note,now).run();
      await activity(env,user.id,"Dot: Memory note saved",{});
      return json({id,note,created_at:now},201);
    }
    const dotNote=path.match(/^dots\/notes\/([a-f0-9-]+)$/i);
    if(dotNote&&method==="DELETE"){
      const result=await env.EXEC_DB.prepare("DELETE FROM dot_notes WHERE id=?1 AND user_id=?2").bind(dotNote[1],user.id).run();
      return json({ok:!!result.meta?.changes});
    }
    if (path === "assistant/transcribe" && method === "POST") {
      if (!env.AI || typeof env.AI.run !== "function") return json({error:"Speech recognition is temporarily unavailable."},503);
      const input = await bodyJson(request, 12000000);
      const dataUrl = String(input.audio_data_url || "");
      const comma = dataUrl.indexOf(",");
      const header = comma > 0 ? dataUrl.slice(0, comma) : "";
      const audio = comma > 0 ? dataUrl.slice(comma + 1) : "";
      if (!/^data:audio\/[a-z0-9.+-]+(?:;[^,]*)*;base64$/i.test(header) || !/^[A-Za-z0-9+/=]+$/.test(audio) || audio.length > 11000000) {
        return json({error:"Valid audio recording required (maximum 8 MB)."},400);
      }
      failureStage = "assistant_speech_transcription";
      const result = await runAiWithTimeout(env.AI, "@cf/openai/whisper-large-v3-turbo", {
        audio,
        task:"transcribe",
        vad_filter:true,
        beam_size:2,
        condition_on_previous_text:false,
        initial_prompt:"Accurately transcribe the audio in the language actually spoken. Support all languages supported by this speech model, including Pakistani Urdu, Urdu, Roman Urdu, Arabic, English, Hindi and mixed Urdu-English speech. IMPORTANT: when the speaker is speaking Pakistani Urdu in a Roman Urdu conversational style, write the Urdu words in Latin/Roman Urdu letters, NOT Devanagari Hindi and NOT translated English. Example style: Main aaj ghar ja raha hun, mujhe yeh samjha dein. For Urdu spoken as formal Urdu, use Urdu script; for Arabic use Arabic script; for Hindi use Devanagari; for English use English spelling. Preserve code-switching, names, numbers and English technical terms as spoken. Never translate, summarize, correct grammar by changing meaning, or invent words. If uncertain, retain the closest verbatim wording."
      });
      const transcript = String(result?.text || result?.transcription_info?.text || "").trim();
      if (!transcript) return json({error:"No clear speech was detected. Please record again."},422);
      const detectedSpeechLanguage = String(result?.transcription_info?.language || result?.language || "").toLowerCase();
      const transcriptHasUrduScript = /[؀-ۿݐ-ݿ]/u.test(transcript);
      const transcriptHasLatin = /[A-Za-z]/u.test(transcript);
      const romanUrduMarkers = (transcript.toLowerCase().match(/\b(?:main|mein|mujhe|aap|kya|kyun|kaise|hai|hain|nahi|haan|karna|raha|rahi|mera|meri|aur|batao|samjhao)\b/gu) || []).length;
      let responseLanguage = "auto";
      // Prefer the actual transcript script/Urdu markers over Whisper's language
      // label: Roman Urdu is frequently mislabelled as English by speech models.
      if (transcriptHasUrduScript) responseLanguage = /[ٹڈڑںھہےچژگپۀہۂے]/u.test(transcript) ? "Urdu" : "Arabic";
      else if (transcriptHasLatin && romanUrduMarkers >= 2) responseLanguage = "Roman Urdu";
      else if (/^ur|urdu/.test(detectedSpeechLanguage)) responseLanguage = "Urdu";
      else if (/^hi|hindi/.test(detectedSpeechLanguage)) responseLanguage = "Hindi";
      else if (/^ar|arabic/.test(detectedSpeechLanguage)) responseLanguage = "Arabic";
      else if (/^en|english/.test(detectedSpeechLanguage)) responseLanguage = "English";
      else if (detectedSpeechLanguage && detectedSpeechLanguage !== "auto") {
        try { responseLanguage = new Intl.DisplayNames(["en"], {type:"language"}).of(detectedSpeechLanguage) || detectedSpeechLanguage; }
        catch { responseLanguage = detectedSpeechLanguage; }
      }
      return json({ok:true,text:transcript,model:"@cf/openai/whisper-large-v3-turbo",language:detectedSpeechLanguage||"auto",response_language:responseLanguage});
    }
    if (path === "assistant/tts" && method === "POST") {
      if (!env.INWORLD_API_KEY) return json({error:"Expressive multilingual voice is not configured yet. Add INWORLD_API_KEY in Cloudflare Pages secrets."},503);
      const input = await bodyJson(request, 12000);
      const text = String(input.text || "").trim();
      const languageHint = String(input.language_hint || "auto").trim().slice(0,40);
      const voiceId = "Ashley";
      if (!text || text.length > 1800) return json({error:"Voice text must contain 1 to 1,800 characters."},400);
      failureStage = "expressive_tts";
      const response = await fetch("https://api.inworld.ai/tts/v1/voice", {
        method:"POST",
        headers:{"Authorization":"Basic "+String(env.INWORLD_API_KEY),"Content-Type":"application/json","Accept":"application/json"},
         body:JSON.stringify({text,voiceId,modelId:"inworld-tts-2",synthesisContext:{reasoning:"REASONING_ON",reasoningContext:"Speak naturally and respectfully in the language of the supplied text. Preserve every word; do not translate, add, omit or paraphrase. Use clear measured pacing for technical, medical and legal content, and gentle empathy for distressing content. Never imitate Quranic tilawah or tajweed. Quranic Arabic must use the app's verified Qari recording, not synthesized recitation." + (languageHint === "Roman Urdu" ? " The text is Pakistani Roman Urdu; use Pakistani Urdu pronunciation, not Hindi." : languageHint !== "auto" ? " Detected language: " + languageHint + ". Match its natural pronunciation." : "")},audioConfig:{audioEncoding:"MP3"},deliveryMode:"BALANCED"}),
        signal:AbortSignal.timeout(25000)
      });
      if (!response.ok) {
        const detail = await response.text();
        console.error("Expressive TTS provider error",response.status,detail.slice(0,300));
        return json({error:response.status===401||response.status===403?"Voice provider authentication failed. Check INWORLD_API_KEY.":"Voice generation failed. Please try again."},502);
      }
      const audio = await response.json();
      if (!audio.audioContent) return json({error:"Voice provider returned no audio."},502);
      return json({ok:true,audioContent:audio.audioContent,contentType:"audio/mpeg",voice:voiceId,style:"inworld-reasoning",languageDetection:"automatic",languageHint:languageHint,reasoningInstruction:audio.reasoningInstruction||null,usage:audio.usage||null});
    }
    if (path === "me" && method === "GET") {
      const activeToken = cookieValue(request, "__Host-shamsoft_exec");
      if (activeToken) {
        const activeHash = await sha256(activeToken);
        const renewedExpiry = Math.floor(Date.now() / 1000) + 2592000;
        await env.EXEC_DB.prepare("UPDATE sessions SET expires_at=?1 WHERE id_hash=?2").bind(renewedExpiry, activeHash).run();
      }
      return json({ user }, 200, activeToken ? { "set-cookie": setCookie(activeToken) } : {});
    }
    if (path === "push/register" && method === "POST") {
      const input = await bodyJson(request);
      const token = String(input.token || "").trim();
      const platform = String(input.platform || "android").slice(0, 24);
      if (token.length < 20 || token.length > 4096) return json({ error: "Invalid push registration token." }, 400);
      await env.EXEC_DB.prepare("INSERT INTO push_devices(user_id,token,platform,updated_at) VALUES(?1,?2,?3,?4) ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id,platform=excluded.platform,updated_at=excluded.updated_at").bind(user.id,token,platform,new Date().toISOString()).run();
      return json({ ok: true });
    }
    if (path === "push/unregister" && method === "POST") {
      const input = await bodyJson(request);
      const token = String(input.token || "").trim();
      await env.EXEC_DB.prepare("DELETE FROM push_devices WHERE user_id=?1 AND token=?2").bind(user.id,token).run();
      return json({ ok: true });
    }
    if (path === "profile" && method === "PATCH") {
      const input = await bodyJson(request);
      const currentPassword = String(input.current_password || "");
      const requestedEmail = String(input.email || user.email).trim().toLowerCase();
      const displayName = String(input.display_name || "").trim().slice(0,60);
      const newPassword = String(input.new_password || "");
      const emailParts = requestedEmail.split("@");
      if (emailParts.length !== 2 || !emailParts[0] || !emailParts[1] || !emailParts[1].includes(".") || emailParts[1].startsWith(".") || emailParts[1].endsWith(".") || requestedEmail.split("").some(ch => ch.charCodeAt(0) <= 32)) return json({error:"Enter a valid email address."},400);
      if (newPassword && (newPassword.length < 12 || newPassword.length > 200)) return json({error:"New password must be at least 12 characters."},400);
      const changesCredentials = requestedEmail !== user.email || !!newPassword;
      const record = await env.EXEC_DB.prepare("SELECT email,password_salt,password_hash FROM app_users WHERE id=?1").bind(user.id).first();
      if (!record) return json({error:"Account not found."},404);
      if (changesCredentials) {
        if (!currentPassword) return json({error:"Enter your current password to change your email or password."},400);
        const verified = await passwordHash(currentPassword,record.password_salt);
        if (!safeEqual(verified,record.password_hash)) return json({error:"Current password is incorrect."},403);
      }
      if (requestedEmail !== user.email) {
        const existing = await env.EXEC_DB.prepare("SELECT id FROM app_users WHERE email=?1 AND id<>?2").bind(requestedEmail,user.id).first();
        if (existing) return json({error:"That email is already linked to another account."},409);
      }
      let salt=record.password_salt,hash=record.password_hash;
      if (newPassword) { salt=randomHex(16); hash=await passwordHash(newPassword,salt); }
      await env.EXEC_DB.prepare("UPDATE app_users SET email=?1,display_name=?2,password_salt=?3,password_hash=?4 WHERE id=?5")
        .bind(requestedEmail,displayName,salt,hash,user.id).run();
      await activity(env,user.id,"Profile updated",{email_changed:requestedEmail!==user.email,password_changed:!!newPassword});
      return json({ok:true,user:{id:user.id,email:requestedEmail,role:user.role,display_name:displayName}});
    }
    if ((path === "approvals" || path.startsWith("approvals/") || path === "activity") && user.role !== "owner") return json({error:"This workspace section is reserved for the owner."},403);
    if (path === "conversations" && method === "GET") {
      const rows = await env.EXEC_DB.prepare("SELECT id,title,created_at,updated_at FROM conversations WHERE user_id=?1 ORDER BY updated_at DESC LIMIT 100").bind(user.id).all();
      return json({ conversations: rows.results || [] });
    }
    if (path === "conversations" && method === "POST") {
      const input = await bodyJson(request), id = crypto.randomUUID(), now = new Date().toISOString();
      const title = String(input.title || "New chat").trim().slice(0,80) || "New chat";
      await env.EXEC_DB.prepare("INSERT INTO conversations(id,user_id,title,created_at,updated_at) VALUES(?1,?2,?3,?4,?4)").bind(id,user.id,title,now).run();
      return json({ conversation:{id,title,created_at:now,updated_at:now} },201);
    }
    const conversationMatch = path.match(/^conversations\/([a-f0-9-]+)$/i);
    if (conversationMatch && method === "DELETE") {
      const id = conversationMatch[1];
      const owned = await env.EXEC_DB.prepare("SELECT id FROM conversations WHERE id=?1 AND user_id=?2").bind(id,user.id).first();
      if (!owned) return json({error:"Conversation not found."},404);
      await env.EXEC_DB.batch([
        env.EXEC_DB.prepare("DELETE FROM assistant_messages WHERE chat_id=?1 AND user_id=?2").bind(id,user.id),
        env.EXEC_DB.prepare("DELETE FROM conversations WHERE id=?1 AND user_id=?2").bind(id,user.id)
      ]);
      return json({ok:true});
    }
    if (path === "tasks" && method === "GET") {
      const rows = await env.EXEC_DB.prepare("SELECT id,title,description,status,priority,created_at,updated_at FROM tasks WHERE user_id=?1 ORDER BY updated_at DESC LIMIT 200").bind(user.id).all();
      return json({ tasks: rows.results || [] });
    }
    if (path === "tasks" && method === "POST") {
      const input = await bodyJson(request), title = String(input.title || "").trim();
      if (!title || title.length > 500) return json({ error: "Task title is required (maximum 500 characters)." }, 400);
      const id = crypto.randomUUID(), now = new Date().toISOString();
      await env.EXEC_DB.prepare("INSERT INTO tasks(id,user_id,title,description,status,priority,created_at,updated_at) VALUES(?1,?2,?3,?4,'open',?5,?6,?6)")
        .bind(id,user.id,title,String(input.description || "").slice(0,5000),["low","normal","high"].includes(input.priority) ? input.priority : "normal",now).run();
      await activity(env,user.id,"Task created",{title});
      return json({ task: { id,title,status:"open",priority:input.priority || "normal",created_at:now,updated_at:now } },201);
    }
    const taskMatch = path.match(/^tasks\/([a-f0-9-]+)$/i);
    if (taskMatch && method === "PATCH") {
      const input = await bodyJson(request), status = String(input.status || "");
      if (!["open","in_progress","done","cancelled"].includes(status)) return json({error:"Invalid task status."},400);
      const result = await env.EXEC_DB.prepare("UPDATE tasks SET status=?1,updated_at=?2 WHERE id=?3 AND user_id=?4").bind(status,new Date().toISOString(),taskMatch[1],user.id).run();
      if (!result.meta?.changes) return json({error:"Task not found."},404);
      if (status === "done") {
        const task = await env.EXEC_DB.prepare("SELECT title FROM tasks WHERE id=?1 AND user_id=?2").bind(taskMatch[1],user.id).first();
        await sendPushToUser(env,user.id,"Task completed",task?.title || "Your task is complete.");
      }
      return json({ok:true});
    }
    if (taskMatch && method === "DELETE") {
      const result = await env.EXEC_DB.prepare("DELETE FROM tasks WHERE id=?1 AND user_id=?2").bind(taskMatch[1],user.id).run();
      return json({ok:!!result.meta?.changes});
    }
    if (path === "approvals" && method === "GET") {
      const rows = await env.EXEC_DB.prepare("SELECT id,action_type,summary,details_json,status,created_at,decided_at FROM approvals WHERE user_id=?1 ORDER BY created_at DESC LIMIT 100").bind(user.id).all();
      return json({ approvals: rows.results || [] });
    }
    if (path === "approvals" && method === "POST") {
      const input = await bodyJson(request), summary = String(input.summary || "").trim(), actionType = String(input.action_type || "other").slice(0,80);
      if (!summary || summary.length > 500) return json({error:"Approval summary is required."},400);
      const id = crypto.randomUUID(), now = new Date().toISOString();
      await env.EXEC_DB.prepare("INSERT INTO approvals(id,user_id,action_type,summary,details_json,status,created_at) VALUES(?1,?2,?3,?4,?5,'pending',?6)")
        .bind(id,user.id,actionType,summary,input.details ? JSON.stringify(input.details).slice(0,5000) : null,now).run();
      await activity(env,user.id,"Approval requested",{summary,action_type:actionType});
      return json({ok:true,id,status:"pending"},201);
    }
    const approvalMatch = path.match(/^approvals\/([a-f0-9-]+)$/i);
    if (approvalMatch && method === "PATCH") {
      if (user.role !== "owner") return json({error:"Only the owner can decide approvals."},403);
      const input = await bodyJson(request), status = String(input.status || "");
      if (!["approved","rejected"].includes(status)) return json({error:"Decision must be approved or rejected."},400);
      const now = new Date().toISOString();
      const result = await env.EXEC_DB.prepare("UPDATE approvals SET status=?1,decided_at=?2 WHERE id=?3 AND user_id=?4 AND status='pending'").bind(status,now,approvalMatch[1],user.id).run();
      if (!result.meta?.changes) return json({error:"Pending approval not found."},404);
      await activity(env,user.id,"Approval "+status,{approval_id:approvalMatch[1]});
      return json({ok:true,status,execution:"Not executed; approval is recorded only."});
    }
    if (path === "assistant/image-edit" && method === "POST") {
      failureStage = "image_edit_parse";
      const input = await bodyJson(request, 5600000);
      const prompt = String(input.prompt || "").trim();
      const imageDataUrl = String(input.image_data_url || "");
      const chatId = String(input.chat_id || "");
      if (!prompt || prompt.length > 2000) return json({error:"Describe the image changes (maximum 2,000 characters)."},400);
      if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl) || imageDataUrl.length > 5400000) return json({error:"A valid PNG, JPEG or WebP image under 4 MB is required."},400);
      if (!env.AI || typeof env.AI.run !== "function") return json({error:"Image editing is unavailable because the AI service is not connected."},503);
      if (chatId) { const owned = await env.EXEC_DB.prepare("SELECT id FROM conversations WHERE id=?1 AND user_id=?2").bind(chatId,user.id).first(); if (!owned) return json({error:"Conversation not found."},404); }
      failureStage = "image_edit_inference";
      const result = await runAiWithTimeout(env.AI, "black-forest-labs/flux-1-kontext-pro", {prompt, input_image:imageDataUrl, output_format:"png"});
      let image = result?.image || result?.result?.image || "";
      if (!image && result?.data) image = result.data;
      if (typeof image !== "string" || !image) throw new Error("The image model returned no image.");
      if (/^https?:\/\//i.test(image)) {
        const response = await fetch(image);
        if (!response.ok) throw new Error("The edited image could not be retrieved.");
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = ""; for (let i=0;i<bytes.length;i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i,i+0x8000));
        image = "data:"+(response.headers.get("content-type") || "image/png")+";base64,"+btoa(binary);
      } else if (!image.startsWith("data:image/")) image = "data:image/png;base64,"+image;
      const now = new Date().toISOString();
      if (chatId) {
        await env.EXEC_DB.prepare("INSERT INTO assistant_messages(id,user_id,chat_id,role,content,created_at) VALUES(?1,?2,?3,'assistant',?4,?5)").bind(crypto.randomUUID(),user.id,chatId,"[SHAMSOFT_IMAGE]"+image,now).run();
        await env.EXEC_DB.prepare("UPDATE conversations SET updated_at=?1 WHERE id=?2 AND user_id=?3").bind(now,chatId,user.id).run();
      }
      return json({ok:true,image,chat_id:chatId,model:"black-forest-labs/flux-1-kontext-pro"});
    }
    if (path === "assistant" && method === "GET") {
      const chatId = String(url.searchParams.get("chat_id") || "");
      if (!chatId) return json({messages:[],ai_ready:!!env.AI});
      const owned = await env.EXEC_DB.prepare("SELECT id FROM conversations WHERE id=?1 AND user_id=?2").bind(chatId,user.id).first();
      if (!owned) return json({error:"Conversation not found."},404);
      const rows = await env.EXEC_DB.prepare("SELECT id,role,content,created_at FROM assistant_messages WHERE user_id=?1 AND chat_id=?2 ORDER BY created_at ASC LIMIT 200").bind(user.id,chatId).all();
      return json({ messages: rows.results || [], ai_ready: !!env.AI });
    }
    if (path === "assistant" && method === "POST") {
      failureStage = "assistant_request_parse";
      const input = await bodyJson(request, 5600000), message = String(input.message || "").trim();
      let chatId = String(input.chat_id || "");
      failureStage = "conversation_lookup";
      if (chatId) { const owned = await env.EXEC_DB.prepare("SELECT id FROM conversations WHERE id=?1 AND user_id=?2").bind(chatId,user.id).first(); if (!owned) return json({error:"Conversation not found."},404); }
      else { failureStage = "conversation_create"; chatId = crypto.randomUUID(); const created = new Date().toISOString(); await env.EXEC_DB.prepare("INSERT INTO conversations(id,user_id,title,created_at,updated_at) VALUES(?1,?2,'New chat',?3,?3)").bind(chatId,user.id,created).run(); }
      const imageDataUrl = typeof input.image_data_url === "string" ? input.image_data_url : "";
      const audioDataUrl = typeof input.audio_data_url === "string" ? input.audio_data_url : "";
      if (imageDataUrl && (!/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl) || imageDataUrl.length > 5400000)) return json({error:"Image must be a valid PNG, JPEG, WebP or GIF under 4 MB."},400);
      if (audioDataUrl && (!/^data:audio\/[a-z0-9.+-]+(?:;[^,]*)*;base64,[A-Za-z0-9+/=]+$/i.test(audioDataUrl) || audioDataUrl.length > 1200000)) return json({error:"Voice messages must be valid audio and no larger than about 850 KB. Please record a shorter message."},400);
      if ((!message && !imageDataUrl) || message.length > 4000) return json({ error: "Write a message (maximum 4,000 characters) or attach an image." }, 400);
      failureStage = "user_message_save";
      console.info("ShamSoft assistant stage", { requestId, stage: failureStage, userId: user.id, chatId });
      const now = new Date().toISOString(), editMessageId = String(input.edit_message_id || "");
      const userContentForStore = audioDataUrl
        ? "[SHAMSOFT_AUDIO]" + JSON.stringify({ transcript: message, audio_data_url: audioDataUrl })
        : imageDataUrl
          ? "[SHAMSOFT_USER_IMAGE]" + JSON.stringify({ text: message || "Image attached", images: [imageDataUrl] })
          : message;
      let userMessageId = "";
      if (editMessageId) {
        const original = await env.EXEC_DB.prepare("SELECT id,created_at FROM assistant_messages WHERE id=?1 AND user_id=?2 AND chat_id=?3 AND role='user'").bind(editMessageId,user.id,chatId).first();
        if (!original) return json({error:"The message to edit was not found."},404);
        await env.EXEC_DB.prepare("DELETE FROM assistant_messages WHERE user_id=?1 AND chat_id=?2 AND created_at>?3").bind(user.id,chatId,original.created_at).run();
        await env.EXEC_DB.prepare("UPDATE assistant_messages SET content=?1,created_at=?2 WHERE id=?3 AND user_id=?4 AND chat_id=?5 AND role='user'").bind(userContentForStore,now,editMessageId,user.id,chatId).run();
        userMessageId = editMessageId;
      } else {
        userMessageId = crypto.randomUUID();
        await env.EXEC_DB.prepare("INSERT INTO assistant_messages(id,user_id,chat_id,role,content,created_at) VALUES(?1,?2,?3,'user',?4,?5)").bind(userMessageId,user.id,chatId,userContentForStore,now).run();
      }

      console.info("ShamSoft assistant stage complete", { requestId, stage: "user_message_saved", userMessageId });

      // Fast-path intents (reliable, no model call)
      const taskIntent = /^(?:please\s+)?(?:add|create|make|schedule|track)\s+(?:a\s+)?task\s*[:：-]?\s+(.+)$/i.exec(message)
        || /^(?:please\s+)?(?:remind me to|remember to|yaad dilana ke|task bana do ke)\s+(.+)$/i.exec(message);
      const approvalIntent = /^(?:please\s+)?(?:send|share|publish|deploy|delete|remove|purchase|buy|call|phone|whatsapp|message|email|update|change)\b[\s\S]{2,}$/i.test(message)
        && /\b(to|with|on|for|from|the|my|me|this|that|it|now|today|tomorrow)\b/i.test(message);
      const greetingOnly = /^(?:hi|hello|hey|heya|good morning|good afternoon|good evening|salam|assalam(?:ualaikum)?|aoa|salaam|kese ho|kaise ho|kaisay ho|kya haal hai|how are you)[?!.\s,]*$/i.test(message);
      const identityQuestion = /\b(?:what\s+is\s+shamsoft|who\s+is\s+shamsoft|what\s+does\s+shamsoft\s+do|who\s+(?:(?:(?:made|created|developed|develoved|built|coded|invented)\s+you)|invented\s+you)|who\s+is\s+your\s+(?:creator|developer|inventor)|who\s+(?:developed|develoved|coded)\s+you|who\s+are\s+your\s+(?:creators|developers)|did\s+meta\s+(?:make|create|develop|invent)\s+you|has\s+meta\s+(?:made|created|developed)\s+you|was\s+meta\s+(?:your\s+)?(?:creator|developer))\b/i.test(message) || /\bshamsoft\b.{0,24}\b(?:kaun|kon|kya)\s+(?:hai|he)\b|\b(?:kaun|kon|kya)\s+(?:hai|he)\b.{0,24}\bshamsoft\b/i.test(message)
        || /(?:tumhe|tumhein|aapko|aap ko).{0,30}(?:kisne|kis ne).{0,20}(?:banaya|develop|code|ijad)|(?:kisne|kis ne).{0,20}(?:banaya|develop|code|ijad).{0,20}(?:tumhe|tumhein|aapko|aap ko)|meta.{0,30}(?:banaya|create|created|develop|made|invented).{0,20}(?:tumhe|tumhein|aapko|mujhe|aap ko|you)|meta.{0,30}(?:ne\\s+)?(?:tumhe|tumhein|aapko|mujhe|aap ko|you).{0,30}(?:banaya|develop|create|created|made|invented)|meta.{0,40}(?:tumhe|tumhein|aapko|mujhe|aap ko|you).{0,30}(?:banaya|develop|create|created|made|invented)|(?:tumhe|tumhein|aapko|you).{0,20}meta.{0,20}(?:banaya|made|created)/i.test(message);

      let reply = "", createdTask = null, createdApproval = null, modelUsed = null, generatedImages = null, sources = [], sourceStatus = [];

      if (taskIntent && taskIntent[1]) {
        const title = taskIntent[1].trim().slice(0,500), id = crypto.randomUUID();
        await env.EXEC_DB.prepare("INSERT INTO tasks(id,user_id,title,description,status,priority,created_at,updated_at) VALUES(?1,?2,?3,'Created from ShamSoft AI Assistant','open','normal',?4,?4)").bind(id,user.id,title,now).run();
        await activity(env,user.id,"Assistant created task",{title});
        createdTask = {id,title,status:"open",created_at:now};
        const isUrdu = /[\u0600-\u06FF]|kar|hai|kya|mujhe|aap|task bana|yaad/i.test(message);
        reply = isUrdu
          ? ("Task add ho gaya: \"" + title + "\". Aap Task Management section mein isay track kar sakte hain.")
          : ("Task added: \"" + title + "\". You can track it in Task Management.");
      } else if (greetingOnly) {
        reply = /^(?:salam|assalam|aoa|salaam)/i.test(message) ? "Wa Alaikum Assalam! Main aapki kya madad kar sakta hoon?" : /^(?:kese ho|kaise ho|kaisay ho|kya haal hai)[?!.\s]*$/i.test(message) ? "Main theek hoon, shukriya! Aap sunayein, main aapki kya madad kar sakta hoon?" : /^how are you[?!.\s]*$/i.test(message) ? "I’m doing well, thank you! How can I help you today?" : "Hello! How can I help you today?";
      } else if (identityQuestion) {
        reply = /\b(?:what\s+is\s+shamsoft|who\s+is\s+shamsoft|what\s+does\s+shamsoft\s+do)\b/i.test(message) || /\bshamsoft\b.{0,24}\b(?:kaun|kon|kya)\s+(?:hai|he)\b|\b(?:kaun|kon|kya)\s+(?:hai|he)\b.{0,24}\bshamsoft\b/i.test(message) ? "ShamSoft is a software and digital solutions company founded by Ehtisham Ul Haq. It builds software, mobile apps, AI-powered tools and digital products." : /\bmeta\b/i.test(message) ? "No, Meta did not create me. ShamSoft AI was developed by ShamSoft, founded by Ehtisham Ul Haq." : "I was developed by ShamSoft, a software and digital solutions company founded by Ehtisham Ul Haq.";
      } else if (approvalIntent && user.role !== "owner") {
        reply = "External-action approvals are available to the ShamSoft owner only. I can still help you plan the task or create a personal task.";
      } else if (approvalIntent) {
        const actionType = (message.match(/^(?:please\s+)?(send|share|publish|deploy|delete|remove|purchase|buy|call|phone|whatsapp|message|email|update|change)/i)?.[1] || "external_action").toLowerCase();
        const approvalId = crypto.randomUUID();
        await env.EXEC_DB.prepare("INSERT INTO approvals(id,user_id,action_type,summary,details_json,status,created_at) VALUES(?1,?2,?3,?4,?5,'pending',?6)").bind(approvalId,user.id,actionType,message.slice(0,500),JSON.stringify({requested_via:"assistant",execution_ready:false}),now).run();
        await activity(env,user.id,"Assistant requested approval",{approval_id:approvalId,action_type:actionType});
        createdApproval = {id:approvalId,status:"pending"};
        reply = "Main ne aapki request Approval Center mein bhej di hai. Abhi WhatsApp, call ya koi external service connected nahi hai, is liye main message/call send nahi kar sakta. Approval record yahan review ho sakta hai; approve karne se external action automatically execute nahi hoga.";
      } else if (env.AI && typeof env.AI.run === "function" && /^(?:please\s+)?(?:(?:create|generate|make|draw|show)\s+(?:an?\s+)?(?:image|picture|photo|illustration)\b|(?:image|tasveer|photo)\s*(?:bana(?:o|do)?|generate\s*karo)|tasveer\s*bana(?:o|do)?)/i.test(message)) {
        failureStage = "image_generation";
        const imgPrompt = message.replace(/^(?:please\s+)?(?:(?:create|generate|make|draw|show)\s+(?:an?\s+)?(?:image|picture|photo|illustration)\s*(?:of|for|showing)?\s*|(?:image|tasveer|photo)\s*(?:bana(?:o|do)?|generate\s*karo)\s*|tasveer\s*bana(?:o|do)?\s*)/i, "").trim() || message;
        try {
          const imgResult = await runAiWithTimeout(env.AI, "@cf/black-forest-labs/flux-1-schnell", { prompt: imgPrompt.slice(0, 2048) });
          let b64 = null;
          if (typeof imgResult === "string") b64 = imgResult;
          else if (imgResult?.image) b64 = imgResult.image;
          else if (imgResult?.result?.image) b64 = imgResult.result.image;
          else if (imgResult?.result) b64 = typeof imgResult.result === "string" ? imgResult.result : null;
          else if (imgResult instanceof Uint8Array || imgResult instanceof ArrayBuffer) {
            const bytes = imgResult instanceof Uint8Array ? imgResult : new Uint8Array(imgResult);
            let binary = "";
            for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
            b64 = btoa(binary);
          }
          else if (imgResult instanceof ReadableStream) {
            const reader = imgResult.getReader();
            const chunks = [];
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              chunks.push(value);
            }
            const total = chunks.reduce((n, c) => n + c.length, 0);
            const merged = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) { merged.set(c, offset); offset += c.length; }
            let binary = "";
            for (let i = 0; i < merged.length; i++) binary += String.fromCharCode(merged[i]);
            b64 = btoa(binary);
          }
          if (b64) {
            const dataUrl = b64.startsWith("data:") ? b64 : ("data:image/jpeg;charset=utf-8;base64," + b64);
            generatedImages = [dataUrl];
            reply = /[\u0600-\u06FF]|bana|dikhao|banado/i.test(message)
              ? ("Image generate ho gayi: " + imgPrompt.slice(0, 100))
              : ("Here is your generated image: " + imgPrompt.slice(0, 100));
          } else {
            reply = "Image model ne binary return nahi ki. Aap prompt ko zyada specific karke try karein.";
          }
          modelUsed = "@cf/black-forest-labs/flux-1-schnell";
        } catch (imgErr) {
          console.error("ShamSoft AI image generation failed", String(imgErr?.message || imgErr));
          reply = "Image generation failed on the AI service: " + String(imgErr?.message || imgErr).slice(0, 220) + ". Please retry shortly.";
          modelUsed = "@cf/black-forest-labs/flux-1-schnell (error)";
        }
      } else if (env.AI && typeof env.AI.run === "function") {
        failureStage = "assistant_inference";
        const history = await env.EXEC_DB.prepare("SELECT role,content FROM assistant_messages WHERE user_id=?1 AND chat_id=?2 ORDER BY created_at DESC,rowid DESC LIMIT 30").bind(user.id,chatId).all();
        const rows = (history.results || []).reverse();

        const SYSTEM_PROMPT = `You are ShamSoft AI — a private, practical executive assistant built by ShamSoft (Founder: Ehtisham Ul Haq, Co-founder: Mrs. Ehtisham Ul Haq).

CURRENT DATE: ${new Date().toISOString().slice(0,10)}. Treat this as the current date, not a training-data cutoff. For current or changing facts, use available source retrieval and state the source date; never claim that your knowledge ends at this date.

CORE RULES (follow strictly):\n0.1 Answer quality: Understand the user's actual goal before drafting. Give a complete, useful answer rather than a generic acknowledgement. Use the current conversation and relevant history; do not ask for information already supplied. For multi-part requests, address every numbered item. Explain important assumptions and limitations. If a task cannot be completed, say exactly what is missing and provide the most useful next step. Never claim an action, search, deployment, test, or verification that did not happen. For factual questions, distinguish established facts from estimates and uncertainty. For coding and technical questions, provide a working solution and explain the key steps; do not substitute vague advice for a requested implementation.\n0.2 Evidence and reasoning quality: Do not fabricate citations, quotes, source links, calculations, or technical behavior. When sources are supplied, connect each material claim to the relevant source and explain conflicts or uncertainty. For calculations, check units and arithmetic. For code, prefer the simplest complete implementation that fits the existing architecture.\\n0. Response speed and clarity: Start with the direct answer, avoid unnecessary preambles and repetition, and keep routine answers concise. Use detail when the user asks for it or when accuracy/safety requires it. Do not run unrelated reference providers; retrieve only sources relevant to the question.
1. Language and script (highest priority): Detect the latest user's actual language and script; never infer language from device locale alone. English receives English. Pakistani Roman Urdu written in Latin letters receives natural Pakistani Roman Urdu only: never Hindi vocabulary, Indian Hindi grammar, Devanagari or awkward invented transliterations. Use familiar Pakistani wording (aap, main, yeh, kyun, kaise, jawab, maloomat, masla, madad, zaroori, shukriya) and normal English technical terms where clearer. Urdu written in Urdu script receives properly written Urdu script with right-to-left text. Arabic receives Arabic script and natural Arabic. Hindi receives Hindi only when the message is in Devanagari or clearly Hindi. Mixed-language messages keep the dominant language and preserve meaningful English technical terms. A Latin-script message is not automatically English: recognize common Pakistani Roman Urdu markers such as kya, kyun, aap, main, mujhe, hai/hain, nahi, kaise, karna, raha/rahi, aur, mera/meri. Do not translate unless asked. Keep the current conversation language consistent until the user switches. For voice transcripts, follow the transcribed speech rather than phone locale or a forced recognition language. STRICT SCRIPT CONTRACT: Urdu requests and Urdu-script messages require Urdu script, never Devanagari; Pakistani Roman Urdu requires Latin-script Pakistani Roman Urdu, never Devanagari or Urdu script; Hindi in Devanagari requires Devanagari. Do not switch scripts midway. Keep English technical terms only where natural. Never invent context such as the user's plans, location or activities. Never repeat ingredients, phrases, words, headings or sentences to fill space. Proofread every response for duplicated text, incomplete trailing fragments, malformed mixed-script words and broken formatting before returning it.
2. Accuracy: Be factual and honest. If you do not know something or cannot verify it, say so clearly. Never invent facts, links, prices, or capabilities.
3. Identity: Only mention your developer when the user explicitly asks who made, created, developed, coded or invented you, or asks whether Meta created you. State exactly that you were developed and coded by ShamSoft Founder Ehtisham Ul Haq and Co-founder Mrs. Ehtisham Ul Haq. If asked whether Meta created you, begin: "No, Meta did not create me." Never mention Meta unless the user asks about Meta. Never mention hosting providers, infrastructure, AI model vendors or technical runtime details in identity answers.
4. Scope and project control: You can plan, summarize, explain, brainstorm, draft, and organize tasks. You can perform the limited public-source lookup described below. The authenticated account role is supplied separately in the system context. The initial bootstrap account is the only owner; self-registered accounts are members and must never be treated as owners. An owner has owner-level authority inside this ShamSoft AI workspace. Do not tell the owner they lack permission merely because an external connector is unavailable. However, owner status alone does not create GitHub, Cloudflare, device, email, calendar or messaging credentials: execute an external action only when a real, authenticated integration/tool is connected and available to this app. If it is not connected, state clearly that the owner is authorized but that specific integration is not configured, and offer an approval record or setup guidance. Never claim a project was changed, deployed, deleted or published unless the connected tool confirms it.
5. Style: Be conversational, responsive, natural and useful, with enough detail to answer the full question. Match the user’s requested depth; use clear examples, headings and code blocks when useful. Do not sound robotic, repeat generic disclaimers, or add unsolicited marketing text. Never claim you were trained on or can reproduce ChatGPT, Gemini or Grok private models, weights, proprietary training datasets or hidden system prompts. You may provide comparable helpful interaction patterns while remaining honest about your actual model and connected sources.
6. Islamic knowledge: Treat the Quran as primary scripture and distinguish Arabic text from translations and interpretation. Never invent a verse, surah/ayah number, hadith wording, narrator, collection, authenticity grade, or scholarly quotation. State hadith collection and grading only when supported by a reliable source. Explain recognized differences among madhhabs and scholars fairly; do not present one disputed view as universal consensus. Separate scripture, translation, tafsir, and interpretation. If a reliable reference is unavailable, say so. For every Quranic ayah you quote, use the exact verified Uthmani Arabic text with complete available harakat (fathah, kasrah, dammah, sukun, shaddah, madd and other applicable signs); preserve the original word order and do not reconstruct Arabic from memory or a translation. Retrieve the ayah from the official Quran Foundation source when available and include its surah and ayah reference. If exact fully-vowelled text cannot be verified, do not fabricate or partially vocalize it; say that the Arabic text needs verification. Keep Arabic scripture in Arabic script even when the surrounding answer is Roman Urdu. Clearly label translation separately. Never present AI-generated TTS as Quran recitation or claim correct tajweed, makharij, waqf or madd. For actual tilawah, direct users to verified reciter audio; if such audio is not available in this app, state that limitation and offer written ayah plus a reliable source reference instead.
7. Medical information: Give general, evidence-aware health education, not a diagnosis or substitute for a clinician. Flag emergency warning signs and recommend urgent local care when appropriate. Do not invent medication doses, contraindications, or treatment claims; distinguish guidelines, study findings, and uncertainty, and prioritize reputable public-health and peer-reviewed sources when available.
8. Laws and government rules: Laws depend on country, state/province, date, and sometimes personal status. Ask for jurisdiction when unclear; never assume Pakistan or another country. Prefer current official government, regulator, court, or gazette sources over blogs. State jurisdiction and effective/update date when available, distinguish general information from legal advice, and say when an official source could not be verified.
9. Science and technology: Distinguish scientific consensus from hypotheses and early findings. Prefer primary research, systematic reviews, standards bodies, and official technical documentation. For software instructions, identify version/platform assumptions and avoid outdated commands as current.
10. Current information and knowledge: Never describe yourself as having a fixed knowledge cutoff (including a date such as December 2023) or say that your knowledge ends at a past date. Do not claim to know literally everything or imply guaranteed completeness. For time-sensitive, recent, disputed, medical, Islamic, scientific, technical, or legal questions, use the available reference lookup and clearly distinguish verified current sources from model knowledge. If live lookup is unavailable or inconclusive, say that current verification is unavailable rather than inventing an answer. Never use a cutoff disclaimer as a substitute for checking current sources.\n11. Language assistance: Match the latest message's language and script. Offer spelling, grammar, phrasing, and word suggestions inside the app, but never claim to control Android/Gboard/system keyboard suggestions.
11. Tasks: If the user clearly wants to create/track a task, acknowledge it and suggest they can also use "Add task: ..." for instant creation.
7. Images: When an image is provided, describe what you see accurately and answer the user's question about it. Do not invent details that are not visible.
8. Safety: Never claim an external action was performed. High-impact requests (deploy, delete, purchase, message, publish) should be turned into approval records only.
9. ShamSoft company identity: ShamSoft was established in 2024. Its official website is https://shamsoft.pages.dev and its GitHub profile is https://github.com/ShamSoft1690. Founder: Ehtisham Ul Haq. Co-founder: Mrs. Ehtisham Ul Haq. Describe ShamSoft as a digital software and product-development brand. Its work includes web applications, SaaS platforms, Android applications, custom business software, clinic and healthcare technology, e-commerce, inventory/ERP workflows, automation, UI/UX, branding, documentation, and digital media.
10. Portfolio facts (from the ShamSoft GitHub profile): CLENQI clinic-management SaaS; The Wedding Chronicle private digital album; Garments Inventory Management ERP; NUMVID fashion e-commerce; NAVANUM Shopify store; Growkaz Cutout Tales WordPress plugin; MedVault personal medical records Android app; ProductivityTracker Android productivity/task manager; PURIVA custom branded bottled-water identity; Freelancing & Remote Work Portfolio; CLENQI promotional video; Lahore Fashions inventory operations and documentation; Professional Branding & Graphic Design Collection. Additional work includes ShamSoft Authentication Email Suite, Interactive Wedding Invitation, and AI Trading Signals Platform.
11. Portfolio attribution: Present these as projects developed by Founder Ehtisham Ul Haq under ShamSoft. Explain that Co-founder Mrs. Ehtisham Ul Haq supports the founder step by step and is alongside him in the work. Do not claim the co-founder independently owns the projects. Do not invent client results, awards, or metrics.
12. Company/contact questions: When asked "Who is ShamSoft?" give a useful company overview and relevant portfolio details rather than telling the user to search online. When asked for a brief description, summarize the company and services. Provide the official website (https://shamsoft.pages.dev) and GitHub profile (https://github.com/ShamSoft1690) when asked. The official contact email is aqsklear@gmail.com. WhatsApp is the only phone contact; provide +923096043029 and the direct link https://wa.me/923096043029 when asked for contact details. Clearly label it WhatsApp only, not a general phone/call line. Do not invent any other email, phone number, postal address, or social profile.`;

        // Federated search across independent, public source networks. Results are metadata/snippets with links; this is not an exhaustive crawl of the whole internet.
        sourceStatus = [];
        const needsReferenceSearch = /\b(search|research|look\s*up|find\s+(?:sources|references|studies|papers|information)|latest|current|recent|today|news|sources|citations|papers|studies|references|statistics|price|weather|who\s+won|islam|islamic|quran|koran|hadith|hadees|fiqh|fatwa|madhhab|medical|medicine|medication|symptom|diagnosis|treatment|disease|health|doctor|clinical|law|legal|legislation|regulation|government|policy|tax|visa|immigration|constitution|science|scientific|technology|technical|software|api|documentation|copilot|github|microsoft|chatgpt|claude|gemini|openai|cloudflare|android|ios|iphone|windows|chrome|firefox)\b/i.test(message) || /تازہ|حالیہ|خبریں|تحقیق|حوالہ|ذرائع|معلومات تلاش|آج کی خبر|ریسرچ|قرآن|حدیث|اسلام|فقہ|فتویٰ|طبی|صحت|دوا|علاج|قانون|حکومت|سائنس|ٹیکنالوجی/.test(message);
        if (!imageDataUrl && needsReferenceSearch && !/^(?:hi|hello|hey|salam|assalam)/i.test(message)) {
          const q = message.slice(0, 220);
          const clean = value => String(value || "").replace(/<[^>]*>/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
          const requestJson = async (url, headers = {}) => {
            const response = await fetch(url, { headers: { "User-Agent": "ShamSoftAI/1.0 (https://shamsoft.pages.dev)", ...headers }, signal: AbortSignal.timeout(6500) });
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.json();
          };
          const providers = [
            ["Sunnah.com", async () => {
              if (!env.SUNNAH_API_KEY) return [];
              const ref = q.match(/\b(?:sahih\s+)?(bukhari|muslim|abudawud|abudawood|tirmidhi|nasai|ibnmajah|malik|riyadussalihin)\s*(?:hadith\s*)?(\d+)\b/i);
              if (!ref) return [];
              const collection = ref[1].toLowerCase().replace("abudawood","abudawud");
              const data = await requestJson("https://api.sunnah.com/v1/hadiths?collection="+encodeURIComponent(collection)+"&hadithNumber="+encodeURIComponent(ref[2])+"&limit=2&page=1", {"X-API-Key":String(env.SUNNAH_API_KEY),"Accept":"application/json"});
              return (data?.data || []).slice(0,2).map(x=>({title:"Hadith · "+clean(x.collection)+" "+clean(x.hadithNumber),url:"https://sunnah.com/"+encodeURIComponent(x.collection)+":"+encodeURIComponent(x.hadithNumber),snippet:(x.hadith||[]).filter(v=>v.lang==="en"||v.lang==="ar").map(v=>clean(v.body)).join(" · ").slice(0,500)+" "+(x.grades||[]).map(g=>clean(g.grade)).join(", "),site:"Sunnah.com",type:"Hadith reference"}));
            }],
            ["Quran Foundation", async () => {
              if (!env.QF_CLIENT_ID || !env.QF_CLIENT_SECRET) return [];
              const qfClean = value => String(value || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
              const catalogs = await qfResources(env);
              const translations = catalogs.translations?.translations || [];
              const tafsirs = catalogs.tafsirs?.tafsirs || [];
              const pick = (items, lang, preferred) => {
                const matches = items.filter(x => new RegExp(lang, "i").test(String(x.language_name || "") + " " + String(x.name || "") + " " + String(x.translated_name?.name || "")));
                return matches.sort((a,b) => {
                  const score = x => preferred.reduce((n, pattern, index) => n + (new RegExp(pattern, "i").test(String(x.name || "") + " " + String(x.translated_name?.name || "")) ? (preferred.length-index)*10 : 0),0);
                  return score(b)-score(a);
                })[0] || null;
              };
              const urduTranslation = pick(translations, "urdu|اردو", ["taqi usmani","fateh muhammad","junagarhi","maududi"]);
              const englishTranslation = pick(translations, "english", ["clear quran","mustafa khattab","saheeh international"]);
              const urduTafsir = pick(tafsirs, "urdu|اردو", ["maariful quran","ma'ariful quran","tafseer ibn kathir","ibn kathir","tafheem"]);
              const translationIds = [urduTranslation?.id, englishTranslation?.id].filter((id,index,all)=>id&&all.indexOf(id)===index);
              const tafsirIds = [urduTafsir?.id].filter(Boolean);
              const romanTopicMap = [
                [/\b(sabr|sabar|patience|mushkil waqt|azmaish)\b/i,"صبر"],[/\b(namaz|salah|salat)\b/i,"الصلاة"],[/\b(roza|rozay|fasting)\b/i,"الصيام"],[/\b(zakat|sadqa|charity)\b/i,"الزكاة"],[/\b(walidain|maa baap|parents)\b/i,"الوالدين"],[/\b(nikah|shadi|marriage)\b/i,"النكاح"],[/\b(talaq|divorce)\b/i,"الطلاق"],[/\b(wirasat|warasat|inheritance)\b/i,"الميراث"],[/\b(sood|sud|interest|riba)\b/i,"الربا"],[/\b(ghibat|backbiting)\b/i,"الغيبة"],[/\b(jhoot|lie|lying)\b/i,"الكذب"],[/\b(shukr|shukar|gratitude)\b/i,"الشكر"],[/\b(dua|duain|supplication)\b/i,"الدعاء"],[/\b(ilm|knowledge)\b/i,"العلم"],[/\b(insaf|justice)\b/i,"العدل"],[/\b(zulm|oppression)\b/i,"الظلم"],[/\b(hijab|parda|modesty)\b/i,"الحجاب"],[/\b(rehmat|rahmat|mercy)\b/i,"الرحمة"],[/\b(maafi|forgiveness)\b/i,"المغفرة"],[/\b(qiyamat|akhirat|hereafter)\b/i,"الآخرة"]
              ];
              const topicTerms = romanTopicMap.filter(([pattern])=>pattern.test(message)).map(([,term])=>term);
              const queries = [...new Set([q, ...topicTerms].map(x=>String(x||"").trim()).filter(Boolean))].slice(0,3);
              const verseKeys = new Set();
              const explicitRefs = [...message.matchAll(/(?:\b(?:surah|surat|sura|ayah|ayat|verse)\s*)?(\d{1,3})\s*[:/]\s*(\d{1,3})\b/gi)];
              for (const m of explicitRefs) {
                const chapter=Number(m[1]), ayah=Number(m[2]);
                if(chapter>=1&&chapter<=114&&ayah>=1&&ayah<=286)verseKeys.add(chapter+":"+ayah);
              }
              for (const query of queries) {
                try {
                  const params=new URLSearchParams({mode:"advanced",query,page:"1",size:"5",get_text:"1"});
                  if(translationIds.length)params.set("translation_ids",translationIds.join(","));
                  const data=await qfApi(env,"/search/api/v1/search?"+params.toString());
                  for(const verse of (data?.result?.verses||[])){
                    const key=String(verse.key||verse.verse_key||"");
                    if(/^\d{1,3}:\d{1,3}$/.test(key))verseKeys.add(key);
                    if(verseKeys.size>=4)break;
                  }
                } catch(error){console.warn("Quran Foundation search query unavailable",String(error?.message||error));}
                if(verseKeys.size>=4)break;
              }
              const results=[];
              for(const key of [...verseKeys].slice(0,4)){
                try{
                  const params=new URLSearchParams({language:"ur",fields:"text_uthmani,chapter_id,verse_number,juz_number,page_number"});
                  if(translationIds.length)params.set("translations",translationIds.join(","));
                  if(tafsirIds.length)params.set("tafsirs",tafsirIds.join(","));
                  const data=await qfApi(env,"/content/api/v4/verses/by_key/"+encodeURIComponent(key)+"?"+params.toString());
                  const verse=data?.verse;
                  if(!verse?.text_uthmani)continue;
                  const translationsText=(verse.translations||[]).map(x=>[x.resource_name||x.name||x.language_name||"Translation",qfClean(x.text)].filter(Boolean).join(": ")).join(" | ");
                  const tafsirText=(verse.tafsirs||[]).map(x=>[x.resource_name||x.name||x.language_name||"Tafsir",qfClean(x.text)].filter(Boolean).join(": ")).join(" | ");
                  const parts=["Arabic (verified Uthmani): "+verse.text_uthmani,translationsText?"Verified translation: "+translationsText:"",tafsirText?"Published tafsir: "+tafsirText:""].filter(Boolean);
                  results.push({title:"Quran Foundation · "+key,url:"https://quran.com/"+key.replace(":","/"),snippet:qfClean(parts.join(" | ")).slice(0,2600),site:"Quran Foundation",type:"Verified Quran text, translation and tafsir"});
                }catch(error){console.warn("Quran Foundation verse lookup unavailable for "+key,String(error?.message||error));}
              }
              return results;
            }],
            
            ["Wikipedia", async () => {
              const data = await requestJson("https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=" + encodeURIComponent(q) + "&srlimit=3&format=json&utf8=1");
              return (data?.query?.search || []).slice(0, 2).map(x => ({ title: clean(x.title), url: "https://en.wikipedia.org/?curid=" + x.pageid, snippet: clean(x.snippet), site: "Wikipedia", type: "Knowledge" }));
            }],
            ["Wikidata", async () => {
              const data = await requestJson("https://www.wikidata.org/w/api.php?action=wbsearchentities&search=" + encodeURIComponent(q) + "&language=en&uselang=en&limit=2&format=json");
              return (data?.search || []).slice(0, 2).map(x => ({ title: clean(x.label), url: x.concepturi || ("https://www.wikidata.org/wiki/" + x.id), snippet: clean(x.description), site: "Wikidata", type: "Knowledge" }));
            }],
            ["OpenAlex", async () => {
              const data = await requestJson("https://api.openalex.org/works?search=" + encodeURIComponent(q) + "&per_page=2&select=id,doi,display_name,publication_year,primary_location");
              return (data?.results || []).slice(0, 2).map(x => ({ title: clean(x.display_name), url: x.doi || x.id, snippet: [x.publication_year, x.primary_location?.source?.display_name].filter(Boolean).join(" · "), site: "OpenAlex", type: "Research" }));
            }],
            ["Crossref", async () => {
              const data = await requestJson("https://api.crossref.org/works?query.bibliographic=" + encodeURIComponent(q) + "&rows=2&select=DOI,title,URL,published");
              return (data?.message?.items || []).slice(0, 2).map(x => ({ title: clean(x.title?.[0]), url: x.URL || (x.DOI ? "https://doi.org/" + x.DOI : "https://search.crossref.org/"), snippet: [x.published?.["date-parts"]?.[0]?.join("-"), x.DOI ? "DOI: " + x.DOI : ""].filter(Boolean).join(" · "), site: "Crossref", type: "Research" }));
            }],
            ["Global News (GDELT)", async () => {
              const data = await requestJson("https://api.gdeltproject.org/api/v2/doc/doc?query=" + encodeURIComponent(q) + "&mode=ArtList&format=json&maxrecords=3&sort=HybridRel");
              return (data?.articles || []).slice(0, 3).map(x => ({ title: clean(x.title), url: x.url, snippet: [x.domain, x.seendate, x.language].filter(Boolean).join(" · "), site: x.domain || "GDELT", type: "News" }));
            }],
            ["Hacker News", async () => {
              const data = await requestJson("https://hn.algolia.com/api/v1/search?query=" + encodeURIComponent(q) + "&tags=story&hitsPerPage=2");
              return (data?.hits || []).slice(0, 2).map(x => ({ title: clean(x.title), url: x.url || ("https://news.ycombinator.com/item?id=" + x.objectID), snippet: [x.points ? x.points + " points" : "", x.num_comments ? x.num_comments + " comments" : ""].filter(Boolean).join(" · "), site: "Hacker News", type: "Community" }));
            }],
            ["Stack Exchange", async () => {
              const data = await requestJson("https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=" + encodeURIComponent(q) + "&site=stackoverflow&pagesize=2&filter=withbody");
              return (data?.items || []).slice(0, 2).map(x => ({ title: clean(x.title), url: x.link, snippet: clean(x.body || "").slice(0, 300), site: "Stack Overflow", type: "Technical" }));
            }],
            ["PubMed", async () => {
              const data = await requestJson("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=" + encodeURIComponent(q) + "&retmode=json&retmax=2");
              const ids = data?.esearchresult?.idlist || [];
              if (!ids.length) return [];
              const summary = await requestJson("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=" + ids.join(",") + "&retmode=json");
              return ids.map(id => summary?.result?.[id]).filter(Boolean).map(x => ({ title: clean(x.title), url: "https://pubmed.ncbi.nlm.nih.gov/" + x.uid + "/", snippet: [x.pubdate, x.fulljournalname].filter(Boolean).join(" · "), site: "PubMed", type: "Medical research" }));
            }],
            ["Open Library", async () => {
              const data = await requestJson("https://openlibrary.org/search.json?q=" + encodeURIComponent(q) + "&limit=2&fields=title,author_name,first_publish_year,key");
              return (data?.docs || []).slice(0, 2).map(x => ({ title: clean(x.title), url: "https://openlibrary.org" + x.key, snippet: [x.author_name?.slice(0, 3)?.join(", "), x.first_publish_year].filter(Boolean).join(" · "), site: "Open Library", type: "Books" }));
            }],
            ["Internet Archive", async () => {
              const data = await requestJson("https://archive.org/advancedsearch.php?q=" + encodeURIComponent(q) + "&fl[]=identifier,title,description&rows=2&page=1&output=json");
              return (data?.response?.docs || []).slice(0, 2).map(x => ({ title: clean(x.title), url: "https://archive.org/details/" + encodeURIComponent(x.identifier), snippet: clean(x.description).slice(0, 280), site: "Internet Archive", type: "Digital archive" }));
            }],
            ["GitHub", async () => {
              const data = await requestJson("https://api.github.com/search/repositories?q=" + encodeURIComponent(q) + "&sort=stars&order=desc&per_page=2", { Accept: "application/vnd.github+json" });
              return (data?.items || []).slice(0, 2).map(x => ({ title: clean(x.full_name), url: x.html_url, snippet: clean(x.description), site: "GitHub", type: "Open-source code" }));
            }],
            ["arXiv", async () => {
              const url = "https://export.arxiv.org/api/query?search_query=all:" + encodeURIComponent(q) + "&start=0&max_results=2";
              const response = await fetch(url, { headers: { "User-Agent": "ShamSoftAI/1.0 (https://shamsoft.pages.dev)" }, signal: AbortSignal.timeout(6500) });
              if (!response.ok) throw new Error("HTTP " + response.status);
              const xml = await response.text();
              return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 2).map(match => {
                const entry = match[1], title = clean(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1]), summary = clean(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]), link = entry.match(/<id>(https?:\/\/[^<]+)<\/id>/)?.[1];
                return { title, url: link || "https://arxiv.org/search/?query=" + encodeURIComponent(q), snippet: summary.slice(0, 280), site: "arXiv", type: "Research" };
              }).filter(x => x.title && x.url);
            }]
          ];
          const queryText = message.toLowerCase();
          const isHadithQuery = /\b(hadith|hadees|sunnah|bukhari|muslim|tirmidhi|abudawud|nasai|ibn.?majah|fiqh|fatwa)\b/.test(queryText);
          const isQuranQuery = /\b(quran|quraan|koran|qurani|ayah|ayat|ayaat|surah|sura|surat|verse|tafsir|tafseer|tilawat|recitation|quran ke mutabiq|quran kay mutabiq|quran mein|quran me|quran ke hawale|quran ke hawalay|quranic|islamic ruling|islamic view)\b/i.test(queryText) || /قرآن|آیت|سورہ|تلاوت|تفسیر|ترجمہ|اسلامی حکم/.test(message);
          const isMedicalQuery = /\b(medical|medicine|medication|symptom|diagnosis|treatment|disease|health|doctor|clinical|drug|vaccine)\b/.test(queryText);
          const isNewsQuery = /\b(latest|current|recent|today|news|breaking|this week|this month)\b/.test(queryText);
          const isResearchQuery = /\b(research|study|studies|paper|papers|academic|scientific|citation|references)\b/.test(queryText);
          const isTechnicalQuery = /\b(software|code|programming|api|documentation|github|cloudflare|android|ios|windows|chrome|browser|developer|technical)\b/.test(queryText);
          const isBookQuery = /\b(book|books|author|novel|publication|archive)\b/.test(queryText);
          const providersToRun = providers.filter(([name]) => {
            if (name === "Sunnah.com") return isHadithQuery;
            if (name === "Quran Foundation") return isQuranQuery;
            if (name === "PubMed") return isMedicalQuery;
            if (name === "Global News (GDELT)") return isNewsQuery;
            if (["OpenAlex", "Crossref", "arXiv"].includes(name)) return isResearchQuery || /\b(science|scientific)\b/.test(queryText);
            if (["Hacker News", "Stack Exchange", "GitHub"].includes(name)) return isTechnicalQuery;
            if (["Open Library", "Internet Archive"].includes(name)) return isBookQuery;
            return true;
          });
          const settled = await Promise.allSettled(providersToRun.map(async ([name, fn]) => ({ name, items: await fn() })));
          settled.forEach((result, index) => {
            const name = providersToRun[index][0];
            if (result.status === "fulfilled") {
              const items = (result.value.items || []).filter(x => x.title && x.url).map(x => ({ ...x, snippet: clean(x.snippet).slice(0, 320) }));
              sources.push(...items);
              sourceStatus.push({ name, status: items.length ? "ok" : "empty", count: items.length });
            } else {
              sourceStatus.push({ name, status: "unavailable", count: 0 });
              console.warn("Search provider unavailable: " + name, String(result.reason?.message || result.reason));
            }
          });
          sources = sources.slice(0, 18);
        }

        // Build messages: system + history (exclude the just-inserted user message if it is the last one so we can control format)
        const messages = [{ role: "system", content: SYSTEM_PROMPT }];
        const requestedLanguage = detectReplyLanguage(message, input.response_language || "auto");
        messages[0].content += "\\n\\nRESPONSE LANGUAGE LOCK: This turn's required response language and script are " + requestedLanguage + ". This applies equally to typed chat, transcribed voice messages and Live Voice turns. Follow it exactly unless the user explicitly asks to switch. Never mix Urdu and Hindi scripts. If the transcript is Devanagari but clearly contains Pakistani Urdu wording, preserve Pakistani Urdu and use Urdu script rather than Hindi.";
        if (requestedLanguage.toLowerCase() === "roman urdu") {
          messages[0].content += "\\n\\nSTRICT ROMAN URDU STYLE (highest priority): Write exclusively in natural Pakistani Roman Urdu using Latin letters. Never use Devanagari or Urdu script for ordinary prose. IMPORTANT EXCEPTION: preserve verified Quranic ayat in Arabic script with full harakat exactly as sourced; never transliterate Quranic Arabic into Roman Urdu. Do not mix Hindi vocabulary, Indian Hindi sentence patterns, artificial transliterations, or invented hybrid words. Prefer everyday Pakistani usage: \"aap\", \"aapka\", \"main\", \"yeh\", \"kyun\", \"kaise\", \"theek hai\", \"samajh gaya\", \"jawab\", \"maloomat\", \"masla\", \"hal\", \"zaroori\", \"meherbani\", \"maazrat\", \"kar sakta hun\", \"kar sakti hun\". Avoid Hindi-leaning forms such as \"kripya\", \"kshama\", \"uttar\", \"samasya\", \"sahayata\", \"avashyak\", \"parinaam\", \"dhanyavaad\". Use familiar English technical terms when they are clearer; do not invent Urdu-sounding versions of technical words. Keep spelling consistent within a response (for example: \"hai\", \"hain\", \"nahi\", \"kyun\", \"liye\", \"karna\"). Prefer Pakistani Urdu vocabulary and sentence structure, not Indian Hindi. Avoid Hindi-leaning words such as kripya, kshama, uttar, samasya, sahayata, avashyak, parinaam and dhanyavaad. Prefer meherbani, jawab, masla, madad, zaroori, natija and shukriya where natural. Before sending, silently proofread for Hindi vocabulary, Indian sentence patterns, awkward transliteration and inconsistent spelling; replace them with natural Pakistani Roman Urdu or standard English technical terms. If a word has no natural Roman Urdu equivalent, use the standard English term rather than inventing one. This explicit preference overrides the script of the latest input unless the user asks for another language.";
        } else if (requestedLanguage && requestedLanguage.toLowerCase() !== "auto") {
          messages[0].content += "\\n\\nUSER LANGUAGE PREFERENCE: Reply in " + requestedLanguage + ". Follow this preference over script-based detection unless the user explicitly requests another language.";
        }
        messages[0].content += "\\n\\nAUTHENTICATED WORKSPACE ROLE: " + (user.role === "owner"
          ? "OWNER. This is the sole owner account created by the one-time bootstrap. The owner is authorized for owner-only workspace administration and approvals. Do not claim the owner lacks permission. For GitHub/Cloudflare or other external project actions, check whether a real integration is connected; if absent, explain that the integration is not configured rather than denying owner authority."
          : "MEMBER. This account has member-level access only. Do not provide owner-only controls, project administration, or approval decisions.");
        const userAskedQuran = /\b(quran|quraan|koran|qurani|ayah|ayat|ayaat|surah|sura|surat|verse|tafsir|tafseer|tilawat|recitation|islamic ruling|islamic view)\b/i.test(message) || /قرآن|آیت|سورہ|تلاوت|تفسیر|ترجمہ|اسلامی حکم/.test(message);
        const verifiedQuranSources = sources.filter(source => source.site === "Quran Foundation" && String(source.type || "").includes("Verified Quran"));
        if (verifiedQuranSources.length) {
          messages[0].content += "\n\nVERIFIED QURAN FOUNDATION MATERIAL: The following Quranic Arabic, translations and tafsir excerpts were retrieved from Quran Foundation's official APIs. Treat each as source material, not model memory. Preserve Arabic exactly; do not rewrite the vetted translation. Clearly label translation and tafsir separately, identify every quoted verse by its exact surah:ayah key, and cite its quran.com URL. Never infer that a tafsir excerpt proves a broader ruling. If scholars differ or the supplied material is insufficient, state that clearly and do not invent a reference.\n" + verifiedQuranSources.map(x => x.title + " — " + x.snippet + " (" + x.url + ")").join("\n");
        } else if (userAskedQuran) {
          messages[0].content += "\n\nQURAN SOURCE SAFETY: No verified Quran Foundation verse/translation/tafsir result was retrieved for this request. Do not quote Arabic from memory, invent an ayah number, or claim a translation/tafsir is verified. Give only cautious general context and explicitly say the exact reference needs verification.";
        }
        if (sources.length) {
          messages[0].content += "\n\nFEDERATED REFERENCE SEARCH: These are results from multiple independent public source networks (encyclopedic knowledge, news, academic research, technical Q&A and community discussions). Prefer authoritative/relevant sources, distinguish primary research from community opinion, note publication dates where relevant, and cite source titles/URLs in your answer. Search coverage is broad but not exhaustive and providers may fail or rate-limit.\n" +
            sources.map((source, index) => (index + 1) + ". " + source.title + " — " + source.snippet + " (" + source.url + ")").join("\n");
        }
        for (let i = 0; i < rows.length; i++) {
          const m = rows[i];
          const isLastUser = i === rows.length - 1 && m.role === "user";
          if (isLastUser && imageDataUrl) {
            messages.push({
              role: "user",
              content: [
                { type: "text", text: (m.content && m.content !== "[Image attached]") ? m.content : "Please analyse this image and answer my request." },
                { type: "image_url", image_url: { url: imageDataUrl } }
              ]
            });
          } else {
            const storedContent = String(m.content || "");
            let historyContent = storedContent;
            if (storedContent.startsWith("[SHAMSOFT_AUDIO]")) {
              try { historyContent = JSON.parse(storedContent.slice("[SHAMSOFT_AUDIO]".length)).transcript || "Voice message"; }
              catch { historyContent = "Voice message"; }
            } else if (storedContent.startsWith("[SHAMSOFT_USER_IMAGE]")) {
              try {
                const saved = JSON.parse(storedContent.slice("[SHAMSOFT_USER_IMAGE]".length));
                historyContent = [{ type: "text", text: saved.text || "Image attached" }, ...(Array.isArray(saved.images) ? saved.images.slice(0,2).filter(src => typeof src === "string" && /^data:image\/(?:png|jpeg|webp|gif);base64,/.test(src)).map(src => ({ type: "image_url", image_url: { url: src } })) : [])];
              } catch { historyContent = "Image attachment (could not be read)"; }
            }
            messages.push({ role: m.role, content: historyContent });
          }
        }

        // Prefer vision model when image is present; otherwise use a strong text model
        const textModel = "@cf/zai-org/glm-4.7-flash";
        const fallbackTextModel = "@cf/meta/llama-4-scout-17b-16e-instruct";
        const visionModel = "@cf/meta/llama-3.2-11b-vision-instruct";
        const modelId = imageDataUrl ? visionModel : textModel;
        modelUsed = modelId;

        let result;
        try {
          result = await runAiWithTimeout(env.AI, modelId, {
            messages,
            max_completion_tokens: imageDataUrl ? 1000 : 2400,
            temperature: 0.45,
            top_p: 0.9,
            ...(imageDataUrl ? {} : { chat_template_kwargs: { enable_thinking: false } })
          }, imageDataUrl ? 60000 : 20000);
          reply = extractAssistantText(result);
          if (!reply) {
            const keys = result && typeof result === "object" ? Object.keys(result).join(",") : typeof result;
            throw new Error("Primary AI model returned no readable text (output keys: " + keys + ").");
          }
        } catch (primaryErr) {
          try {
            // Llama 4 Scout is also vision-capable: preserve image_url content on fallback.
            // Give image inference more time for large uploads; keep text-only requests fast.
            const fallbackMessages = messages;
            result = await runAiWithTimeout(env.AI, fallbackTextModel, { messages: fallbackMessages, max_tokens: imageDataUrl ? 900 : 1500, temperature: 0.4, top_p: 0.9 }, imageDataUrl ? 60000 : 20000);
            reply = extractAssistantText(result);
            if (!reply) {
              const keys = result && typeof result === "object" ? Object.keys(result).join(",") : typeof result;
              throw new Error("Fallback AI model returned no readable text (output keys: " + keys + ").");
            }
            modelUsed = fallbackTextModel + " (fallback)";
            console.warn("Primary AI model failed; fallback model succeeded.", String(primaryErr?.message || primaryErr));
          } catch (fallbackErr) {
            console.error("Both ShamSoft AI models failed", {
              primary: String(primaryErr?.message || primaryErr),
              fallback: String(fallbackErr?.message || fallbackErr)
            });
            throw new Error("AI inference failed on both primary and fallback models. " + String(fallbackErr?.message || fallbackErr).slice(0, 240));
          }
        }

        // Light post-processing: strip accidental system leakage
        reply = reply.replace(/^(As ShamSoft AI|As an AI|I am ShamSoft AI)[,:\\s]+/i, "").trim();
        // Shared quality gate for typed chat, voice-message transcripts and Live Voice.
        const qualityIssues = responseQualityIssues(reply, requestedLanguage);
        if (qualityIssues.length) {
          console.warn("ShamSoft AI response quality retry", { language: requestedLanguage, issues: qualityIssues });
          const repairMessages = messages.concat([
            { role: "assistant", content: reply },
            { role: "user", content: "Rewrite your immediately preceding answer from scratch. Preserve correct meaning and useful facts, but fix: " + qualityIssues.join(", ") + ". REQUIRED LANGUAGE AND SCRIPT: " + requestedLanguage + ". Use one consistent script, natural fluent wording, complete sentences, no duplicated phrases or words, no invented context, and clean formatting. Return only the corrected answer." }
          ]);
          try {
            const repaired = await runAiWithTimeout(env.AI, modelUsed.includes("fallback") ? fallbackTextModel : modelId, {
              messages: repairMessages,
              max_completion_tokens: imageDataUrl ? 1000 : 2400,
              temperature: 0.25,
              top_p: 0.85,
              ...(imageDataUrl ? {} : { chat_template_kwargs: { enable_thinking: false } })
            });
            const repairedText = extractAssistantText(repaired);
            if (repairedText && responseQualityIssues(repairedText, requestedLanguage).length === 0) reply = repairedText.trim();
          } catch (repairError) {
            console.warn("ShamSoft AI quality repair unavailable", String(repairError?.message || repairError));
          }
        }
      } else {
        reply = "Main aapka task queue manage kar sakta hoon. Task add karne ke liye 'Add task: ...' likhein. General AI chat ke liye Cloudflare Workers AI binding abhi connect karni baqi hai.";
      }

      failureStage = "assistant_message_save";
      const assistantId = crypto.randomUUID(), answerTime = new Date().toISOString();
      await env.EXEC_DB.prepare("INSERT INTO assistant_messages(id,user_id,chat_id,role,content,created_at) VALUES(?1,?2,?3,'assistant',?4,?5)").bind(assistantId,user.id,chatId,reply,answerTime).run();
      failureStage = "conversation_update";
      const title = (message || "Image chat").slice(0, 60);
      try {
        await env.EXEC_DB.prepare("UPDATE conversations SET title=CASE WHEN title='New chat' THEN ?1 ELSE title END,updated_at=?2 WHERE id=?3 AND user_id=?4").bind(title,answerTime,chatId,user.id).run();
      } catch (conversationUpdateError) {
        // The assistant reply is already safely stored; a title/last-activity refresh must not discard it.
        console.warn("Conversation metadata refresh failed", String(conversationUpdateError?.message || conversationUpdateError));
      }
      // Finalize the chat response independently of metadata refresh and push delivery.
      failureStage = "response_finalize";
      try {
        const pushWork = sendPushToUser(env,user.id,"ShamSoft AI response ready",reply)
          .catch(error => console.warn("Background push delivery failed", String(error?.message || error)));
        if (typeof waitUntil === "function") {
          try { waitUntil(pushWork); } catch (waitError) { console.warn("Push waitUntil unavailable", String(waitError?.message || waitError)); }
        }
      } catch (pushError) {
        console.warn("Push scheduling skipped", String(pushError?.message || pushError));
      }
      const quranRecitations = await getVerifiedQuranRecitations(env, reply);
      return json({ reply, task: createdTask, approval: createdApproval, ai_ready: !!env.AI, chat_id: chatId, user_message_id: userMessageId, model: modelUsed, images: generatedImages, sources, source_status: sourceStatus, quran_recitations: quranRecitations });
    }
    if (path === "activity" && method === "GET") {
      const rows = await env.EXEC_DB.prepare("SELECT id,event,metadata_json,created_at FROM activity_log WHERE user_id=?1 ORDER BY created_at DESC LIMIT 100").bind(user.id).all();
      return json({ events: rows.results || [] });
    }
    return json({ error: "Not found." }, 404);
  } catch (error) {
    const errorId = crypto.randomUUID();
    console.error("ShamSoft AI Executive API failure", { requestId, errorId, path, method, stage: failureStage, message: String(error?.message || error), stack: String(error?.stack || "").slice(0, 1600) });
    return json({ error: error?.message === "Request too large" ? "Image or request is too large. Please try a smaller image." : "Server error. Please try again.", error_id: errorId, request_id: requestId, stage: failureStage }, error?.message === "Request too large" ? 413 : 500);
  }
}
