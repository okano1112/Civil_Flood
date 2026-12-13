import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const BROADCAST_ADMIN_ORIGIN = "https://civil-flood.vercel.app";
export const BROADCAST_ADMIN_HOST = new URL(BROADCAST_ADMIN_ORIGIN).host;

const COOKIE_NAME = "__Host-bimclub-line-broadcast";
const LINK_SECONDS = 5 * 60;
const SESSION_SECONDS = 8 * 60 * 60;
const CLOCK_SKEW_SECONDS = 30;
const CREDENTIAL = /^(\d{1,12})\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/;

export function createBroadcastAdmin(token, now = Date.now) {
  if (!token) return null;
  // Derive a purpose-specific signing key. The LINE token itself stays on the server.
  const key = createHmac("sha256", token).update("bimclub:line-broadcast-admin:v1").digest();
  const timestamp = () => Math.floor(now() / 1000);

  function sign(purpose, expires, nonce) {
    return createHmac("sha256", key)
      .update(`${BROADCAST_ADMIN_ORIGIN}:${purpose}:${expires}:${nonce}`)
      .digest("base64url");
  }

  function issue(purpose, lifetime) {
    const expires = timestamp() + lifetime;
    const nonce = randomBytes(18).toString("base64url");
    return `${expires}.${nonce}.${sign(purpose, expires, nonce)}`;
  }

  function verify(credential, purpose, lifetime) {
    if (typeof credential !== "string" || credential.length > 81) return false;
    const [, expires, nonce, signature] = CREDENTIAL.exec(credential) ?? [];
    if (!signature) return false;
    const remaining = Number(expires) - timestamp();
    if (remaining <= 0 || remaining > lifetime + CLOCK_SKEW_SECONDS) return false;
    const expected = sign(purpose, expires, nonce);
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  }

  return {
    privateLink() {
      const credential = issue("link", LINK_SECONDS);
      return `${BROADCAST_ADMIN_ORIGIN}/simulation-test#broadcast-admin=${credential}`;
    },
    sessionCookie(credential) {
      if (!verify(credential, "link", LINK_SECONDS)) return null;
      return `${COOKIE_NAME}=${issue("session", SESSION_SECONDS)}; Max-Age=${SESSION_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Strict`;
    },
    isAuthorized(cookieHeader) {
      if (typeof cookieHeader !== "string") return false;
      const cookies = cookieHeader.split(";").map((cookie) => cookie.trim());
      const matches = cookies.filter((cookie) => cookie.startsWith(`${COOKIE_NAME}=`));
      return matches.length === 1 && verify(matches[0].slice(COOKIE_NAME.length + 1), "session", SESSION_SECONDS);
    },
  };
}
