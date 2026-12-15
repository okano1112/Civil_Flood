import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const DEFAULT_ORIGIN = "https://civil-flood.vercel.app";
const SESSION_SECONDS = 8 * 60 * 60;
const LOGIN_SECONDS = 10 * 60;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const VERIFIER = /^[A-Za-z0-9_-]{43}$/;
const ROLES = new Set(["owner", "operator", "viewer"]);
const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export function originFrom(value) {
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash
      || (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))) return null;
    return url;
  } catch {
    return null;
  }
}

function normalEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function singleCookie(header, name) {
  if (typeof header !== "string") return null;
  const prefix = `${name}=`;
  const hits = header.split(";").map((part) => part.trim()).filter((part) => part.startsWith(prefix));
  return hits.length === 1 ? hits[0].slice(prefix.length) : null;
}

function googleAccount(user) {
  const email = normalEmail(user?.email);
  if (!email || typeof user.id !== "string" || !UUID.test(user.id) || !user.email_confirmed_at
    || !Array.isArray(user.identities)) return null;
  const google = user.identities.some((identity) => identity?.provider === "google"
    && identity.identity_data?.email_verified === true && normalEmail(identity.identity_data.email) === email);
  return google ? { id: user.id, email } : null;
}

function json(response, status, body, headers) {
  return response.writeHead(status, {
    ...BASE_HEADERS, "Content-Type": "application/json; charset=utf-8", ...headers,
  }).end(JSON.stringify(body));
}

function redirect(response, location, cookies) {
  const headers = { ...BASE_HEADERS, Location: location };
  if (cookies?.length) headers["Set-Cookie"] = cookies;
  return response.writeHead(303, headers).end();
}

export function createAdminAuth({ env = {}, request = fetch, findMember, now = Date.now } = {}) {
  const site = originFrom(env.ADMIN_ORIGIN?.trim() || DEFAULT_ORIGIN);
  const supabase = originFrom(env.SUPABASE_URL?.trim());
  const publicKey = env.SUPABASE_PUBLISHABLE_KEY?.trim() || env.SUPABASE_ANON_KEY?.trim();
  const secret = env.ADMIN_SESSION_SECRET?.trim()
    || env.SUPABASE_SECRET_KEY?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const configured = Boolean(site && supabase && publicKey && secret?.length >= 32
    && publicKey !== secret && typeof findMember === "function");
  const secure = site?.protocol === "https:";
  const prefix = secure ? "__Host-" : "";
  const flowCookie = `${prefix}bimclub-admin-oauth`;
  const sessionCookie = `${prefix}bimclub-admin-session`;
  const key = configured
    ? createHmac("sha256", secret).update(`bimclub:admin-auth:v1:${site.origin}`).digest()
    : null;

  function isHost(incoming) {
    return site !== null && incoming.headers?.host === site.host;
  }

  function sameOrigin(incoming) {
    return isHost(incoming) && incoming.headers?.origin === site.origin;
  }

  function cookie(name, value, age) {
    return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}`;
  }

  function signature(purpose, payload) {
    return createHmac("sha256", key).update(`${purpose}:${payload}`).digest("base64url");
  }

  function seal(purpose, data, age) {
    const exp = Math.floor(now() / 1000) + age;
    const payload = Buffer.from(JSON.stringify({ ...data, exp })).toString("base64url");
    return `${payload}.${signature(purpose, payload)}`;
  }

  function unseal(purpose, value) {
    if (typeof value !== "string" || value.length > 1_000) return null;
    const parts = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(value);
    if (!parts || !timingSafeEqual(Buffer.from(parts[2]), Buffer.from(signature(purpose, parts[1])))) return null;
    try {
      const parsed = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      return Number.isSafeInteger(parsed?.exp) && parsed.exp > Math.floor(now() / 1000) ? parsed : null;
    } catch {
      return null;
    }
  }

  async function authRequest(path, options = {}) {
    const { accessToken, body, method = "GET" } = options;
    const headers = { apikey: publicKey };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    if (body) headers["Content-Type"] = "application/json";
    const result = await request(new URL(path, supabase), {
      method, headers, body: body && JSON.stringify(body), redirect: "error",
      cache: "no-store", signal: AbortSignal.timeout(5_000),
    });
    if (!result.ok) return null;
    return result.json();
  }

  function login(incoming, response) {
    if (incoming.method !== "POST") return json(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    if (!sameOrigin(incoming)) return json(response, 403, { error: "Origin not allowed" });
    if (!configured) return redirect(response, "/admin?auth=unavailable");
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorize = new URL("/auth/v1/authorize", supabase);
    authorize.search = new URLSearchParams({
      provider: "google",
      redirect_to: `${site.origin}/api/admin?action=callback`,
      code_challenge: challenge,
      code_challenge_method: "s256",
      prompt: "select_account",
    });
    return redirect(response, authorize.href, [cookie(flowCookie, seal("oauth", { verifier }, LOGIN_SECONDS), LOGIN_SECONDS)]);
  }

  async function callback(incoming, response) {
    if (incoming.method !== "GET") return json(response, 405, { error: "Method not allowed" }, { Allow: "GET" });
    if (!isHost(incoming)) return json(response, 403, { error: "Host not allowed" });
    if (!configured) return redirect(response, "/admin?auth=unavailable");
    const cookies = [cookie(flowCookie, "", 0)];
    const url = new URL(incoming.url ?? "/", site);
    const [code, duplicate] = url.searchParams.getAll("code");
    if (url.searchParams.has("error")) return redirect(response, "/admin?auth=failed", cookies);
    const flow = unseal("oauth", singleCookie(incoming.headers?.cookie, flowCookie));
    if (!code || duplicate !== undefined || !/^[A-Za-z0-9_-]{1,512}$/.test(code) || !VERIFIER.test(flow?.verifier ?? "")) {
      return redirect(response, "/admin?auth=expired", cookies);
    }
    try {
      const tokens = await authRequest("/auth/v1/token?grant_type=pkce", {
        method: "POST", body: { auth_code: code, code_verifier: flow.verifier },
      });
      if (typeof tokens?.access_token !== "string" || !tokens.access_token) {
        return redirect(response, "/admin?auth=failed", cookies);
      }
      const account = googleAccount(await authRequest("/auth/v1/user", { accessToken: tokens.access_token }));
      if (!account || !ROLES.has(await findMember(account.email))) {
        return redirect(response, "/admin?auth=denied", cookies);
      }
      cookies.push(cookie(sessionCookie, seal("session", account, SESSION_SECONDS), SESSION_SECONDS));
      return redirect(response, "/admin", cookies);
    } catch {
      return redirect(response, "/admin?auth=failed", cookies);
    }
  }

  function logout(incoming, response) {
    if (incoming.method !== "POST") return json(response, 405, { error: "Method not allowed" }, { Allow: "POST" });
    if (!sameOrigin(incoming)) return json(response, 403, { error: "Origin not allowed" });
    return json(response, 200, { ok: true }, { "Set-Cookie": [cookie(flowCookie, "", 0), cookie(sessionCookie, "", 0)] });
  }

  async function authenticate(incoming) {
    if (!configured || !isHost(incoming)) return null;
    const account = unseal("session", singleCookie(incoming.headers?.cookie, sessionCookie));
    if (!account) return null;
    const { id, email } = account;
    const role = await findMember(email);
    return ROLES.has(role) ? { id, email, role } : null;
  }

  return { configured, origin: site?.origin ?? null, sameOrigin, login, callback, logout, authenticate };
}
