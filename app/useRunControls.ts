import { useEffect, useEffectEvent } from "react";

// Pause on rotation before the controls move under a player's thumb.
// Browser bars opening or closing shouldn't interrupt a run.
export function useRunControls(key: (event: KeyboardEvent) => void, stop: () => void) {
  const press = useEffectEvent(key);
  const pause = useEffectEvent(stop);
  useEffect(() => {
    const portrait = window.matchMedia("(orientation: portrait)");
    const hidden = () => { if (document.hidden) pause(); };
    window.addEventListener("keydown", press);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    portrait.addEventListener("change", pause);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      portrait.removeEventListener("change", pause);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
}
