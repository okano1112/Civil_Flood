export function maxAgeSeconds(cacheControl) {
  return Number(cacheControl?.match(/(?:^|,)\s*max-age=(\d+)/i)?.[1] ?? 0);
}

export function retryAfterMs(value, now) {
  if (value && /^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : 0;
}
