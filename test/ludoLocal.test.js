import test from "node:test";
import assert from "node:assert/strict";
import {
  anotherLudo, botLudo, isBotTurn, playLudo, restoreLudo, serializeLudo, startLudo, validSeats,
} from "../lib/ludoLocal.ts";
import { choosePawn } from "../lib/ludo.js";

function reload(match) {
  return restoreLudo(serializeLudo(match), match.mode, match.position.count, match.bots);
}

test("solo and same-device configurations reserve enough seats for people", () => {
  for (let count = 0; count <= 6; count++) for (let bots = -1; bots <= 5; bots++) {
    assert.equal(validSeats("solo", count, bots), count >= 2 && count <= 4 && bots === count-1);
    assert.equal(validSeats("local", count, bots), count >= 2 && count <= 4 && bots >= 0 && bots <= count-2);
  }
  assert.throws(() => startLudo("solo", 3, 0), RangeError);
  assert.throws(() => startLudo("local", 2, 1), RangeError);
  assert.throws(() => startLudo("local", 4, 0.2), RangeError);
});

test("a reload during a pawn choice keeps the die, rejects re-rolls and honors the choice", () => {
  const first = startLudo("local", 4, 0);
  const saved = JSON.parse(serializeLudo(first));
  const match = restoreLudo(JSON.stringify({ ...saved, history:"66" }), "local", 4, 0);
  assert.equal(match.position.die, 6);
  assert.equal(playLudo(match, "roll"), match);
  assert.equal(playLudo(match, 4), match);
  assert.equal(playLudo(match, -1), match);
  assert.equal(botLudo(match), match);
  assert.deepEqual(reload(match), match);
  const move = playLudo(match, 2);
  assert.deepEqual(move.position.pawns[0], [0,-1,0,-1]);
  assert.deepEqual(reload(move), move);
  assert.deepEqual(anotherLudo(move), first);
});

test("invalid traces and mismatched player or score data cannot fabricate a result", () => {
  const first = startLudo("local", 3, 1);
  const saved = JSON.parse(serializeLudo(first));
  for (const extra of [
    { history:"a" }, { history:"62b" }, {history:"664"}, {history:"66e"}, {history:"6 6"},
    { history:[] }, { history:"1".repeat(30001) }, { scores:[-1,1,0] }, { scores:[1,0,0] },
    { scores:[0,0] }, { round:0 }, { round:2 }, { count:4 }, { bots:2 }, { mode:"solo" },
  ]) {
    assert.deepEqual(restoreLudo(JSON.stringify({ ...saved, ...extra }), "local", 3, 1), first);
  }
  assert.deepEqual(restoreLudo("invalid json", "local", 3, 1), first);
});

test("all nine local lineups complete a game, restore and rotate the opener fairly", t => {
  let seed = 13;
  t.mock.method(crypto, "getRandomValues", values => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    values[0] = seed >>> 24;
    return values;
  });
  for (let count = 2; count <= 4; count++) for (let bots = 0; bots < count; bots++) {
    const mode = bots === count - 1 ? "solo" : "local";
    let match = startLudo(mode, count, bots);
    for (let i = 0; i < 6000 && !match.position.winner; i++) {
      const before = match;
      if (isBotTurn(match)) {
        assert.equal(playLudo(match, "roll"), match);
        match = botLudo(match);
        assert.equal(match.position.die, 0);
      } else {
        assert.equal(botLudo(match), match);
        match = playLudo(match, match.position.die ? choosePawn(match.position) : "roll");
      }
      assert.notEqual(match, before);
      if (i % 81 === 0) assert.deepEqual(reload(match), match);
    }
    assert.ok(match.position.winner);
    assert.equal(match.scores[match.position.winner - 1], 1);
    assert.equal(playLudo(match, "roll"), match);
    assert.equal(botLudo(match), match);
    assert.deepEqual(reload(match), match);
    const next = anotherLudo(match);
    assert.equal(next.round, 2);
    assert.equal(next.position.turn, 2);
    assert.deepEqual(next.scores, match.scores);
    assert.deepEqual(reload(next), next);
  }
});
