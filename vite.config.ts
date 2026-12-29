import { readFileSync } from "node:fs";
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
