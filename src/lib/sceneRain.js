export const SCENE_RAIN_PATH = "/api/weather/rain";
export const SCENE_RAIN_SITES = {
  canal: { code: "RF.BKA.02", name: "จุดวัดฝนคลองบางบัว" },
  river: { code: "RF.PNK.03", name: "จุดวัดฝนปากคลองตลาด" },
};

export function sceneRainStatus({ data, isError, isPending }, now = Date.now()) {
  if (isPending) return { kind: "loading", isRaining: false };
  const observation = data?.observation;
  if (!isError && observation) {
    const { measuredAt, mm } = observation;
    const age = now - measuredAt;
    if (Number.isFinite(measuredAt) && Number.isFinite(mm) && mm >= 0 && age >= 0 && age <= 15 * 60_000) {
      const isRaining = mm > 0;
      return { kind: isRaining ? "wet" : "dry", isRaining, measuredAt, mm };
    }
  }
  return { kind: "unavailable", isRaining: false };
}
