import { useQuery } from "@tanstack/react-query";
import { MONITORING_POLL_MS } from "../config.js";
import { SCENE_RAIN_PATH, SCENE_RAIN_SITES, sceneRainStatus } from "../lib/sceneRain.js";

export function useSceneRain(site, now) {
  const station = SCENE_RAIN_SITES[site];
  const result = useQuery({
    queryKey: ["scene-rain", site],
    enabled: !!station,
    queryFn: async ({ signal }) => {
      const url = SCENE_RAIN_PATH + "?" + new URLSearchParams({ site });
      const response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      });
      if (!response.ok || !response.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
        throw new Error("โหลดข้อมูลฝน 5 นาทีไม่สำเร็จ");
      }
      return response.json();
    },
    staleTime: MONITORING_POLL_MS,
    refetchInterval: MONITORING_POLL_MS,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  return { ...sceneRainStatus(station ? result : {}, now), name: station?.name };
}
