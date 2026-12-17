export function waterStatus({ waterLevel, watchLevel, warningLevel, criticalLevel, verticalDatum }) {
  const warningKnown = Number.isFinite(warningLevel);
  const criticalKnown = Number.isFinite(criticalLevel);
  if (!verticalDatum || (warningKnown && criticalKnown && warningLevel > criticalLevel)) return "unknown";
  if (criticalKnown && waterLevel >= criticalLevel) return "critical";
  if (warningKnown && waterLevel >= warningLevel) return "warning";
  if (Number.isFinite(watchLevel) && (!warningKnown || watchLevel < warningLevel) && waterLevel >= watchLevel) return "watch";
  return warningKnown ? "normal" : "unknown";
}
