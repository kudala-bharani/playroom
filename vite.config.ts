import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { localRooms } from "./server/local.mjs";

export default defineConfig({
  build: { license: { fileName: "THIRD_PARTY_LICENSES.md" } },
  plugins: [
    react(),
    {
      name: "playroom-local-rooms",
      configureServer: localRooms,
      configurePreviewServer: localRooms,
    },
    {
      name: "playroom-installed-games",
      apply: "build",
      writeBundle(options, bundle) {
        const dir = options.dir;
        if (!dir || !bundle["index.html"]) return;
        const worker = readFileSync("scripts/offline-worker.js", "utf8");
        const resources = [
          "./", "favicon.svg", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable.png",
          "fonts/fredoka.woff2", "fonts/nunito.woff2",
          ...Object.keys(bundle).filter(path => /^assets\/[-.\w]+\.(js|css)$/.test(path)).sort(),
        ];
        const hash = createHash("sha256").update(worker);
        for (const path of resources) {
          hash.update(path).update(readFileSync(join(dir, path === "./" ? "index.html" : path)));
        }
        const version = hash.digest("hex").slice(0, 16);
        writeFileSync(join(dir, "offline.js"),
          `const version = "${version}";\nconst resources = ${JSON.stringify(resources)};\n` + worker);
      },
    },
    {
      name: "playroom-recovery",
      apply: "build",
      generateBundle(_options, bundle) {
        this.emitFile({ type: "asset", fileName: "LICENSE.txt", source: readFileSync("LICENSE", "utf8") });
        const files = Object.values(bundle)
          .filter(chunk => chunk.type === "chunk" && chunk.fileName.startsWith("assets/"))
          .map(chunk => chunk.fileName);
        this.emitFile({ type: "asset", fileName: "playroom-recovery.json", source: JSON.stringify(files) });
      },
    },
  ],
});
