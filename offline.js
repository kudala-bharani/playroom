const version = "ad7f58336e786ac4";
const resources = ["./","favicon.svg","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable.png","fonts/fredoka.woff2","fonts/nunito.woff2","assets/MergeMatch-CmSARJh3.js","assets/PackMatch-BW2X-SLh.js","assets/PartyMatch-CDw4w5it.js","assets/PartyMatch-DoBNRZtc.css","assets/RallyMatch-BFieOpEm.js","assets/RallySession-BKqCZz4H.js","assets/WatchRace-C8p1tiMZ.js","assets/WatchRace-k0jxv7Kc.css","assets/WordMatch-DWOw4LBJ.js","assets/bot-worker-B2Xd9cEJ.js","assets/chess-worker-DQbI3AVO.js","assets/chessBot-BkfBAUPf.js","assets/delete-AZRhNQCJ.js","assets/disc-worker-B-vcNNsh.js","assets/discBot-BWIrkdSb.js","assets/index-BDhi_dew.js","assets/index-BEmSIQxK.css","assets/page-BiiGM_fd.js","assets/useKeyboardViewport-5WvAwy4o.js"];
// The build prepends a content version and a list of public assets. Online
// rooms, query strings, player credentials and game states are never cached.
const root = self.registration.scope;
const prefix = "playroom:" + root + ":";
const store = prefix + version;
const files = new Set(resources.map(path => new URL(path, root).href));

self.addEventListener("install", event => {
  // Wait until every lazy game module and both fonts have loaded. Use the
  // browser's normal update lifecycle so open matches keep their old assets.
  event.waitUntil(caches.open(store).then(cache =>
    cache.addAll([...files].map(url => new Request(url, { cache: "reload" })))
  ));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== store)
    .map(key => caches.delete(key)))));
});

async function openGame(request) {
  // Navigation uses the latest HTML whenever possible. Even an offline
  // invitation opens the app so its owner can try joining after reconnecting.
  try {
    const page = await fetch(request, { signal: AbortSignal.timeout(5000) });
    if (page.ok || page.status < 500) return page;
  } catch { /* Fall back to this release's clean start page. */ }
  return (await caches.match(root,{cacheName:store})) ?? Response.error();
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(root)) return;
  const url = new URL(request.url);
  if (request.mode === "navigate" && (url.origin + url.pathname === root ||
      url.origin + url.pathname === root + "index.html")) {
    event.respondWith(openGame(request));
  } else if (files.has(request.url) && request.url !== root) {
    event.respondWith(caches.match(request.url, {cacheName:store})
      .then(saved => saved || fetch(request)));
  }
});
