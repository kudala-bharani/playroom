import { rolldown } from "rolldown";
import { mkdir } from "node:fs/promises";

await mkdir("build/rooms", { recursive: true });
const bundle = await rolldown({
  input: "api/rooms.js",
  platform: "node",
  external: ["pg-native"],
});
try {
  await bundle.write({
    file: "build/rooms/index.mjs",
    format: "esm",
    codeSplitting: false,
  });
} finally {
  await bundle.close();
}
