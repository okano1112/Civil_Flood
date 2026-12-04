import { POPNIX_URL, REFRESH_MS } from "../config.js";
import { maxAgeSeconds, retryAfterMs } from "./http.js";

class PopnixError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

let rateLimitedUntil = 0;

export async function fetchPopnix(path, params, signal) {
  if (Date.now() < rateLimitedUntil) {
    throw new PopnixError("POPNIX จำกัดความถี่ชั่วคราว", 429);
  }

  const base = import.meta.env?.VITE_POPNIX_API_MODE === "direct" ? POPNIX_URL : "/api/popnix";
  const search = new URLSearchParams(params).toString();
  const url = base + path + (search ? "?" + search : "");
  const timeout = AbortSignal.timeout(12_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response;
  let payload;
  try {
    response = await fetch(url, { signal: requestSignal, credentials: "omit" });
    if (response.status === 429) {
      const now = Date.now();
      rateLimitedUntil = now + Math.max(REFRESH_MS, retryAfterMs(response.headers.get("Retry-After"), now));
      throw new PopnixError("POPNIX จำกัดความถี่ชั่วคราว", 429);
    }
    if (!response.ok) throw new PopnixError(`โหลดข้อมูล POPNIX ไม่สำเร็จ (HTTP ${response.status})`, response.status);
    if (!response.headers.get("Content-Type")?.includes("application/json")) {
      throw new Error("POPNIX ตอบกลับในรูปแบบที่ไม่ใช่ JSON");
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
  return {
    payload,
    receivedAt: Date.now(),
    upstreamStale: response.headers.get("X-Cache")?.toUpperCase() === "STALE",
    refreshMs: Math.max(REFRESH_MS, maxAge * 1000),
    canPersist: !/(?:^|,)\s*no-store(?:,|$)/i.test(cacheControl),
  };
}

export function shouldRetry(count, error) {
  return count < 1 && (error.status === 0 || error.status === 408 || error.status >= 500);
}
