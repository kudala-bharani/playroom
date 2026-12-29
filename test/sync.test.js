import test from "node:test";
import assert from "node:assert/strict";
import { prompts } from "../lib/syncPrompts.js";
import { createSync, stepSync, syncView, tickSync } from "../lib/sync.js";
import { command, fixture } from "./roomFixture.js";

const setup = { count:4, starter:1, mode:"online", botSeats:[], seconds:0, rounds:1, level:"medium" };
const start = options => createSync({ ...setup, ...options }, 1000);
const move = (p, seat, kind, answer = {}, now = 1001) =>
  stepSync(p, seat, { stage:p.stage, phase:p.phase, kind, ...answer }, now);
const pick = (p, seat, choice, prediction) => move(p, seat, "pick", { choice, prediction });

test("In Sync has a diverse deck, correct answer counts and strict settings", () => {
  assert.ok(prompts.length >= 60);
  assert.equal(prompts.length, new Set(prompts.map(p => p[1])).size);
  for (const [theme, question, ...answers] of prompts) {
    assert.ok(theme && question);
    assert.equal(answers.length, 4);
    assert.equal(new Set(answers).size, 4);
  }
  for (const [level,total] of [["easy",2],["medium",3],["hard",4]]) {
    const view = syncView(start({level}), 1);
    assert.equal(view.choices.length, total);
    assert.equal(new Set(view.choices).size, total);
  }
  for (const invalid of [{ count:9 }, { count:5, mode:"local" }, { count:5, mode:"solo", botSeats:[2,3,4,5] },
    { count:8, botSeats:[2,3,4,5] }, { count:1 }, { botSeats:[1,1] }, { botSeats:[2,3,4] },
    { seconds:11 }, { rounds:0 }, { mode:"solo" }, { starter:5 }, { level:"low" }]) {
    assert.throws(() => start(invalid));
  }
});

test("Picks stay hidden, including predictions, until all human answers arrive", () => {
  let p = start();
  for (const invalid of [null, "", {}, { choice:0 }, { choice:0,prediction:0 }, [],
    { stage:1, phase:"pick", kind:"pick", choice:0, prediction:"0" }]) {
    assert.equal(stepSync(p, 1, invalid, 1001), null);
  }
  for (const choice of [null, "0", -1, .5, 3]) assert.equal(pick(p, 1, choice, 0), null);
  for (const prediction of [null, "0", -1, .5, 4]) assert.equal(pick(p, 1, 0, prediction), null);
  for (const seat of [0, 1.5, 5]) assert.equal(pick(p, seat, 0, 0), null);
  const before = p;
  p = pick(p, 3, 2, 0);
  assert.equal(before.answers[2], null);
  assert.equal(pick(p, 3, 1, 3), null);
  p = pick(p, 2, 0, 2);
  p = pick(p, 1, 0, 1);
  const publicView = syncView(p, 0);
  assert.deepEqual(publicView.ready, [true,true,true,false]);
  assert.deepEqual(publicView.answers, [null,null,null,null]);
  assert.deepEqual(publicView.matches, []);
  assert.equal("order" in publicView || "history" in publicView, false);
  const mine = syncView(p, 1);
  assert.deepEqual(mine.answers, [{choice:0,prediction:1},null,null,null]);
  mine.answers[0].prediction = 3;
  assert.equal(p.answers[0].prediction, 1);
  p = pick(p, 4, 0, 2);
  assert.deepEqual(syncView(p, 0).matches, [2,2,0,2]);
  assert.deepEqual(p.gains, [2,3,1,3]);
  assert.deepEqual(p.points, [2,3,1,3]);
  assert.ok(p.draw);
  assert.equal(move(p, 3, "next"), null);
});

test("Handing off a shared screen conceals the previous pick and pauses its timer", () => {
  let p = start({ mode:"local", count:3, starter:2, seconds:15 });
  for (const seat of [2,3,1]) {
    const view = syncView(p, seat);
    assert.equal(p.turn, seat);
    assert.ok(view.covered);
    assert.equal(view.question, "");
    assert.deepEqual(view.choices, []);
    assert.deepEqual(view.answers, [null,null,null]);
    assert.equal(tickSync(p, 50000), null);
    assert.equal(pick(p, seat, 1, 2), null);
    assert.equal(move(p, seat % 3 + 1, "open"), null);
    p = move(p, seat, "open");
    assert.equal(p.until, 16001);
    assert.equal(move(p, seat, "open"), null);
    assert.equal(pick(p, seat % 3 + 1, 1, 2), null);
    assert.ok(syncView(p, seat).question);
    p = pick(p, seat, 1, seat === 1 ? 2 : 1);
  }
  assert.equal(p.phase, "reveal");
  assert.equal(p.winner, 1);
  assert.deepEqual(p.points, [3,2,2]);
  assert.equal(p.until, 0);
});

test("A timed-out player never matches a second timeout or earns a zero-prediction point", () => {
  for (const mode of ["local","online"]) {
    let p = start({ mode, count:3, seconds:30, rounds:3 });
    if (mode === "local") p = move(p, 1, "open");
    p = pick(p, 1, 0, 0);
    while (p.phase === "pick") {
      if (mode === "local") p = move(p, p.turn, "open");
      assert.equal(tickSync(p, p.until - 1), null);
      assert.equal(move(p, p.turn, "pick", {choice:1,prediction:1}, p.until), null);
      p = tickSync(p, p.until);
    }
    assert.deepEqual(p.gains, [1,0,0]);
    assert.deepEqual(syncView(p, 0).matches, [0,0,0]);
    if (mode === "online") assert.equal(move(p, 0, "next"), null);
    p = move(p, mode === "local" ? 0 : 1, "next");
    assert.equal(p.stage, 2);
    assert.equal(move(p, 1, "pick", { choice:0, prediction:0, stage:1 }), null);
    assert.deepEqual(p.points, [1,0,0]);
    assert.deepEqual(p.gains, [0,0,0]);
  }
});

test("Solo play works for one, two or three bots, without repeating a question", () => {
  for (const count of [2,3,4]) {
    const botSeats = [2,3,4].slice(0,count - 1);
    let p = start({ mode:"solo", rounds:5, count, botSeats });
    const seen = new Set();
    for (let round = 1; round <= 5; round++) {
      const view = syncView(p, 1);
      seen.add(view.question);
      assert.equal(p.turn, 1);
      assert.ok(view.answers.every(answer => answer === null));
      assert.ok(p.answers.slice(1).every(answer => answer.choice >= 0 && answer.choice < 3));
      assert.equal(pick(p, 2, 1, 1), null);
      p = pick(p, 1, 1, 1);
      assert.equal(p.phase, "reveal");
      if (round < 5) p = move(p, 0, "next");
    }
    assert.equal(seen.size, 5);
    assert.ok(p.winner || p.draw);
  }
});

test("Room API accepts concurrent answers and denies spectators access to private picks", async t => {
  const { post, join, race } = fixture(t);
  const host = await post({ action:"create", night:true, game:"sync", count:3, bots:0, rounds:1 });
  const players = [host, await join(host.code), await join(host.code)];
  const watcher = await post({ action:"join", code:host.code, watch:true });
  const answer = (player, choice, prediction) => ({
    ...command(watcher, "move", { phase:"pick", stage:1, kind:"pick", choice, prediction }),
    token:player.token, stage:watcher.night.stage,
  });
  await post(answer(watcher, 0, 1),403);
  race();
  const partial = await Promise.all([post(answer(players[1], 2, 1)),post(answer(players[0], 2, 2))]);
  assert.ok(partial.every(p => p.position.answers.filter(Boolean).length === 1));
  const retry = await post(answer(players[1], 1, 0),409);
  assert.deepEqual(retry.room.position.answers, [null,{choice:2,prediction:1},null]);
  assert.deepEqual((await post(command(watcher))).position.answers, [null,null,null]);
  const last = await post(answer(players[2], 0, 1));
  assert.equal(last.status, "ended");
  assert.deepEqual(last.position.gains, [1,2,0]);
  assert.equal(last.position.winner, 2);
  assert.deepEqual(last.night.members.map(m => m.wins), [0,1,0,0]);
  assert.deepEqual((await post(command(watcher))).position.answers, last.position.answers);
});

test("Five to eight online players can all match, with private predictions up to seven", () => {
  for (const count of [5,6,7,8]) {
    let p = start({ count, starter:count });
    assert.equal(p.turn, count);
    assert.equal(pick(p, count, 0, count), null);
    p = pick(p, count, 0, count - 1);
    assert.deepEqual(syncView(p, 0).answers, Array(count).fill(null));
    assert.equal(syncView(p, count).answers.at(-1).prediction, count - 1);
    for (let seat = count - 1; seat >= 1; seat--) p = pick(p, seat, 0, 0);
    assert.equal(p.winner, count);
    assert.equal(p.gains.at(-1), count);
    assert.deepEqual(syncView(p, 0).matches, Array(count).fill(count - 1));
  }
  let p = start({ count:8, botSeats:[2,6,8] });
  assert.deepEqual(syncView(p, 0).answers, Array(8).fill(null));
  for (const bot of p.botSeats) assert.equal(pick(p, bot, 0, 4), null);
  for (const seat of [1,3,4,5,7]) p = pick(p, seat, 2, 4);
  assert.equal(p.phase, "reveal");
  assert.equal(p.answers.length, 8);
  assert.ok(p.answers.every(a => a.prediction >= 0 && a.prediction <= 7));
});
