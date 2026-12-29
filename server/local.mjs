import { WebSocketServer } from "ws";
import { acceptsLive, advertiseLive, liveRooms } from "./live.js";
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
  const enabled = process.env.PLAYROOM_LIVE === "1" && !!server.httpServer;
  if (enabled) {
    const live = liveRooms(db);
    const sockets = new WebSocketServer({ noServer:true, maxPayload:1024 });
    server.httpServer.on("upgrade", (req, socket, head) => {
      if (req.url?.split("?")[0] !== "/api/rooms") return; // Let Vite handle HMR.
      const site = (req.socket.encrypted ? "https://" : "http://") + req.headers.host;
      try {
        const request = new Request(new URL(req.url, site), { method:req.method, headers:req.headers });
        if (!acceptsLive(request, site)) return socket.destroy();
        sockets.handleUpgrade(req, socket, head, ws => live.accept(ws));
      } catch { socket.destroy(); }
    });
    server.httpServer.once("close", () => {
      for (const socket of sockets.clients) socket.terminate();
      sockets.close();
    });
  }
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
      if (enabled && response.ok) advertiseLive(response);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  });
}
