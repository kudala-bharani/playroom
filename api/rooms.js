import { attachDatabasePool } from "@neon/functions";
import { Pool } from "pg";
import { roomEndpoint } from "../server/http.js";
import { postgresRooms } from "../server/postgres.js";

let db;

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
  return db;
}

export default {
  async fetch(request) {
    return roomEndpoint(request, database(), process.env.PLAYROOM_ORIGIN);
  },
};
