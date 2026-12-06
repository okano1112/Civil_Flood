import { useQuery } from "@tanstack/react-query";
import { MONITORING, REFRESH_MS } from "../config.js";
import { findPopnixEndpoint, POPNIX_API } from "../data-sources.js";
import { adaptHistory, adaptOverview, adaptRain, adaptRiver, adaptRoads } from "./adapters.js";
import { readLastKnown, storeLastKnown } from "./cache.js";
import { fetchPopnix, shouldRetry } from "./popnix.js";

export function popnixQueryOptions({ path, params = {}, adapt, enabled = true, hasMeasurements }) {
  // ใช้คีย์เดิมเพื่อให้ยังอ่านข้อมูลที่บันทึกก่อนเปลี่ยน URL ได้
  const cachePath = findPopnixEndpoint(path)?.legacyPath ?? path;
  const cacheKey = cachePath + "?" + new URLSearchParams(params);
  const queryKey = ["popnix", cacheKey];

  async function loadReading({ signal, client }) {
    const { payload, canPersist, ...metadata } = await fetchPopnix(path, params, signal);
    if (!canPersist) storeLastKnown(cacheKey, undefined, false);

    const value = adapt(payload);
    const record = { ...metadata, value };
    if (hasMeasurements(value)) {
      if (canPersist) storeLastKnown(cacheKey, record, true);
      return record;
    }

    // หากต้นทางส่งชุดว่าง ให้ใช้ค่าล่าสุดที่เคยวัดและขึ้นป้ายข้อมูลเก่า
    let lastKnown = client.getQueryData(queryKey);
    if (!lastKnown || !hasMeasurements(lastKnown.value)) {
      lastKnown = readLastKnown(cacheKey);
    }
    if (!lastKnown) return record;
    return { ...lastKnown, refreshMs: metadata.refreshMs, restored: true };
  }

  return {
    queryKey,
    queryFn: loadReading,
    enabled,
    initialData: enabled ? () => readLastKnown(cacheKey) : undefined,
    initialDataUpdatedAt: 0,
    networkMode: "always",
    staleTime: (query) => query.state.data?.refreshMs ?? REFRESH_MS,
    refetchInterval: (query) => Math.max(query.state.data?.refreshMs ?? REFRESH_MS, (query.state.error?.retryAt ?? 0) - Date.now()),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: shouldRetry,
    retryDelay: 5_000,
  };
}

function usePopnixQuery(options) {
  const queryOptions = popnixQueryOptions(options);
  const result = useQuery(queryOptions);
  if (!result.isError) return result;
  if (result.data && options.hasMeasurements(result.data.value)) return result;

  const lastKnown = readLastKnown(queryOptions.queryKey[1]);
  if (!lastKnown) return result;
  return { ...result, data: lastKnown };
}

export function useOverview(enabled = true) {
  return usePopnixQuery({
    path: POPNIX_API.overview.path,
    params: { w: MONITORING.comparisonMinutes },
    adapt: adaptOverview,
    enabled,
    hasMeasurements: ({ stations }) => stations.some((station) => station.waterLevel !== null),
  });
}

export function useHistory(id, hours) {
  return usePopnixQuery({
    path: POPNIX_API.history.path,
    params: { id, h: hours },
    adapt: (payload) => adaptHistory(payload, id, hours),
    enabled: id !== null,
    hasMeasurements: ({ points }) => points.some((point) => point.waterLevel !== null),
  });
}

export function useRain(enabled = true) {
  return usePopnixQuery({
    path: POPNIX_API.rain.path,
    adapt: adaptRain,
    enabled,
    hasMeasurements: ({ stations }) => stations.some((station) => station.hour1 !== null || station.hour3 !== null || station.hour24 !== null),
  });
}

export function useRiver(enabled = true) {
  return usePopnixQuery({
    path: POPNIX_API.river.path,
    adapt: adaptRiver,
    enabled,
    hasMeasurements: ({ stations }) => stations.some((station) => station.waterLevel !== null),
  });
}

export function useRoads(enabled = true) {
  return usePopnixQuery({
    path: POPNIX_API.roads.path,
    adapt: adaptRoads,
    enabled,
    hasMeasurements: ({ stations }) => stations.some((station) => station.depth !== null),
  });
}
