// Start a local preview with PLAYROOM_LIVE=1 npm start, then run npm run test:live.
// Track versions and action counts only. Never print messages or seat credentials.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const base = new URL("/", process.env.PLAYROOM_URL ?? "http://localhost:5173/");
assert.ok(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
  && !base.username && !base.password, "Live checks require a local preview");
const endpoint = new URL("/api/rooms", base).href;
const socketURL = "ws://" + base.host + "/api/rooms";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const failures = new Set();

async function until(ready, label) {
  const limit = Date.now() + 15000;
  while (!ready()) {
    assert.equal(failures.size, 0, [...failures].join(", "));
    assert.ok(Date.now() < limit, label + " timed out. Start the preview with PLAYROOM_LIVE=1.");
    await delay(50);
  }
}

async function player(browser) {
  const context = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce" });
  await context.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", { value: undefined });
    if (location.protocol === "http:") localStorage.setItem("playroom.sound", "off");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const client = { page, writes: [], polls: 0, httpReads: new Set(), blocked: false, retries: 0, link: null };
  page.on("pageerror", () => failures.add("Unexpected page error"));
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base.origin || url.pathname.includes("/sounds/")) {
      failures.add("Unexpected external or sound request");
      return route.abort();
    }
    if (url.href === endpoint) {
      if (request.method() !== "POST") failures.add("Expected HTTP POST");
      else if (request.postDataJSON().action === "sync") client.polls++;
      else client.writes.push(request.postDataJSON().action);
    }
    return route.continue();
  });
  page.on("response", async response => {
    if (response.url() !== endpoint || response.request().postDataJSON().action !== "sync") return;
    const body = await response.json().catch(() => null);
    if (response.ok() && body) client.httpReads.add(body.version);
  });

  // Forward real traffic unmodified. Closing just the guest's socket leaves
  // its HTTP connection available throughout the outage.
  await context.routeWebSocket("**/*", socket => {
    if (socket.url() !== socketURL) {
      failures.add("Expected the local room socket with no query string");
      return socket.close();
    }
    if (client.blocked) {
      client.retries++;
      return socket.close();
    }
    const server = socket.connectToServer();
    const snapshots = new Set(), hints = new Set();
    client.link = { snapshots, hints, close: () => Promise.all([socket.close(), server.close()]) };
    socket.onMessage(data => {
      try {
        const request = JSON.parse(data);
        if (request.action !== "sync" || !Number.isSafeInteger(request.id) || !request.code || !request.token)
          failures.add("Expected a room sync subscription");
      } catch { failures.add("Invalid subscription"); }
      server.send(data);
    });
    server.onMessage(data => {
      try {
        const frame = JSON.parse(data);
        const { body } = frame;
        if (Number.isSafeInteger(frame.version) && Object.keys(frame).length === 1) hints.add(frame.version);
        else if (Number.isSafeInteger(frame.id) && frame.status === 200 && Number.isSafeInteger(body?.version)
          && (body.unchanged ? Array.isArray(body.members) : body.night && body.position))
          snapshots.add(body.version);
        else failures.add("Unexpected socket reply");
      } catch { failures.add("Invalid socket JSON"); }
      socket.send(data);
    });
  });
  return client;
}

async function submit(control, action) {
  const [response] = await Promise.all([
    control.page().waitForResponse(r => r.url() === endpoint && r.request().postDataJSON().action === action),
    control.click(),
  ]);
  assert.equal(response.status(), 200, "HTTP " + action);
  const { version } = await response.json();
  assert.ok(Number.isSafeInteger(version));
  return version;
}

async function received(client, version) {
  if (client.blocked) await until(() => client.httpReads.has(version), "HTTP fallback");
  else await until(() => client.link?.snapshots.has(version), "Live update");
}

async function check(browser) {
  const players = await Promise.all([player(browser), player(browser)]);
  const [host, guest] = players;
  const a = host.page, b = guest.page;
  await a.goto(base.href);
  await button(a, "Enable sound").waitFor();
  await button(a, "Game night").click();
  await a.locator(".night-input").fill("Milo");
  const created = await submit(button(a, "Create room"), "create");
  await received(host, created);
  await a.locator(".night-picker").waitFor();
  await b.goto(a.url());
  await button(b, "Enable sound").waitFor();
  await b.locator(".join-name").fill("Cleo");
  const joined = await submit(b.locator(".join-form button"), "join");
  for (const client of players) {
    await received(client, joined);
    for (const name of ["Milo", "Cleo"])
      await client.page.locator(".night-roster li").filter({ hasText: name }).waitFor();
  }
  await button(a, "Choose Tic-Tac-Toe").click();
  const start = await submit(button(a, "Start game"), "switch");
  await received(guest, start);
  await Promise.all(players.map(c => c.page.locator(".match-tic").waitFor()));

  // Allow any initial HTTP request to settle. Sample longer than both
  // players' normal polling intervals, including the slower active seat.
  await delay(800);
  const counts = players.map(c => c.polls);
  await delay(4000);
  assert.deepEqual(players.map(c => c.polls), counts, "Idle live clients should not poll over HTTP");

  const board = new Map();
  async function verifyBoard() {
    for (const { page } of players) for (const [cell, mark] of board)
      await page.locator(`[data-move="${cell}"][aria-label*=", ${mark}"]`).waitFor();
  }
  async function move(who, cell) {
    const other = who === host ? guest : host;
    await who.page.locator(".turn").filter({ hasText: "Your turn" }).waitFor();
    const version = await submit(who.page.locator(`[data-move="${cell}"]`), "move");
    await received(other, version);
    board.set(cell, who === host ? "X" : "O");
    await verifyBoard();
  }
  await move(host, 0);
  await move(guest, 3);
  assert.deepEqual(players.map(c => c.polls), counts, "Moves should reach live peers over the socket");
  assert.ok(players.every(c => c.link.hints.size), "Both clients should receive version hints");
  console.log("Both live clients received room and move updates without idle HTTP polling.");

  const before = guest.link;
  guest.blocked = true;
  await before.close();
  await until(() => guest.retries > 0, "Socket retry");
  await move(host, 1);
  await move(guest, 4);
  guest.blocked = false;
  await until(() => guest.link !== before && guest.link.snapshots.size > 0, "Reconnection");
  await verifyBoard();
  await move(host, 2);
  await a.locator(".turn").filter({ hasText: "You win!" }).waitFor();
  await b.locator(".turn").filter({ hasText: "Milo wins!" }).waitFor();
  assert.deepEqual(host.writes, ["create", "switch", "move", "move", "move"]);
  assert.deepEqual(guest.writes, ["join", "move", "move"]);
  assert.deepEqual([...failures], []);
  console.log("HTTP fallback and automatic reconnection kept every move and the final result.");
}

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome", headless: true, args: ["--mute-audio"],
});
try { await check(browser); }
finally { await browser.close(); }
