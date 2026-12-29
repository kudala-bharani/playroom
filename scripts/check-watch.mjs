// Exercise a real spectator as one game night switches through the catalogue.
// The local preview supplies its own in-memory room server.
import assert from "node:assert/strict";
import { canSeatFour, canTimeTurn, partyGames } from "../lib/gameOptions.js";
import { btn, open, room, run, shot } from "./board-browser.mjs";
import { games, measure, sizes } from "./mobile-layout.mjs";

const base = new URL("/", process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/");
const endpoint = new URL("api/rooms", base).href;

async function watch() {
  const page = await open(true);
  async function send(data) {
    const response = await page.request.post(endpoint, { data });
    assert.equal(response.status(), 200, data.action + " failed for " + (data.game ?? "room"));
    return response.json();
  }
  async function scores(label) {
    await btn(page, label).tap();
    await page.locator("dialog .night-roster").waitFor();
    await btn(page.getByRole("dialog"), "Close").tap();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }

  const host = await send({ action: "create", game: "lobby", night: true, name: "Scarlett James" });
  const { code, token } = host;
  const guests = [];
  for (const name of ["Alexandra May", "Woody Winters", "Greg Robertson"]) {
    guests.push(await send({ action: "join", code, name }));
  }
  const unexpected = [];
  page.on("request", request => {
    if (request.url() === endpoint && request.method() === "POST") {
      const { action } = request.postDataJSON();
      if (!["join", "sync"].includes(action)) unexpected.push(action);
    }
  });
  await page.goto(new URL("?room=" + code, base).href);
  await btn(page, "Enable sound").waitFor();
  await btn(page, "Watch instead").tap();
  const viewer = await room(page, r => r.game === "lobby" && !r.seat, "watch lobby");
  const id = viewer.night.me;
  assert.equal(viewer.night.members.find(m => m.id === id).watch, true);

  const failures = [];
  const screens = [...sizes, [568, 278], [711, 812], [1112, 812]];
  let title = "";
  for (const game of games) {
    // Keep all four human players online, even on a slow test machine.
    await Promise.all(guests.map(g => send({ action: "sync", code, token: g.token })));
    const { version, round, night } = await send({ action: "sync", code, token });
    const started = await send({
      action: "switch", code, token, version, round, stage: night.stage, game,
      players: canSeatFour(game) ? [1, 2, 3, 4] : [1, 2], bots: 0,
      clock: canTimeTurn(game) ? 60 : 0, limit: partyGames.includes(game) ? 0 : 3,
      seconds: 0,
    });
    const active = await room(page, r => r.night?.stage === started.night.stage && r.game === game, game);
    assert.equal(active.seat, 0);
    assert.equal(active.night.me, id);
    assert.equal(active.status, "playing");
    // Loading the next board can trail the room response by a render.
    await page.waitForFunction(previous => {
      const heading = document.querySelector(".watching main h1")?.textContent;
      return heading && heading !== previous;
    }, title);
    title = await page.locator(".watching main h1").first().innerText();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of screens) {
      await page.setViewportSize({ width, height });
      const issues = await page.evaluate(measure);
      if (issues.length) failures.push({ game, width, height, issues });
      if (issues.length || width === 390 && height === 740) await shot(page, "watch-" + game + "-" + width + "x" + height);
    }
    await page.setViewportSize({ width: 568, height: 320 });
    await page.keyboard.press("ArrowRight");
    await scores("Room and scores");
    if (game === "chess") {
      await send({ action: "resign", code, token, version: started.version, round: started.round, stage: started.night.stage });
      await room(page, r => r.game === game && r.status === "ended", "end-of-round standings");
      await scores("Game night scores");
    }
  }
  assert.deepEqual(unexpected, [], "A spectator sent a game action");
  assert.deepEqual(failures, []);
  await page.close();
  console.log("Watched", games.length, "games in one room across", screens.length, "touch viewports.");
}

await run({ watch });
