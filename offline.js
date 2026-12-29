const version = "cf1798f6c37cdbe5";
const resources = ["./","favicon.svg","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable.png","fonts/fredoka.woff2","fonts/nunito.woff2","assets/MergeMatch-DvxAsZQN.js","assets/PackMatch-DzSYfEiM.js","assets/PartyMatch-CawIUqeq.js","assets/PartyMatch-DoBNRZtc.css","assets/RallyMatch-JhjNQENe.js","assets/RallySession-IzEUsKS5.js","assets/WatchRace-CF12Yyx_.js","assets/WatchRace-k0jxv7Kc.css","assets/WordMatch-lwp3wtw9.js","assets/bot-worker-B2Xd9cEJ.js","assets/chess-worker-DQbI3AVO.js","assets/chessBot-PiwRbKpV.js","assets/delete-UFhMce4w.js","assets/disc-worker-B-vcNNsh.js","assets/discBot-RabLdPQ5.js","assets/index-BEmSIQxK.css","assets/index-BSqpoajA.js","assets/page-6la26Q1R.js","assets/useKeyboardViewport-DRlK5WTq.js"];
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
