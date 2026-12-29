// Run against a local dev server or a production build with npm start.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright-core";
import { screens } from "./screen-sizes.mjs";
import { choosePawn } from "../lib/ludo.js";

const base = new URL("/", process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/").href;
const desktop = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome", headless: true, args: ["--mute-audio"],
});
const mobile = process.env.WEBKIT ? await webkit.launch({ headless: true }) : desktop;
const output = process.env.SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const errors = [];
const pages = new Set();
const rooms = new Map();
const btn = (p, name) => p.getByRole("button", { name, exact:true });
const wait = (p, selector, hasText) => p.locator(selector).filter({ hasText }).first().waitFor();
const shot = async (p, name) => {
  if (output) await p.screenshot({ path: output + "/" + name + ".png", fullPage: true });
};

async function open(phone = false, rolls = [], motion = false) {
  const p = await (phone ? mobile : desktop).newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    isMobile: phone, hasTouch: phone, reducedMotion: motion ? "no-preference" : "reduce",
  });
  p.setDefaultTimeout(11000);
  p.on("pageerror", error => errors.push(error.message));
  p.on("request", req => {
    if (!req.url().startsWith(base)) errors.push("Unexpected external request");
  });
  p.on("response", async response => {
    if (response.url() !== base + "api/rooms") return;
    const message = await response.json().catch(() => null);
    const state = response.ok() ? message : message?.room;
    if (state?.game && state.version >= (rooms.get(p)?.version ?? 0)) rooms.set(p, state);
  });
  p.on("close", () => { pages.delete(p); rooms.delete(p); });
  await p.addInitScript(faces => {
    Object.defineProperty(window, "AudioContext", { value: undefined });
    if (location.protocol.startsWith("http")) localStorage.setItem("playroom.sound", "off");
    if (!faces.length) return;
    // Only single-byte local rolls are scripted. Room dice always come from the server.
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = array => {
      if (array instanceof Uint8Array && array.length === 1 && faces.length) {
        array[0] = faces.shift() - 1;
        return array;
      }
      return original(array);
    };
  }, rolls);
  pages.add(p);
  return p;
}
async function home(p) {
  await p.goto(base);
  await btn(p, "Enable sound").waitFor();
  await btn(p, "Play Ludo").waitFor();
}
async function start(p, humans, bots, online = false) {
  await btn(p, "Play Ludo").click();
  await p.locator(".mode").nth(online ? 2 : humans === 1 ? 0 : 1).click();
  const choices = p.locator(".ludo-setup .segments");
  if (humans > 1) {
    await choices.first().getByText(String(humans), { exact:true }).click();
    assert.equal(await choices.last().locator("button:disabled").count(), humans - 2);
  }
  if (bots) await choices.last().getByText(bots + (bots === 1 ? " bot" : " bots"), { exact:true }).click();
  assert.equal(await p.locator(".lineup-piece").count(), humans + bots);
  await btn(p, online ? "Create room" : "Start game").click();
  await p.locator(online ? ".room-code" : ".pr-ludo").waitFor();
}
async function join(p, link, byCode) {
  if (byCode) {
    await home(p);
    await btn(p, "Join room").click();
    await p.locator("#invite-code").fill(new URL(link).searchParams.get("room").toLowerCase());
  } else {
    await p.goto(link);
    await btn(p, "Enable sound").waitFor();
    assert.equal(await p.locator("#invite-code").inputValue(), new URL(link).searchParams.get("room"));
  }
  await p.locator(".join-form button").click();
}
async function leave(p) {
  await p.locator(".nav-button").click();
  await btn(p, "Leave").click();
  await btn(p, "Play Ludo").waitFor();
}

async function waitForRoom(p, test, label) {
  const deadline = Date.now() + 16000;
  while (Date.now() < deadline) {
    const room = rooms.get(p);
    if (room && test(room)) return room;
    await p.waitForTimeout(35);
  }
  const previous = rooms.get(p);
  throw new Error("No update for " + label + ". Last version " + previous?.version +
    ", status " + previous?.status + ", turn " + previous?.position.turn);
}
async function playRoom(humans, bots, full = false) {
  const players = await Promise.all(Array.from({length:humans}, (_, i) => open(i % 2 === 1)));
  const [host, second] = players;
  await home(host);
  await start(host, humans, bots, true);
  const link = host.url();
  assert.match(link, /\?room=[A-HJ-NP-Z2-9]{6}$/);
  await shot(host, "waiting-" + humans + "-" + bots);
  for (let i = 1; i < humans; i++) {
    await join(players[i], link, i % 2 === 1);
    await players[i].locator(i + 1 < humans ? ".room-code" : ".pr-ludo").waitFor();
  }
  await Promise.all(players.map(async (p, i) => {
    await p.locator(".pr-ludo").waitFor();
    const room = await waitForRoom(p, r => r.status === "playing", "all seats joined");
    assert.equal(room.seat, i + 1);
    assert.equal(room.bots, bots);
    assert.equal(room.joined, humans);
    assert.equal(await p.locator(".ludo-player").count(), humans + bots);
    assert.match(await p.locator(".ludo-player").nth(i).innerText(), /You/);
    assert.equal(await p.locator(".ludo-roll").isEnabled(), i === 0);
  }));
  assert.equal(new Set(players.map(p => rooms.get(p).token)).size, humans);
  if (humans === 4) {
    const extra = await open();
    await join(extra, link, false);
    await wait(extra, "[role=alert]", "full");
    await extra.close();
    const guest = players[3];
    const token = rooms.get(guest).token;
    await guest.reload();
    await guest.locator(".pr-ludo").waitFor();
    assert.equal(rooms.get(guest).token, token);
    await guest.context().setOffline(true);
    await wait(guest, ".ludo-status", "Reconnecting");
    await guest.context().setOffline(false);
    await wait(guest, ".ludo-status", "Roll a six");
  }
  const acted = new Set();
  const botSeats = new Set();
  let current = rooms.get(host);
  let decisions = 0;
  while (current.status === "playing") {
    const { turn, die } = current.position;
    const version = current.version;
    assert.ok(version < 5000, "match should terminate");
    if (turn > humans) {
      botSeats.add(turn);
      await host.bringToFront();
      current = await waitForRoom(host, r => r.version > version, "bot play");
      continue;
    }
    if (!full && acted.size === humans && turn === 1) break;
    const player = players[turn-1];
    await player.bringToFront();
    const room = await waitForRoom(player, r => r.version >= version, "active player's turn");
    assert.deepEqual(room.position, current.position);
    if (die) {
      const pawn = choosePawn(current.position, () => 0);
      const target = player.locator("[data-pawn='" + pawn + "']");
      await target.waitFor();
      if (decisions++ === 0) await shot(player, "online-choice-" + humans + "-" + bots);
      await target.click();
    } else {
      await btn(player, "Roll dice").click();
      acted.add(turn);
    }
    current = await waitForRoom(player, r => r.version > version, "human play");
    if (full && current.version % 50 === 0) console.log("Live play", current.position.rolls, "rolls,", decisions, "pawn choices");
  }
  assert.equal(acted.size, humans);
  assert.equal(botSeats.size, bots);
  if (full) {
    const win = current.position.winner;
    assert.ok(win);
    await Promise.all(players.map(async p => {
      const final = await waitForRoom(p, r => r.status === "ended", "winner");
      assert.deepEqual(final.position, current.position);
      await btn(p, "Play again").waitFor();
      assert.equal(final.scores[win-1], 1);
    }));
    await shot(host, "online-win");
    await Promise.all(players.map(p => btn(p, "Play again").click()));
    await Promise.all(players.map(async p => {
      await wait(p, ".ludo-title", "Round 2");
      const next = await waitForRoom(p, r => r.round === 2, "rematch");
      assert.equal(next.position.turn, 2);
      assert.equal(next.position.rolls, 0);
      assert.equal(next.scores[win - 1], 1);
    }));
    await btn(second, "Roll dice").click();
    await waitForRoom(host, r => r.round === 2 && r.position.rolls > 0, "rematch opener");
  }
  await leave(host);
  await Promise.all(players.slice(1).map(p => wait(p, ".ludo-status", "Room closed")));
  await Promise.all(players.map(p => p.close()));
  console.log("Online", humans, "people,", bots, "bots,", current.position.rolls, "rolls,", decisions,
    "pawn choices,", full ? "win and rematch OK" : "all seats played");
}

// Reloading a choice must not grant another roll. Also check touch, keyboard
// navigation, a three-sixes pass, and pause/resume during a bot's turn.
async function controls() {
  const p = await open(true, [6,6,6,4,2], true);
  await home(p);
  await start(p, 3, 1);
  await shot(p, "same-device");
  await btn(p, "How to play").click();
  await wait(p, ".ludo-rules", "exact roll");
  await btn(p, "Got it").tap();
  await p.locator(".ludo-roll").dblclick({delay:20});
  await btn(p, "Roll dice").waitFor();
  await wait(p, ".ludo-status", "Extra roll");
  await btn(p, "Roll dice").tap();
  await p.locator("[data-pawn]").first().waitFor();
  await shot(p, "glowing-pawns");
  const trace = async () => p.evaluate(() => JSON.parse(sessionStorage.getItem("playroom.ludo")).history);
  assert.equal(await trace(), "66");
  await p.reload();
  await p.locator("[data-pawn]").first().waitFor();
  assert.equal(await trace(), "66");
  assert.equal(await p.locator("[data-pawn]").count(), 4);
  assert.equal(await p.locator(".ludo-roll").isDisabled(), true);
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator(":focus").getAttribute("data-pawn"), "1");
  await p.keyboard.press("Enter");
  await btn(p,"Roll dice").waitFor();
  assert.equal(await trace(), "66b");
  await btn(p,"Roll dice").tap();
  await wait(p,".ludo-status", "Three sixes");
  await wait(p,".ludo-player.active","Player 2");
  await btn(p,"Restart").tap();
  await btn(p,"Keep playing").tap();
  assert.equal(await trace(), "66b6");
  await btn(p,"Restart").tap();
  await p.locator(".confirm-row .dark").tap();
  await wait(p, ".ludo-status", "Roll a six");
  assert.equal(await trace(), "");
  await p.locator(".nav-button").tap();
  await btn(p, "Play Ludo").waitFor();
  await p.close();

  const solo = await open(false, [1,1,1,1,1]);
  await home(solo);
  await start(solo, 1, 2);
  await btn(solo, "Roll dice").click();
  await wait(solo, ".ludo-status", "Bot 1’s turn");
  await btn(solo,"How to play").click();
  await solo.waitForTimeout(1300);
  await solo.keyboard.press("Escape");
  await wait(solo,".ludo-status","Bot 1’s turn");
  await wait(solo, ".ludo-status", "Bot 2’s turn");
  await btn(solo, "Roll dice").waitFor();
  await leave(solo);
  await solo.close();
  console.log("Local controls, reload, bot pause, triple-six and restart OK.");
}

async function lineups() {
  for (let humans = 1; humans <= 4; humans++) {
    const p = await open(humans % 2 === 0, Array(32).fill(2));
    await home(p);
    for (let bots = humans === 1 ? 1 : 0; humans + bots <= 4; bots++) {
      await start(p, humans, bots);
      assert.equal(await p.locator(".ludo-player").count(), humans + bots);
      assert.equal(await p.locator(".ludo-player").filter({hasText:"Bot"}).count(), bots);
      assert.equal(await p.locator("[data-token]").count(), (humans + bots) * 4);
      if (humans === 1) await shot(p, "solo-" + bots);
      for (let seat = 0; seat < humans; seat++) {
        await wait(p, ".ludo-player.active", humans === 1 ? "You" : "Player " + (seat + 1));
        await btn(p, "Roll dice").click();
      }
      if (bots) await wait(p, ".ludo-player.active", "Bot " + bots);
      await btn(p, "Roll dice").waitFor();
      await wait(p, ".ludo-player.active", humans === 1 ? "You" : "Player 1");
      await leave(p);
    }
    await p.close();
  }
  console.log("Every same-device and solo combination took a turn.");
}

async function win() {
  // Player 1 advances 55 places in fives, then rolls exactly one to finish.
  // Player 2 rolls ones from the yard. The game itself resolves every move.
  const lap = [6, ...Array(11).fill([5,1]).flat(), 1];
  const rolls = Array(4).fill(lap).flat();
  const p = await open(false, rolls);
  await home(p);
  await start(p, 2, 0);
  for (let i = 0; i < rolls.length; i++) await btn(p, "Roll dice").click();
  await wait(p, ".ludo-status", "Player 1 wins!");
  assert.match(await p.locator(".ludo-home").first().innerText(), /4\/4/);
  await shot(p, "winner");
  await p.reload();
  await wait(p, ".ludo-status", "Player 1 wins!");
  await btn(p, "Play again").click();
  await wait(p, ".ludo-title", "Round 2");
  await wait(p, ".ludo-player.active", "Player 2");
  assert.match(await p.locator(".ludo-wins").innerText(), /1/);
  await p.close();
  console.log("Complete local game, score, restore and rematch OK.");
}

async function fill() {
  const host = await open();
  const guest = await open(true);
  const third = await open();
  await home(host);
  await start(host, 4, 0, true);
  assert.equal(await host.locator(".fill-seats").count(), 0);
  const link = host.url();
  await join(guest, link, false);
  await guest.locator(".room-code").waitFor();
  await join(third, link, true);
  await third.locator(".room-code").waitFor();
  await wait(host, ".wait-label", "Waiting for 1 player");
  await btn(guest, "Leave room").click();
  await wait(host, ".wait-label", "Waiting for 2 players");
  await host.locator(".fill-seats").waitFor();
  assert.equal(await third.locator(".fill-seats").count(), 0);
  await shot(host, "fill-with-bots");
  await btn(host, "Fill open seats with bots").click();
  await Promise.all([host, third].map(async p => {
    await p.locator(".pr-ludo").waitFor();
    assert.equal(await p.locator(".ludo-player").filter({hasText:"Bot"}).count(), 2);
  }));
  await wait(third, ".ludo-player.color-2", "You");
  await wait(host, ".ludo-player.color-1", "Bot 1");
  await wait(host, ".ludo-player.color-3", "Bot 2");
  await guest.goto(link);
  await guest.locator(".join-form button").click();
  await wait(guest, "[role=alert]", "full");
  await leave(third);
  await wait(host, ".ludo-status", "Room closed");
  await Promise.all([host,guest,third].map(p => p.close()));
  console.log("Waiting departures and host-only filling of two seats OK.");
}
async function retry() {
  for (const committed of [false,true]) {
    const host = await open();
    const guest = await open(true);
    await home(host);
    await start(host, 2, 0, true);
    await join(guest, host.url(), false);
    await host.locator(".pr-ludo").waitFor();
    const before = await waitForRoom(host, room => room.status === "playing", "initial board");
    const attempts = [];
    await host.route("**/api/rooms", async route => {
      const body = route.request().postDataJSON();
      if (body.action !== "roll") return route.continue();
      attempts.push(body.version);
      if (attempts.length > 1) return route.continue();
      if (committed) {
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        return route.abort("failed");
      }
      return route.fulfill({ status:503, json:{error:"unavailable",message:"Busy"} });
    });
    await btn(host, "Roll dice").click();
    const next = await waitForRoom(guest, r => r.position.rolls === 1, "recovered roll");
    assert.equal(next.version, before.version + 1);
    await wait(host, ".ludo-status", "You rolled");
    assert.deepEqual(attempts, [before.version,before.version]);
    assert.equal(await host.locator("[role=alert]").count(), 0);
    assert.equal(rooms.get(guest).position.rolls, 1);
    await leave(host);
    await wait(guest, ".ludo-status", "Room closed");
    await Promise.all([guest.close(),host.close()]);
  }
  console.log("A busy server and a lost response both recover with exactly one committed roll.");
}
async function layout() {
  const p = await open(!!process.env.WEBKIT, [6,6]);
  await home(p);
  for (const stage of ["lobby","table","choice"]) {
    if (stage === "table") await start(p, 4, 0);
    if (stage === "choice") {
      await btn(p, "Roll dice").click();
      await btn(p, "Roll dice").click();
      await p.locator("[data-pawn]").first().waitFor();
    }
    await p.evaluate(() => document.fonts.ready);
    for (const [width,height] of screens) {
      await p.setViewportSize({width,height});
      const issues = await p.evaluate(stage => {
        const problems = [];
        const box = s => document.querySelector(s).getBoundingClientRect();
        const overlap = (a,b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        if (stage === "lobby") {
          for (const card of document.querySelectorAll(".game-card")) {
            const edge = card.getBoundingClientRect();
            const pill = card.querySelector(".play-pill").getBoundingClientRect();
            const text = card.querySelector(".card-meta").getBoundingClientRect();
            if (pill.right > edge.right - 7 || pill.left < text.right || edge.left < 0 || edge.right > innerWidth) {
              problems.push(card.getAttribute("aria-label"));
            }
          }
        } else {
          const selectors = [".pr-ludo",".ludo-roll",".ludo-tools",".ludo-players",".ludo-title",".brand","nav"];
          for (const [index,sel] of selectors.entries()) {
            const b = box(sel);
            if (b.left < 0 || b.top < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) problems.push(sel);
            for (const other of selectors.slice(0,index)) {
              if (overlap(b,box(other))) problems.push(sel + " overlaps " + other);
            }
          }
        }
        return problems;
      }, stage);
      assert.deepEqual(issues, [], stage + " at " + width + "×" + height + " " + issues.join(", "));
    }
  }
  await p.close();
  console.log("Lobby, Ludo and pawn choices fit at", screens.length, "viewport sizes.");
}

async function online() {
  await playRoom(2,0);
  await playRoom(3,0);
  await playRoom(4,0);
  await playRoom(2,1);
  await playRoom(2,2);
  await playRoom(3,1);
}

try {
  const cases = { layout, controls, lineups, win, fill, retry, online, full: () => playRoom(2, 2, true), four: () => playRoom(4, 0, true) };
  const selected = process.argv.slice(2);
  for (const name of selected.length ? selected : ["controls","lineups","win","fill","retry","online"]) await cases[name]();
  assert.deepEqual(errors, []);
  console.log("Muted Ludo checks passed.");
} catch (error) {
  for (const p of pages) {
    console.log((await p.locator("body").innerText().catch(() => "")).replace(/[A-Z0-9]{6}/g,"******").slice(-420));
    await shot(p, "failure-" + [...pages].indexOf(p)).catch(() => {});
  }
  throw error;
} finally {
  if (desktop !== mobile) await mobile.close();
  await desktop.close();
}
