import { createContext, useContext } from "react";

// Overrides belong only to the authorized /simulation route tree.
export const DebugContext = createContext(null);
export const useDebug = () => useContext(DebugContext);
export const debugPath = (path) => path === "/" ? "/simulation" : "/simulation" + path;
const unchanged = (path) => path;
export function useMonitoringPath() {
  return useDebug() ? debugPath : unchanged;
}
