import assert from "node:assert/strict";
import test from "node:test";
import { fixture } from "./roomFixture.js";
import { roomEndpoint } from "../server/http.js";

const site = "https://games.example";
const api = "https://rooms.example/api/rooms";
function browser(origin = site, message = { action: "create", game: "tic" }) {
  return new Request(api, {
    method: "POST",
    headers: { Origin: origin, "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
}

test("Cross-origin requests require an exact site match, including on preflight", async t => {
  const { db, sqlite } = fixture(t);
  for (const origin of ["null", site + ".invalid", "http://games.example", site + ":8080"]) {
    for (const req of [browser(origin), new Request(api, { method: "OPTIONS", headers: { Origin: origin } })]) {
      const r = await roomEndpoint(req, db, site);
      assert.equal(r.status, 403);
      assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
    }
  }
  assert.equal((await roomEndpoint(browser(), db)).status, 400);
  const preflight = await roomEndpoint(new Request(api, { method: "OPTIONS", headers: {
    Origin: site, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type",
  } }), db, site);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), site);
  assert.equal(preflight.headers.get("Access-Control-Allow-Methods"), "POST");
  assert.equal(preflight.headers.get("Access-Control-Allow-Credentials"), null);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM rooms").get().n, 0);
});

test("Approved browsers can play but the site origin alone grants no seat", async t => {
  const { db } = fixture(t);
  const create = await roomEndpoint(browser(), db, site);
  assert.equal(create.status, 200);
  assert.equal(create.headers.get("Access-Control-Allow-Origin"), site);
  assert.match(create.headers.get("Cache-Control"), /no-store/);
  const { code, token } = await create.json();
  const denied = await roomEndpoint(browser(site, { action: "sync", code }), db, site);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("Access-Control-Allow-Origin"), site);
  assert.equal((await denied.json()).room, undefined);
  const sync = await roomEndpoint(browser(site, { action: "sync", code, token }), db, site);
  assert.equal((await sync.json()).seat, 1);
});

test("Unrelated paths, cross-site calls without an origin, and offline storage fail cleanly", async t => {
  const { db } = fixture(t);
  assert.equal((await roomEndpoint(new Request(api + "/admin"), db, site)).status, 404);
  const stripped = browser();
  stripped.headers.delete("origin");
  assert.equal((await roomEndpoint(stripped, db, site)).status, 403);
  const offline = await roomEndpoint(browser(), undefined, site);
  assert.equal(offline.status, 503);
  assert.equal(offline.headers.get("Access-Control-Allow-Origin"), site);
  assert.equal((await offline.json()).error, "unavailable");
});
