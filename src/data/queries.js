import { useQuery } from "@tanstack/react-query";
import { MONITORING, REFRESH_MS } from "../config.js";
import { adaptHistory, adaptOverview, adaptRain, adaptRiver, adaptRoads } from "./adapters.js";
import { readLastKnown, storeLastKnown } from "./cache.js";
import { fetchPopnix, shouldRetry } from "./popnix.js";

function usePopnixQuery({ path, params = {}, adapt, enabled = true, hasMeasurements }) {
  const cacheKey = path + "?" + new URLSearchParams(params);
  const result = useQuery({
    queryKey: ["popnix", cacheKey],
    queryFn: async ({ signal }) => {
      const { payload, canPersist, ...metadata } = await fetchPopnix(path, params, signal);
      const value = adapt(payload);
      const record = { ...metadata, value };
      if (hasMeasurements(value) || !canPersist) storeLastKnown(cacheKey, record, canPersist);
      return record;
    },
    enabled,
    initialData: enabled ? () => readLastKnown(cacheKey) : undefined,
    initialDataUpdatedAt: 0,
    networkMode: "always",
    staleTime: (query) => query.state.data?.refreshMs ?? REFRESH_MS,
    refetchInterval: (query) => query.state.data?.refreshMs ?? REFRESH_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    retry: shouldRetry,
    retryDelay: 5_000,
  });
  if (result.isError && (!result.data || !hasMeasurements(result.data.value))) {
    const lastKnown = readLastKnown(cacheKey);
    if (lastKnown) return { ...result, data: lastKnown };
  }
  return result;
}

export function useOverview(enabled = true) {
  return usePopnixQuery({
    path: "/api_overview.php",
    params: { w: MONITORING.comparisonMinutes },
    adapt: adaptOverview,
    enabled,
    hasMeasurements: ({ stations }) => stations.some((station) => station.waterLevel !== null),
  });
}

export function useHistory(id, hours) {
  return usePopnixQuery({
    path: "/api_history.php",
    params: { id, h: hours },
    adapt: (payload) => adaptHistory(payload, id, hours),
    enabled: id !== null,
    hasMeasurements: ({ points }) => points.some((point) => point.waterLevel !== null),
  });
}

export function useRain(enabled = true) {
  return usePopnixQuery({
    path: "/api_rain.php",
    adapt: adaptRain,
    enabled,
    hasMeasurements: ({ stations }) => stations.some((station) => station.hour1 !== null || station.hour3 !== null || station.hour24 !== null),
  });
}

export function useMapLayer(layer) {
  const river = layer === "river";
  return usePopnixQuery({
    path: river ? "/api_river.php" : "/api_roads.php",
    adapt: river ? adaptRiver : adaptRoads,
    enabled: river || layer === "roads",
    hasMeasurements: ({ stations }) => stations.some((station) => (river ? station.waterLevel : station.depth) !== null),
  });
}
