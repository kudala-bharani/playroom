import { useEffect, useRef, useState } from "react";

// Only count time spent looking at the puzzle. Accumulating elapsed
// milliseconds avoids losing the partial second on every pause.
export function useTimer(initial: number, running: boolean) {
  const [seconds, setSeconds] = useState(initial);
  const elapsed = useRef(initial * 1000);
  useEffect(() => {
    if (!running) return;
    let since = performance.now();
    let timer = 0;
    const stop = () => {
      if (!timer) return;
      window.clearInterval(timer);
      timer = 0;
      elapsed.current += performance.now() - since;
    };
    const start = () => {
      if (document.hidden || timer) return;
      since = performance.now();
      timer = window.setInterval(() => {
        setSeconds(Math.floor((elapsed.current + performance.now() - since) / 1000));
      }, 250);
    };
    const change = () => document.hidden ? stop() : start();
    start();
    document.addEventListener("visibilitychange", change);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", change);
    };
  }, [running]);
  return seconds;
}
