import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;

export function useSceneClock() {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      timer = window.setTimeout(update, MINUTE_MS - time % MINUTE_MS);
    }

    update();
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return now;
}
