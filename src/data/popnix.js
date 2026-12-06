import { REFRESH_MS } from "../config.js";
import { findPopnixEndpoint, POPNIX_RELAY_PATH } from "../data-sources.js";
import { maxAgeSeconds, retryAfterMs } from "./http.js";

class PopnixError extends Error {
  constructor(message, status, retryAt) {
    super(message);
    this.status = status;
    this.retryAt = retryAt;
  }
}

let rateLimitedUntil = 0;

function popnixRequestUrl(path, params) {
  const query = new URLSearchParams(params);
  if (import.meta.env?.VITE_POPNIX_API_MODE === "direct") {
    const endpoint = findPopnixEndpoint(path);
    if (!endpoint) throw new Error(`ไม่พบ URL ต้นทาง POPNIX สำหรับ ${path}`);

    const url = new URL(endpoint.url);
    for (const [key, value] of query) url.searchParams.set(key, value);
    return url.href;
  }

  const relayUrl = POPNIX_RELAY_PATH + path;
  if (query.size === 0) return relayUrl;
  return `${relayUrl}?${query}`;
}

export async function fetchPopnix(path, params, signal) {
  if (Date.now() < rateLimitedUntil) {
    throw new PopnixError("POPNIX จำกัดความถี่ชั่วคราว", 429, rateLimitedUntil);
  }

  const url = popnixRequestUrl(path, params);
  const timeout = AbortSignal.timeout(15_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response;
  let payload;
  try {
    // Vercel ใช้คุกกี้เซสชันตรวจคำขอ API บนโดเมนเดียวกับเว็บ
    response = await fetch(url, { signal: requestSignal, credentials: "same-origin" });
    if (response.status === 429) {
      const now = Date.now();
      const retryAt = now + Math.max(REFRESH_MS, retryAfterMs(response.headers.get("Retry-After"), now));
      rateLimitedUntil = Math.max(rateLimitedUntil, retryAt);
      throw new PopnixError("POPNIX จำกัดความถี่ชั่วคราว", 429, rateLimitedUntil);
    }
    if (!response.ok) throw new PopnixError(`โหลดข้อมูล POPNIX ไม่สำเร็จ (HTTP ${response.status})`, response.status);
    if (!response.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
      throw new Error(`คำตอบจาก ${path} ไม่ใช่ JSON กรุณาตรวจเส้นทาง API`);
    }
    payload = await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new PopnixError("ใช้เวลาเชื่อมต่อ POPNIX นานเกินกำหนด", 408);
    if (error instanceof SyntaxError) throw new Error("อ่านข้อมูล JSON จาก POPNIX ไม่สำเร็จ");
    if (error instanceof TypeError) throw new PopnixError("เชื่อมต่อบริการข้อมูล POPNIX ไม่สำเร็จ", 0);
    throw error;
  }
  const cacheControl = response.headers.get("Cache-Control") ?? "";
  const maxAge = maxAgeSeconds(cacheControl);
  const age = Math.max(0, Number(response.headers.get("Age")) || 0);
  return {
    payload,
    receivedAt: Date.now(),
    upstreamStale: response.headers.get("X-Cache")?.toUpperCase() === "STALE",
    refreshMs: Math.max(REFRESH_MS, (maxAge - age) * 1000),
    canPersist: !/(?:^|,)\s*no-store(?:,|$)/i.test(cacheControl),
  };
}

export function shouldRetry(count, error) {
  return count < 1 && (error.status === 0 || error.status === 408 || error.status >= 500);
}
