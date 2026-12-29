import { build } from "vite";
import { writeFile } from "node:fs/promises";

// These are public browser addresses. Never pass a database URI here.
function publicUrl(name) {
  const value = process.env[name];
  if (!value) throw new Error("Set " + name + " before running the Pages build");
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === "https:" || (local && url.protocol === "http:"))) {
    throw new Error(name + " must be a public HTTPS address without credentials or query parameters");
  }
  return url;
}
const site = publicUrl("PLAYROOM_SITE_URL");
const api = publicUrl("VITE_ROOMS_URL");
if (!site.pathname.endsWith("/") || api.pathname !== "/api/rooms") {
  throw new Error("The site URL must end in / and the room endpoint in /api/rooms");
}

const policy = [
  "default-src 'self'", "script-src 'self'", "worker-src 'self'",
  "connect-src 'self' " + api.origin + " " + api.origin.replace(/^http/, "ws"), "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:", "font-src 'self'", "object-src 'none'",
  "base-uri 'none'", "form-action 'self'",
].join("; ");

await build({
  base: site.pathname,
  build: { outDir: "build/pages", emptyOutDir: true },
  plugins: [{
    name: "playroom-standalone-pages",
    transformIndexHtml() {
      return [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" },
        { tag: "meta", attrs: { property: "og:image", content: new URL("playroom.png", site).href } },
        { tag: "meta", attrs: { property: "og:image:alt", content: "The Playroom game library" } },
        { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" } },
      ];
    },
  }],
});
await writeFile("build/pages/.nojekyll", "");
