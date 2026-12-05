import { useQuery } from "@tanstack/react-query";
import { MONITORING, REFRESH_MS } from "../config.js";
import { POPNIX_API } from "../data-sources.js";
import { adaptHistory, adaptOverview, adaptRain, adaptRiver, adaptRoads } from "./adapters.js";
import { readLastKnown, storeLastKnown } from "./cache.js";
import { fetchPopnix, shouldRetry } from "./popnix.js";

export function popnixQueryOptions({ path, params = {}, adapt, enabled = true, hasMeasurements }) {
  const cacheKey = path + "?" + new URLSearchParams(params);
  return {
    queryKey: ["popnix", cacheKey],
    queryFn: async ({ signal, client, queryKey }) => {
      const { payload, canPersist, ...metadata } = await fetchPopnix(path, params, signal);
      if (!canPersist) storeLastKnown(cacheKey, undefined, false);
      const value = adapt(payload);
      const record = { ...metadata, value };

      if (hasMeasurements(value)) {
        if (canPersist) storeLastKnown(cacheKey, record, true);
        return record;
      }

      const previous = client.getQueryData(queryKey);
      const lastKnown = previous && hasMeasurements(previous.value) ? previous : readLastKnown(cacheKey);
      return lastKnown ? { ...lastKnown, refreshMs: metadata.refreshMs, restored: true } : record;
    },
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
  const { hasMeasurements } = options;
  if (result.isError && (!result.data || !hasMeasurements(result.data.value))) {
    const lastKnown = readLastKnown(queryOptions.queryKey[1]);
    if (lastKnown) return { ...result, data: lastKnown };
  }
  return result;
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

export function useMapLayer(layer) {
  const river = layer === "river";
  return usePopnixQuery({
    path: river ? POPNIX_API.river.path : POPNIX_API.roads.path,
    adapt: river ? adaptRiver : adaptRoads,
    enabled: river || layer === "roads",
    hasMeasurements: ({ stations }) => stations.some((station) => (river ? station.waterLevel : station.depth) !== null),
  });
}
