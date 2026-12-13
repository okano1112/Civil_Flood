import { maxAgeSeconds, retryAfterMs } from "../../src/data/http.js";

const ALLOWED_HOSTS = new Set(["flood.pop.in.th", "weather.bangkok.go.th", "api.open-meteo.com"]);
const MAX_JSON_BYTES = 2 * 1024 * 1024;

export class ProviderError extends Error {
  constructor(reason, { status, retryAt } = {}) {
    super(reason);
    Object.assign(this, { reason, status, retryAt });
  }
}

export function cachePolicy(headers, receivedAt) {
  const cacheControl = headers.get("Cache-Control") ?? "no-store";
  const upstreamAge = Number(headers.get("Age"));
  const age = Number.isSafeInteger(upstreamAge) && upstreamAge > 0 ? upstreamAge : 0;
  const upstreamCache = headers.get("X-Cache");
  const upstreamStale = upstreamCache?.toUpperCase() === "STALE";
  const cacheAllowed = !/(?:^|,)\s*(?:private|no-store|no-cache)(?:[=\s,]|$)/i.test(cacheControl);
  const sharedMaxAge = cacheControl.match(/(?:^|,)\s*s-maxage=(\d+)/i)?.[1];
  const maxAge = Number(sharedMaxAge ?? maxAgeSeconds(cacheControl));
  const cacheUntil = cacheAllowed && !upstreamStale ? receivedAt + Math.max(0, maxAge - age) * 1000 : receivedAt;
  return { cacheControl, age, cacheAllowed, cacheUntil, upstreamCache, upstreamStale };
}

async function readJson(response, maxBytes) {
  if (!/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get("Content-Type") ?? "")) {
    void response.body?.cancel().catch(() => {});
    throw new ProviderError("invalid_content_type");
  }
  if (!response.body) throw new ProviderError("invalid_json");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new ProviderError("response_too_large");
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(body + decoder.decode());
  } catch {
    throw new ProviderError("invalid_json");
  }
}

export async function fetchProviderJson(input, {
  request = fetch, now = Date.now, method = "GET", timeoutMs = 4000, maxBytes = MAX_JSON_BYTES, headers = {}, log, provider,
} = {}) {
  const url = new URL(input);
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname) || url.username || url.password || url.port) {
    throw new ProviderError("invalid_upstream");
  }
  const start = now();
  const signal = AbortSignal.timeout(timeoutMs);
  let status;
  try {
    const response = await request(url, {
      method, redirect: "error", headers: { Accept: "application/json", ...headers },
      body: method === "POST" ? "" : undefined, signal,
    });
    status = response.status;
    const retryAfter = response.headers.get("Retry-After");
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      const receivedAt = now();
      const retryDelay = retryAfter ? retryAfterMs(retryAfter, receivedAt) : 0;
      const retryAt = Number.isFinite(retryDelay) && retryDelay > 0 ? receivedAt + retryDelay : undefined;
      throw new ProviderError("http_error", { status, retryAt });
    }
    const payload = await readJson(response, maxBytes);
    const receivedAt = now();
    const durationMs = receivedAt - start;
    log?.({ event: "upstream", provider, httpStatus: status, durationMs });
    return { payload, ...cachePolicy(response.headers, receivedAt), receivedAt, retryAfter, durationMs, httpStatus: status };
  } catch (error) {
    const failure = error instanceof ProviderError ? error
      : new ProviderError(signal.aborted || error?.name === "TimeoutError" ? "timeout" : "network_error");
    log?.({ event: "upstream", provider, httpStatus: status, durationMs: now() - start, reason: failure.reason });
    throw failure;
  }
}
