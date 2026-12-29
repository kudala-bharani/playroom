import { neon } from "@neondatabase/serverless";
import { handleRoomRequest } from "../lib/rooms.js";
import { postgresRooms } from "../server/postgres.js";

let db;

export default {
  async fetch(request) {
    if (!db && process.env.DATABASE_URL) {
      const sql = neon(process.env.DATABASE_URL);
      db = postgresRooms((text, values) => sql.query(text, values));
    }
    return handleRoomRequest(request, db);
  },
};
