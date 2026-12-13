import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;
const NO_DEADLINES = [];

export function useSceneClock(deadlines = NO_DEADLINES) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      const nextDeadline = deadlines.find((deadline) => deadline > time) ?? Infinity;
      timer = window.setTimeout(update, Math.min(MINUTE_MS - time % MINUTE_MS, nextDeadline - time));
    }

    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [deadlines]);

  return now;
}
