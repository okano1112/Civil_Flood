import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { originFrom, singleCookie } from "./admin/auth.js";

const derive = promisify(scrypt);
const LIFETIME = 2 * 60 * 60;
const DEFAULT_ORIGIN = "https://civil-flood.vercel.app";
const MAX_BODY = 2048;

async function readCredentials(request) {
  if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json"
    || Number(request.headers["content-length"]) > MAX_BODY) return null;
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length;
      if (bytes > MAX_BODY) return null;
      chunks.push(chunk);
    }
    const body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
    if (typeof body?.username !== "string" || !body.username.trim() || Buffer.byteLength(body.username) > 128
      || typeof body.password !== "string" || !body.password || Buffer.byteLength(body.password) > 256
      || Object.keys(body).length !== 2) return null;
    return JSON.stringify([body.username, body.password]);
  } catch {
    return null;
  }
}

// The standalone account has no Google role. Broadcast is a separate opt-in.
export function createPresenterAccess({ env = process.env, now = Date.now, localSimulation = false } = {}) {
  const explicit = env.SIMULATION_ORIGIN?.trim();
  const site = originFrom(explicit || env.ADMIN_ORIGIN?.trim() || DEFAULT_ORIGIN);
  const hash = env.SIMULATION_PASSWORD_HASH?.trim() ?? "";
  const secret = env.SIMULATION_SESSION_SECRET?.trim() ?? "";
  const [, salt, expected] = /^scrypt-v2:([a-f0-9]{32}):([a-f0-9]{128})$/i.exec(hash) ?? [];
  const allowLine = env.SIMULATION_LINE_ENABLED === "true" && env.ADMIN_REQUIRE_LOGIN !== "true";
  // Rotate sessions on credential or privilege changes, including the old password-only login.
  const key = expected && /^[a-f0-9]{64}$/i.test(secret)
    ? createHmac("sha256", Buffer.from(secret, "hex")).update(`bimclub:simulation:v2:${hash}:${allowLine}`).digest() : null;
  let attempts = 0;
  let resetAt = 0;

  return function presenterAccess(request) {
    const host = request.headers?.host;
    const local = localSimulation && !explicit && /^(localhost|127\.0\.0\.1):[1-9]\d{0,4}$/.test(host);
    const origin = local ? originFrom(`http://${host}`) : site;
    const configured = Boolean(key && origin && host === origin.host);
    const secure = origin?.protocol === "https:";
    const name = `${secure ? "__Host-" : ""}bimclub-simulation`;
    const seconds = () => Math.floor(now() / 1000);
    const sign = (payload) => createHmac("sha256", key).update(`${origin.origin}:${payload}`).digest("base64url");
    const cookie = (value, age) => ({
      "Set-Cookie": `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}`,
    });

    const token = singleCookie(request.headers?.cookie, name);
    const [, payload, expires, signature] = /^((\d{1,12})\.[a-zA-Z0-9_-]{24})\.([a-zA-Z0-9_-]{43})$/.exec(token) ?? [];
    const authenticated = configured && Number(expires) > seconds()
      && timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload)));
    const sameOrigin = configured && request.headers.origin === origin.origin;
    const canSendLine = authenticated && allowLine;

    async function handle(action, reply) {
      if (!["login", "session", "logout"].includes(action)) return reply(404, { error: "ไม่พบคำสั่งนี้" });
      const method = action === "session" ? "GET" : "POST";
      if (request.method !== method) return reply(405, { error: "Method not allowed" }, { Allow: method });
      if (action === "session") return reply(200, { authenticated, configured, ...(canSendLine && { canSendLine }) });
      if (!origin || host !== origin.host || request.headers.origin !== origin.origin) {
        return reply(403, { error: "กรุณาเปิดหน้าจำลองจากเว็บไซต์ BimClub" });
      }
      if (action === "logout") return reply(200, { authenticated: false }, cookie("", 0));
      if (!configured) return reply(503, { error: "ยังไม่ได้ตั้งรหัสสำหรับหน้าจำลอง" });
      const credentials = await readCredentials(request);
      if (credentials === null) return reply(400, { error: "กรุณาตรวจชื่อผู้ใช้และรหัสผ่าน" });

      // Limit failed and pending password checks per running instance before starting scrypt.
      const time = now();
      if (time >= resetAt) {
        attempts = 0;
        resetAt = time + 60_000;
      }
      if (attempts >= 5) {
        return reply(429, { error: "ลองหลายครั้งเกินไป กรุณารอสักครู่" }, {
          "Retry-After": String(Math.ceil((resetAt - time) / 1000)),
        });
      }
      attempts++;
      let actual;
      try {
        actual = await derive(credentials, salt, 64);
      } catch {
        return reply(503, { error: "ตรวจสอบรหัสผ่านไม่ได้ กรุณาลองอีกครั้ง" });
      }
      if (!timingSafeEqual(actual, Buffer.from(expected, "hex"))) {
        return reply(401, { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
      }
      attempts = 0;
      const value = `${seconds() + LIFETIME}.${randomBytes(18).toString("base64url")}`;
      return reply(200, { authenticated: true, ...(allowLine && { canSendLine: true }) }, cookie(`${value}.${sign(value)}`, LIFETIME));
    }

    return { authenticated, configured, sameOrigin, canSendLine, handle };
  };
}
