import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import { handleRoomRequest } from "../lib/rooms.js";

// Local matches never use the hosted database, even if DATABASE_URL is set.
export function localRooms(server) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../db/001_rooms.sql", import.meta.url), "utf8"));
  server.httpServer?.once("close", () => sqlite.close());
  const db = {
    prepare(text) {
      const query = sqlite.prepare(text);
      return {
        bind: (...args) => ({
          run: () => query.run(...args),
          first: () => query.get(...args) ?? null,
        }),
      };
    },
  };
  server.middlewares.use(async (req, res, next) => {
    if (req.url?.split("?")[0] !== "/api/rooms") return next();
    try {
      const request = new Request("http://localhost/api/rooms", {
        method: req.method,
        headers: req.headers,
        body: req.method === "POST" ? Readable.toWeb(req) : undefined,
        duplex: "half",
      });
      const response = await handleRoomRequest(request, db);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  });
}
