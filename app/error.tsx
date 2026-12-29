import { useState } from "react";

// WebKit can retain a failed module request across a reload. Revalidate missing
// game files without downloading the dictionary or slowing down normal visits.
async function recheckModules() {
  const signal = AbortSignal.timeout(3200);
  const response = await fetch(import.meta.env.BASE_URL + "playroom-recovery.json", { cache: "no-store", signal });
  if (!response.ok) return;
  const files: string[] = await response.json();
  const loaded = new Set(performance.getEntriesByType("resource")
    .filter(item => (item as PerformanceResourceTiming).decodedBodySize > 0)
    .map(item => item.name));
  await Promise.allSettled(files.map(file => {
    if (!/^assets\/[\w.-]+\.js$/.test(file)) return;
    const url = new URL(import.meta.env.BASE_URL + file, location.origin);
    if (!loaded.has(url.href)) return fetch(url, { method: "HEAD", cache: "reload", signal });
  }));
}

export default function LoadError() {
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  async function retry(home: boolean) {
    if (busy) return;
    if (!navigator.onLine) {
      setOffline(true);
      return;
    }
    setBusy(true);
    // A changed deployment or an unavailable manifest still needs a fresh page.
    try { await recheckModules(); } catch {}
    if (home) window.location.assign(import.meta.env.BASE_URL);
    else window.location.reload();
  }
  return <main className="waiting">
    <section className="panel" aria-labelledby="load-title">
      <h1 id="load-title">Playroom couldn’t load</h1>
      <p role="status">{busy ? "Trying again…" : offline ? "You’re offline. Reconnect and try again." :
        "Check your connection and reload to try again."}</p>
      <div className="confirm-row">
        <button className="pill light" disabled={busy} onClick={() => retry(true)}>All games</button>
        <button className="pill dark" disabled={busy} onClick={() => retry(false)}>Reload</button>
      </div>
    </section>
  </main>;
}
