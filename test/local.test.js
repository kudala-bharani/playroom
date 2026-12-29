import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, newRound, remember, restore, rewind, startGame } from "../lib/local.ts";

function run(match, moves) {
  return [...moves].reduce((state, move) => advance(state, Number(move)), match);
}

test("a solo undo reverts one decision, including an answer that already arrived", () => {
  for (const game of ["tic", "four"]) {
    const human = startGame(game, "solo", "medium", 1);
    for (const moves of ["0","01"]) assert.deepEqual(rewind(run(human, moves)), human);
    const cpu = startGame(game, "solo", "hard", 2);
    const opener = advance(cpu, 0);
    assert.equal(rewind(opener), opener);
    for (const moves of ["1","12"]) assert.deepEqual(rewind(run(opener, moves)), opener);
  }
});

test("a local undo reverts just the previous move and restart preserves scores and starter", () => {
  for (const game of ["tic", "four"]) {
    const match = startGame(game, "local");
    const final = run(match, game === "tic" ? "03142" : "0101010");
    assert.deepEqual(final.scores, [1,0,0]);
    assert.deepEqual(rewind(final).scores, [0,0,0]);
    assert.equal(advance(final, 1), final);
    const second = newRound(final);
    assert.equal(second.round, 2);
    assert.equal(second.history[0].starter, 2);
    const partial = run(second, "01");
    assert.deepEqual(rewind(partial), advance(second,0));
    assert.deepEqual(newRound(partial), second);
    assert.deepEqual(second.scores, [1,0,0]);
  }
});

test("a reload restores exact positions, scores and undo history without storing the board", t => {
  const storage = new Map();
  Object.defineProperty(globalThis, "sessionStorage", { configurable:true, value:{
    getItem: key => storage.get(key),
    setItem: (key,value) => storage.set(key,value),
  }});
  t.after(()=>delete globalThis.sessionStorage);
  for (const game of ["tic","four"]) {
    const match = startGame(game, "solo", "easy", 2);
    const draw = run(match, game === "tic" ? "012435768" : "153065253614361464010001164246025423535322");
    assert.deepEqual(draw.scores,[0,0,1]);
    const second = newRound(draw);
    for (const value of [draw,second,run(second,"01"),run(second,game==="tic"?"03142":"0101010")]) {
      remember(value);
      assert.doesNotMatch(storage.get("playroom.local"),/board|position/);
      assert.deepEqual(restore(game,"solo"),value);
      assert.equal(restore(game,"local"),undefined);
      assert.equal(restore(game==="tic"?"four":"tic","solo"),undefined);
    }
  }
  const good = JSON.parse(storage.get("playroom.local"));
  for (const corrupt of [{...good, scores:[0,0,0]}, {...good, moves:[9]}, {...good, moves: [...good.moves,1]}]) {
    storage.set("playroom.local", JSON.stringify(corrupt));
    assert.equal(restore("four","solo"),undefined);
  }
  storage.set("playroom.local", "{");
  assert.equal(restore("tic","solo"),undefined);
});

test("missing or blocked web storage never stops offline play", t => {
  Object.defineProperty(globalThis, "sessionStorage", {configurable:true, get(){throw new Error("Unavailable");}});
  t.after(()=>delete globalThis.sessionStorage);
  const match = run(startGame("four","local"),"0101010");
  assert.doesNotThrow(()=>remember(match));
  assert.equal(restore("four","local"),undefined);
  assert.equal(match.history.at(-1).winner,1);
});
