import test from 'node:test';
import assert from 'node:assert/strict';
import { startChess, playChess, anotherChess, undoChess, canUndoChess, loadChess, saveChess } from '../lib/chessLocal.ts';
import { startBoxes, playBoxes, botBoxes, boxesBotTurn, anotherBoxes, canUndoBoxes, undoBoxes, loadBoxes } from '../lib/boxesLocal.ts';

const restore = match => loadChess(saveChess(match), match.mode);
const replay = match => loadBoxes(JSON.stringify(match), match.mode, match.position.count, match.bots, match.position.size);

test('a local chess restart preserves sides, rematches swap them and score exactly once', () => {
  const first = startChess('local');
  const opening = playChess(first, 'f2f3');
  assert.equal(playChess(opening, 'f2f4'), opening);
  assert.deepEqual(anotherChess(opening), first);
  let current = opening;
  for (const move of ['e7e5','g2g4','d8h4']) current = playChess(current, move);
  assert.equal(current.position.reason, 'mate');
  assert.deepEqual(current.scores, [0,1,0]);
  assert.equal(playChess(current, 'e2e3'), current);
  assert.equal(undoChess(current), current);
  assert.deepEqual(restore(current), current);
  current = anotherChess(current);
  assert.equal(current.round, 2);
  assert.equal(current.position.turn, 2);
  assert.equal(current.position.starter, 2);
  assert.deepEqual(restore(current), current);
  for (const move of Array(2).fill(['g1f3','g8f6','f3g1','f6g8']).flat()) {
    current = playChess(current, move);
  }
  assert.equal(current.position.reason, 'repetition');
  assert.deepEqual(current.scores, [0,1,1]);
  assert.deepEqual(restore(current), current);
  assert.equal(anotherChess(current).position.starter, 1);
});

test('chess undo returns control to the human, whether the computer has moved or is thinking', () => {
  const black = startChess('solo', 'hard', 2);
  assert.equal(playChess(black, 'e2e4'), black);
  const first = playChess(black, 'e2e4', true);
  assert.ok(!canUndoChess(first));
  assert.equal(undoChess(first), first);
  assert.equal(playChess(first, 'e7e5', true), first);
  const reply = playChess(first, 'd7d5');
  assert.deepEqual(undoChess(reply), first);
  const take = playChess(reply, 'e4d5', true);
  assert.deepEqual(restore(take), take);
  assert.deepEqual(undoChess(take), first);
  const white = startChess('solo', 'easy');
  const after = playChess(white, 'd2d4');
  assert.deepEqual(undoChess(after), white);
  assert.deepEqual(undoChess(playChess(after, 'd7d5', true)), white);
});

test('chess refresh replays special moves and invalid saves fall back to a new game', () => {
  let match = startChess('local');
  for (const move of ['e2e4','a7a6','e4e5','d7d5']) match = playChess(match, move);
  const captured = playChess(restore(match), 'e5d6');
  assert.equal(captured.position.san.at(-1), 'exd6');
  assert.deepEqual(undoChess(captured), match);
  for (const bad of [null,'{', 'x'.repeat(120001), ...[
    {mode:'solo'}, {round:2}, {starter:2}, {game:'boxes'}, {moves:['a2a8']},
    {scores:[0,1,0]}, {scores:[null,0,0]}, {difficulty:'extreme'}, {moves:5}
  ].map(fields => JSON.stringify({...JSON.parse(saveChess(match)), ...fields}))]) {
    assert.deepEqual(loadChess(bad, 'local'), startChess('local'));
  }
});

test('undoing a double box restores the open edge, points and prior turn', () => {
  let match = startBoxes('local', 4, 0, 3);
  for (const edge of [0,3,12,1,4,14]) match = playBoxes(match, edge);
  const after = playBoxes(match, 13);
  assert.deepEqual(after.position.points, [0,0,2,0]);
  assert.equal(after.position.turn, 3);
  assert.deepEqual(replay(after), after);
  assert.deepEqual(undoBoxes(after), match);
  assert.equal(playBoxes(after, 13), after);
  assert.deepEqual(anotherBoxes(after), startBoxes('local',4,0,3));
});

test('Boxes retains the grid, seats, scores and bot settings through two rounds for every lineup', () => {
  let played = 0;
  for (const size of [3,4,5]) for (const count of [2,3,4]) for (let bots = 0; bots < count; bots++) {
    const mode = bots === count-1 ? 'solo' : 'local';
    let match = startBoxes(mode, count, bots, size, ['hard','medium','easy'][size-3]);
    for (const round of [1,2]) {
      assert.equal(match.round, round);
      assert.equal(match.position.starter, round);
      assert.ok(!canUndoBoxes(match));
      let lastHuman;
      while (!match.position.winner && !match.position.draw) {
        assert.deepEqual(replay(match), match);
        const before = match;
        const next = before.position.edges.indexOf(0);
        if (boxesBotTurn(match)) {
          assert.equal(playBoxes(match, next), match);
          match = botBoxes(match);
        } else {
          assert.equal(botBoxes(match), match);
          lastHuman = match;
          match = playBoxes(match, next);
        }
        assert.equal(match.position.moves.length, before.position.moves.length + 1);
        if (canUndoBoxes(match)) assert.deepEqual(undoBoxes(match), lastHuman);
      }
      assert.equal(match.position.moves.length, 2*size*(size+1));
      assert.equal(match.scores.reduce((a,b) => a+b, match.ties), round);
      assert.deepEqual(replay(match), match);
      assert.equal(undoBoxes(match), match);
      assert.equal(botBoxes(match), match);
      assert.equal(playBoxes(match, 0), match);
      match = anotherBoxes(match);
      assert.equal(match.position.size, size);
      assert.equal(match.bots, bots);
      assert.deepEqual(replay(match), match);
      played++;
    }
  }
  assert.equal(played, 54);
});

test('Boxes rejects broken boards, forged scores and the wrong game settings', () => {
  const initial = startBoxes('local', 4, 1, 5);
  const match = playBoxes(initial, 5);
  for (const bad of [null,'{','x'.repeat(10001), ...[
    {mode:'solo'}, {bots:0}, {round:0}, {ties:1}, {scores:[1,0,0,0]}, {difficulty:'none'},
    {position:{...match.position, size:3}}, {position:{...match.position, moves:[5,5]}},
    {position:{...match.position, turn:4}}, {position:{...match.position, points:[0,1,0,0]}},
  ].map(fields => JSON.stringify({...match,...fields}))]) {
    assert.deepEqual(loadBoxes(bad, 'local',4,1,5), initial);
  }
  assert.throws(() => startBoxes('solo', 4, 2), RangeError);
  assert.throws(() => startBoxes('local', 2, 1), RangeError);
});
