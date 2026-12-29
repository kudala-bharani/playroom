import test from "node:test";
import assert from "node:assert/strict";
import { postgresRooms } from "../server/postgres.js";

test("PostgreSQL binds room values separately and converts millisecond timestamps", async () => {
  const calls = [];
  const db = postgresRooms(async (text, values) => {
    calls.push({ text, values });
    return [{ host_seen: "1802000000100", guest_seen: null, expires: "1802007200100", version: 2 }];
  });
  const value = JSON.stringify({ clue: "What's next?" });
  const stored = await db.prepare("UPDATE rooms SET match_json = ? WHERE code = ? RETURNING *")
    .bind(value, "ABCDEF").first();
  assert.deepEqual(calls, [{
    text: "UPDATE rooms SET match_json = $1 WHERE code = $2 RETURNING *",
    values: [value, "ABCDEF"],
  }]);
  assert.deepEqual(stored, { host_seen: 1802000000100, guest_seen: null, expires: 1802007200100, version: 2 });
});

test("PostgreSQL supports empty results, expiry cleanup, and double-digit parameter numbers", async () => {
  const calls = [];
  const db = postgresRooms(async (text, values) => { calls.push({ text, values }); return []; });
  const params = Array.from({ length: 13 }, (_, i) => i);
  assert.equal(await db.prepare("SELECT " + params.map(() => "?").join(",")).bind(...params).first(), null);
  assert.ok(calls[0].text.endsWith("$9,$10,$11,$12,$13"));
  await db.prepare("DELETE FROM rooms WHERE expires <= ?").bind(123).run();
  assert.deepEqual(calls[1], { text: "DELETE FROM rooms WHERE expires <= $1", values: [123] });
  assert.throws(() => db.prepare("SELECT ?").bind(), /number of room parameters/);
  assert.equal(calls.length, 2);
});
