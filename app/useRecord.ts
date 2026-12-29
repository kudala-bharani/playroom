import { useEffect, useState } from "react";

function readRecord(key: string, minimum: number) {
  try {
    const raw = localStorage.getItem(key);
    const n = Number(raw);
    if (raw !== null && Number.isSafeInteger(n) && n >= minimum) return n;
  } catch {}
  return null;
}

export function useRecord(key: string, score: number | null, lower = false, minimum = 0) {
  const [best, setBest] = useState(() => readRecord(key, minimum));
  useEffect(() => {
    const read = () => {
      let value = readRecord(key, minimum);
      if (score !== null && (value === null || (lower ? score < value : score > value))) {
        value = score;
        try { localStorage.setItem(key, String(value)); } catch {}
      }
      setBest(value);
    };
    const refresh = (event: StorageEvent) => { if (event.key === key) read(); };
    read();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [key, score, lower, minimum]);
  // Show a newly earned best on the result frame, before the storage effect runs.
  return score !== null && (best === null || (lower ? score < best : score > best)) ? score : best;
}
