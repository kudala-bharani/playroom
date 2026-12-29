import { acceptsLive, advertiseLive, liveRooms } from "../server/live.js";
import { attachDatabasePool, upgradeWebSocket } from "@neon/functions";
import { Pool } from "pg";
import { roomEndpoint } from "../server/http.js";
import { postgresRooms } from "../server/postgres.js";

let db, live;

function database() {
  if (db) return db;
  // A Neon Function receives an owner URL automatically. Require the dedicated
  // app login there. A same-origin Node host may supply its own DATABASE_URL.
  const connectionString = process.env.ROOMS_DATABASE_URL ||
    (!process.env.NEON_BRANCH_ID && process.env.DATABASE_URL);
  if (!connectionString) return undefined;
  const pool = new Pool({
    connectionString,
    max: 4,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    query_timeout: 6000,
  });
  attachDatabasePool(pool, { onUnexpectedError: () => console.error("Room database connection lost") });
  db = postgresRooms(async (text, values) => (await pool.query(text, values)).rows);
  if (process.env.NEON_BRANCH_ID && process.env.PLAYROOM_ORIGIN) live = liveRooms(db);
  return db;
}

export default {
  async fetch(request) {
    const db = database();
    const origin = process.env.PLAYROOM_ORIGIN;
    if (request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      if (!live || !acceptsLive(request, origin)) return new Response(null, {status:403});
      try {
        const { socket, response } = upgradeWebSocket(request);
        live.accept(socket);
        return response;
      } catch { return new Response(null, {status:503}); }
    }
    const result = await roomEndpoint(request, db, origin);
    return live && result.ok && request.method === "POST" ? advertiseLive(result) : result;
  },
};
