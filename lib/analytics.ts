import type { GameId, TableMode } from "./local";

// Use Umami's public send API. No third-party script can read the room or
// listen to history changes, form entries, moves or guesses.
const endpoint = "https://gateway.umami.is/api/send";
const campaignKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

function disabled() {
  const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (!navigator.onLine || privacy.globalPrivacyControl || ["1", "yes"].includes(navigator.doNotTrack ?? "")) return true;
  try { return !!localStorage.getItem("umami.disabled"); } catch { return true; }
}

export function entryURL(page: URL, site: string) {
  const canonical = new URL(site);
  canonical.search = "";
  const path = canonical.pathname;
  if (page.origin !== canonical.origin || ![path, path + "index.html"].includes(page.pathname)) return;
  // Private invites always count as plain visits. Only campaign labels
  // survive on other links. Never pass the browser's URL or query through.
  if (!page.searchParams.has("room")) {
    for (const key of campaignKeys) {
      const value = page.searchParams.get(key);
      if (value && /^[a-z0-9_-]{1,64}$/i.test(value)) canonical.searchParams.set(key, value);
    }
  }
  return path + canonical.search;
}

export function sourceOrigin(referrer: string, origin: string) {
  try {
    const from = new URL(referrer);
    if (from.origin !== origin && ["http:", "https:"].includes(from.protocol)) return from.origin;
  } catch { /* An empty or unavailable referrer means direct traffic. */ }
  return "";
}

export function measureVisit() {
  const config = document.querySelector<HTMLMetaElement>('meta[name="playroom-umami"]');
  if (!config?.content || !config.dataset.site || disabled()) return;
  const url = entryURL(new URL(location.href), config.dataset.site);
  if (!url) return;
  const visit = {
    website: config.content, hostname: location.hostname, title: "Playroom", url,
    tag: "playroom", salt: "playroom", referrer: sourceOrigin(document.referrer, location.origin),
    language: navigator.language, screen: window.screen.width + "x" + window.screen.height,
  };
  async function send(game?: { game: GameId; mode: TableMode }) {
    if (disabled()) return false;
    const payload = game ? { ...visit, name: "playroom_first_game", data: game } : visit;
    try {
      const response = await fetch(endpoint, {
        method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "event", payload }),
      });
      return response.ok;
    } catch { return false; }
  }
  // Don't count a speculative preload. Keep a deep-linked game in the
  // same visit by waiting for its pageview, without delaying the game.
  const pageview = (document as Document & { prerendering?: boolean }).prerendering
    ? new Promise<boolean>(resolve => {
        document.addEventListener("prerenderingchange", () => resolve(send()), { once: true });
      })
    : send();
  let recorded = false;
  return (game: GameId, mode: TableMode) => {
    if (recorded || !["local", "solo", "online"].includes(mode)) return;
    recorded = true;
    void pageview.then(ok => { if (ok) void send({ game, mode }); });
  };
}
