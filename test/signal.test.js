import test from "node:test";
import assert from "node:assert/strict";
import { pairs } from "../lib/signalWords.js";
import { createSignal, stepSignal, tickSignal, signalView, clueProblem } from "../lib/signal.js";
import { command, fixture } from "./roomFixture.js";

const setup = { count:4, starter:1, mode:"online", botSeats:[], seconds:0, rounds:1, level:"medium" };
const start = options => createSignal({ ...setup, ...options }, 1000);
const move = (p, seat, kind, value, now = 1050) => stepSignal(p, seat,
  { stage:p.stage, phase:p.phase, kind, [kind]:value }, now);
const clue = (seat, state) => move(state, seat, "clue", "A totally private clue " + seat);
const human = (state, offset = 0) => ((state.odd + offset) % state.count) + 1;

test("Odd Signal uses distinct pairs and each bot has enough different hints", () => {
  for (const deck of Object.values(pairs)) {
    assert.ok(deck.length >= 20);
    const seen = new Set();
    for (const pair of deck) {
      for (const [word, ...clues] of pair) {
        assert.equal(seen.has(word), false);
        seen.add(word);
        assert.ok(new Set(clues).size >= 4);
        for (const hint of clues) assert.equal(clueProblem(hint, word), "", word + " " + hint);
      }
    }
  }
  for (const input of [null, true, "", "  ", "🐈", "x".repeat(43), "two\nlines", "text\u202e", "Airplane!", "aIr PlAnE"]) {
    assert.ok(clueProblem(input, "Airplane"), String(input));
  }
  assert.equal(clueProblem("空に浮かぶ", "Airplane"), "");
});

test("Private words, guesses and votes stay private until their own reveal", () => {
  let p = start();
  const observer = signalView(p, 0);
  assert.equal(observer.word, "");
  assert.equal(observer.oddWord, "");
  assert.equal(observer.odd, 0);
  assert.ok(!("side" in observer || "history" in observer));
  const words = [1,2,3,4].map(seat => signalView(p, seat).word);
  assert.equal(new Set(words).size, 2);
  assert.equal(words.filter(word => word === words[p.odd - 1]).length, 1);
  assert.equal(move(p, 1, "clue", words[0]), null);
  assert.equal(move(p, 0, "clue", "Hidden"), null);
  assert.equal(move(p, 1, "vote", p.odd), null);
  for (const seat of [3,2,4,1]) {
    const before = p;
    p = clue(seat, p);
    assert.equal(before.clues[seat - 1], null);
    assert.equal(clue(seat, p), null);
    for (const viewer of [0,1,2,3,4]) {
      const view = signalView(p, viewer);
      if (p.phase !== "vote") assert.doesNotMatch(JSON.stringify(view), /private clue/);
      assert.equal(view.odd, 0);
      assert.equal(view.oddWord, "");
      assert.equal(view.word, words[viewer - 1] ?? "");
    }
  }
  assert.equal(p.phase, "vote");
  assert.deepEqual(signalView(p, 0).clues, p.clues);
  for (const vote of ["2", 0, -1, null, 2.5, 5]) assert.equal(move(p, 1, "vote", vote), null);
  for (let seat = 1; seat <= 4; seat++) {
    p = move(p, seat, "vote", seat === p.odd ? p.odd : human(p));
    assert.equal(move(p, seat, "vote", p.odd), null);
    if (p.phase === "vote") assert.deepEqual(signalView(p, seat).votes, [null,null,null,null]);
  }
  const result = signalView(p, 0);
  assert.equal(result.phase, "reveal");
  assert.equal(result.oddWord, words[p.odd - 1]);
  assert.equal(result.word, words[human(p) - 1]);
  assert.equal(result.winner, p.odd);
  assert.equal(result.points[p.odd - 1], 2);
  assert.equal(move(p, 1, "next"), null);
});

test("Local handoffs cover secrets, pause the clock and rotate the starting player", () => {
  let p = start({ count:3, mode:"local", starter:2, rounds:3, seconds:15 });
  let time = 1000;
  for (let stage = 1; stage <= 3; stage++) {
    for (const phase of ["clue", "vote"]) {
      for (let offset = 0; offset < 3; offset++) {
        const seat = (stage + offset) % 3 + 1;
        assert.equal(p.turn, seat);
        assert.equal(p.covered, true);
        assert.equal(p.phase, phase);
        assert.equal(signalView(p, seat).word, "");
        assert.equal(tickSignal(p, time + 100000), null);
        assert.equal(move(p, seat, phase, phase === "clue" ? "Visible" : 1, time), null);
        const other = seat % 3 + 1;
        assert.equal(move(p, other, "open", null, time), null);
        p = move(p, seat, "open", null, time);
        assert.equal(p.until, time + 15000);
        // Resuming on a shared phone puts the cover back, without resetting time.
        const resumed = move({ ...p, covered:true }, seat, "open", null, time + 9000);
        assert.equal(resumed.until, p.until);
        assert.ok(signalView(p, seat).word);
        assert.equal(signalView(p, other).word, "");
        assert.equal(tickSignal(p, p.until - 1), null);
        assert.equal(move(p, seat, phase, phase === "clue" ? "Visible" : 1, p.until), null);
        time = p.until;
        p = tickSignal(p, time);
      }
    }
    assert.equal(p.phase, "reveal");
    assert.equal(p.until, 0);
    assert.equal(p.stage, stage);
    assert.deepEqual(p.points, [0,0,0]);
    if (stage < 3) p = move(p, 0, "next", null, time);
  }
  assert.equal(p.draw, true);
  assert.equal(new Set(p.history).size, 3);
});

test("A delayed answer cannot change a vote or reset the online timer", () => {
  let p = start({ seconds:30, rounds:3 });
  const stale = { kind:"clue", stage:1, phase:"clue", clue:"Loud sound" };
  p = stepSignal(p, 4, stale, 30000);
  assert.equal(p.until, 31000);
  p = tickSignal(p, p.until);
  assert.deepEqual(p.clues, ["","","","Loud sound"]);
  assert.equal(p.until, 61000);
  assert.equal(stepSignal(p, 1, stale, 31100), null);
  p = move(p, 1, "vote", p.odd, 32000);
  p = tickSignal(p, p.until);
  assert.deepEqual(p.points, [1,0,0,0]);
  assert.equal(move(p, 0, "next"), null);
  p = move(p, 3, "next", null, 65000);
  assert.equal(p.stage, 2);
  assert.equal(stepSignal(p, 1, stale, 66000), null);
});

test("Solo bots give unique clues and finish five rounds without manual bot moves", () => {
  for (const level of ["easy", "medium", "hard"]) {
    let p = start({ level, rounds:5, mode:"solo", botSeats:[2,3,4] });
    for (let stage = 1; stage <= 5; stage++) {
      assert.equal(new Set(p.clues.slice(1)).size, 3);
      assert.equal(clue(2, p), null);
      p = clue(1, p);
      assert.ok(p.votes.slice(1).every(n => Number.isInteger(n) && n >= 1 && n <= 4));
      p = move(p, 1, "vote", p.odd);
      assert.equal(p.phase, "reveal");
      if (stage < 5) p = move(p, 1, "next");
    }
    assert.equal(new Set(p.history).size, 5);
    assert.ok(p.winner || p.draw);
    assert.ok(p.points[0] >= 5);
  }
});

test("Room API keeps simultaneous Signal moves separate from a spectator's view", async t => {
  const { post, join, race } = fixture(t);
  const host = await post({ action:"create", night:true, game:"signal", count:3, bots:0, rounds:1 });
  const players = [host, await join(host.code), await join(host.code)];
  const watcher = await post({ action:"join", code:host.code, watch:true });
  const who = token => ({ ...command(watcher), token });
  const submit = (actor, kind, value) => ({
    ...who(actor.token), action:"move", stage:watcher.night.stage,
    move:{ stage:1, phase:kind, kind, [kind]:value },
  });
  const views = await Promise.all(players.map(p => post(who(p.token))));
  assert.equal(watcher.position.word, "");
  assert.equal(new Set(views.map(p => p.position.word)).size, 2);
  await post(submit(watcher, "clue", "Cannot be sent"), 403);
  const clues = players.map((p,i) => submit(p, "clue", "Personal hint " + i));
  race();
  await Promise.all(clues.slice(0, 2).map(m => post(m)));
  const rejected = await post(clues[1], 409);
  assert.doesNotMatch(JSON.stringify(rejected), /Personal hint/);
  assert.doesNotMatch(JSON.stringify(await post(who(watcher.token))), /Personal hint/);
  await post(clues[2]);
  const votes = players.map(p => submit(p, "vote", 1));
  await Promise.all(votes.slice(0, 2).map(m => post(m)));
  const hidden = await post(who(watcher.token));
  assert.equal(hidden.position.word, "");
  assert.deepEqual(hidden.position.votes, [null,null,null]);
  assert.ok(hidden.position.clues.every(Boolean));
  await post(votes[2]);
  const result = await post(who(watcher.token));
  assert.equal(result.status, "ended");
  assert.equal(result.night.completed, 1);
  assert.ok(result.position.oddWord && result.position.word);
});

test("Five to eight online players get exactly one outsider, including with interleaved bots", () => {
  for (const invalid of [{ count:9 }, { count:5, mode:"local" }, { count:5, mode:"solo", botSeats:[2,3,4,5] },
    { count:8, botSeats:[2,3,4,5] }]) assert.throws(() => start(invalid));
  for (const count of [5,6,7,8]) {
    let p = start({ count, starter:count, rounds:3 });
    const seats = Array.from({length:count}, (_, i) => i + 1);
    const words = seats.map(seat => signalView(p, seat).word);
    assert.equal(words.filter(word => word === words[p.odd - 1]).length, 1);
    assert.equal(new Set(words).size, 2);
    for (const seat of seats) p = clue(seat, p);
    assert.equal(move(p, count, "vote", count + 1), null);
    p = move(p, count, "vote", count);
    assert.deepEqual(signalView(p, 0).votes, Array(count).fill(null));
    for (let seat = 1; seat < count; seat++) p = move(p, seat, "vote", p.odd);
    assert.equal(p.phase, "reveal");
    assert.equal(signalView(p,0).votes.at(-1), count);
    assert.equal(signalView(p,0).oddWord, words[p.odd - 1]);
    p = move(p, count, "next");
    assert.equal(p.stage, 2);
    assert.equal(p.turn, 1);
  }
  let p = start({ count:8, botSeats:[2,5,8] });
  assert.equal(new Set(p.clues.filter(Boolean)).size, 3);
  for (const seat of [1,3,4,6,7]) p = clue(seat, p);
  assert.equal(p.phase, "vote");
  for (const bot of p.botSeats) assert.equal(move(p, bot, "vote", 8), null);
  for (const seat of [1,3,4,6,7]) p = move(p, seat, "vote", 8);
  assert.equal(p.phase, "reveal");
  assert.ok(p.votes.every(v => v >= 1 && v <= 8));
});
