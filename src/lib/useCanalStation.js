import { useSearchParams } from "react-router-dom";
import { MONITORING } from "@/config";
import { useOverview } from "@/data/queries";

export function useCanalStation() {
  const query = useOverview();
  const [params, setParams] = useSearchParams();
  const selectedId = Number(params.get("station") ?? MONITORING.primaryStationId);
  const stations = query.data?.value.stations ?? [];
  const station = stations.find(({ id }) => id === selectedId) ?? stations[0];

  function selectStation(id) {
    const nextParams = new URLSearchParams(params);
    nextParams.set("station", String(id));
    setParams(nextParams, { replace: true });
  }

  return { query, stations, station, selectStation };
}
