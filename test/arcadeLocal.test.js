import assert from 'node:assert/strict';
import test from 'node:test';
import {
  anotherArcade, arcadeFinished, arcadeOptions, arcadeStarted, loadArcade,
  playLocalSnake, playLocalSudoku, saveArcade, startArcade,
} from '../lib/arcadeLocal.ts';
import { sudokuHint } from '../lib/sudoku.js';

const snake = { game: 'snake', speed: 'classic' };
const sudoku = { game: 'sudoku', level: 'easy' };

function reload(match) {
  const restored = loadArcade(saveArcade(match), match.position, match.mode);
  assert.deepEqual(restored, match);
  return restored;
}

function reject(match, ...mutations) {
  for (const change of mutations) {
    const saved = JSON.parse(saveArcade(match));
    change(saved);
    assert.equal(loadArcade(JSON.stringify(saved), match.position, match.mode), null, String(change));
  }
}

function advance(match, path) {
  const seat = match.position.turn;
  for (const dir of path) {
    const before = match;
    const tick = before.position.runs[seat - 1].ticks;
    match = playLocalSnake(before, seat, tick, Number(dir));
    assert.notEqual(match, before);
    assert.equal(match.paths[seat - 1], before.paths[seat - 1] + dir);
    assert.equal(match.position.runs[seat - 1].ticks, tick + 1);
  }
  return match;
}

test('arcade links use supported options and restore each solo and shared-device setup', () => {
  const options = query => arcadeOptions(new URLSearchParams(query));
  assert.deepEqual(options('game=snake'), snake);
  assert.deepEqual(options('game=sudoku'), sudoku);
  for (const query of ['', 'game=tic', 'game=snake&speed=', 'game=snake&speed=fast',
    'game=sudoku&level=', 'game=sudoku&level=Hard', 'game=sudoku&level=constructor']) {
    assert.equal(options(query), null);
  }
  for (const choice of [
    ...['chill', 'classic', 'turbo'].map(speed => ({ game: 'snake', speed })),
    ...['easy', 'medium', 'hard'].map(level => ({ game: 'sudoku', level })),
  ]) {
    assert.deepEqual(options(choice), choice);
    for (const mode of ['solo', 'local']) {
      const match = reload(startArcade(choice, mode));
      assert.equal(match.round, 1);
      assert.equal(match.position.turn, 1);
      assert.deepEqual(match.scores, [0, 0, 0]);
      assert.equal(arcadeStarted(match), false);
      assert.equal(arcadeFinished(match), false);
      if (choice.game === 'snake') assert.equal(match.position.speed, choice.speed);
      else {
        assert.equal(match.position.level, choice.level);
        assert.equal(match.position.solo, mode === 'solo');
      }
    }
  }
});

test('solo Snake rejects stale timers and multi-step inputs and restores across replay boundaries', () => {
  const start = startArcade(snake, 'solo');
  for (const dir of ['1', [1], 11, 3, 4, -1, 1.5, null, NaN]) {
    assert.equal(playLocalSnake(start, 1, 0, dir), start);
  }
  for (const tick of ['0', [0], null, -1, 0.5, 1]) assert.equal(playLocalSnake(start, 1, tick, 1), start);
  assert.equal(playLocalSnake(start, 2, 0, 1), start);
  const first = advance(start, '0');
  assert.equal(arcadeStarted(first), true);
  assert.equal(playLocalSnake(first, 1, 0, 0), first);
  assert.equal(playLocalSnake(first, 1, 1, 2), first);
  const at64 = reload(advance(first, '321' + '0321'.repeat(15)));
  assert.equal(at64.position.runs[0].ticks, 64);
  const fed = reload(advance(at64, '0321'.repeat(16) + '1111'));
  assert.equal(fed.position.runs[0].score, 1);
  const restart = reload(anotherArcade(fed));
  assert.equal(restart.round, 1);
  assert.equal(arcadeStarted(restart), false);
  const ended = reload(advance(fed, '11111'));
  assert.equal(arcadeFinished(ended), true);
  assert.equal(ended.position.runs[1].ticks, 0);
  assert.equal(playLocalSnake(ended, 2, 0, 1), ended);
  assert.deepEqual(ended.scores, [0, 0, 0]);
  const next = reload(anotherArcade(ended));
  assert.equal(next.round, 2);
  assert.equal(next.position.starter, 1);
  assert.deepEqual(next.paths, ['', '']);
  assert.deepEqual(start.paths, ['', '']);
});

test('same-device Snake hands over only after a crash, rotates starters and scores each run pair once', () => {
  let match = startArcade({ ...snake, speed: 'turbo' }, 'local');
  const scores = [0, 0, 0];
  for (const [index, winner] of [2, 1, 0, 0].entries()) {
    const starter = index % 2 + 1;
    const second = 3 - starter;
    assert.equal(match.round, index + 1);
    assert.equal(match.position.speed, 'turbo');
    assert.equal(match.position.starter, starter);
    assert.equal(match.position.turn, starter);
    assert.deepEqual(match.position.runs[0], match.position.runs[1]);
    // Both runs see the same course. Right reaches the first apple, up misses.
    const path = seat => (winner === seat || (!winner && index === 2) ? '1' : '0').repeat(9);
    const partial = reload(advance(match, path(starter).slice(0, 8)));
    assert.equal(playLocalSnake(partial, second, 0, 1), partial);
    const handoff = reload(advance(partial, path(starter).slice(-1)));
    assert.equal(arcadeFinished(handoff), false);
    assert.equal(handoff.position.turn, second);
    assert.equal(playLocalSnake(handoff, starter, 9, 1), handoff);
    assert.deepEqual(handoff.scores, scores);
    const restart = reload(anotherArcade(handoff));
    assert.equal(restart.round, match.round);
    assert.equal(restart.position.turn, starter);
    assert.deepEqual(restart.scores, scores);
    const replay = reload(advance(handoff, path(second).slice(0, 4)));
    const ended = reload(advance(replay, path(second).slice(4)));
    assert.equal(arcadeFinished(ended), true);
    assert.equal(ended.position.winner, winner);
    assert.equal(ended.position.draw, !winner);
    scores[winner ? winner - 1 : 2]++;
    assert.deepEqual(ended.scores, scores);
    assert.equal(playLocalSnake(ended, starter, 9, 1), ended);
    reject(ended, saved => { saved.scores = winner ? [0, 0, ended.round] : [ended.round, 0, 0]; });
    match = reload(anotherArcade(ended));
    assert.deepEqual(match.scores, scores);
    assert.deepEqual(match.paths, ['', '']);
  }
  assert.deepEqual(scores, [1, 1, 2]);
});

test('solo Sudoku keeps the turn after mistakes, preserves hints on reload and finishes without a second player', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    const start = startArcade({ ...sudoku, level }, 'solo');
    const hint = sudokuHint(start.position);
    const wrong = hint.index * 10 + hint.digit % 9 + 1;
    let match = reload(playLocalSudoku(start, wrong));
    assert.equal(arcadeStarted(match), true);
    assert.deepEqual(match.position.mistakes, [1, 0]);
    assert.deepEqual(sudokuHint(match.position), hint);
    while (!arcadeFinished(match)) {
      assert.equal(match.position.turn, 1);
      const { index, digit } = sudokuHint(match.position);
      const move = index * 10 + digit;
      match = playLocalSudoku(match, move);
      assert.equal(match.position.owners[index], 1);
      assert.equal(playLocalSudoku(match, move), match);
      if (match.position.moves.length % 9 === 0) match = reload(match);
    }
    assert.equal(match.position.winner, 1);
    assert.deepEqual(match.position.board, match.position.solution);
    assert.deepEqual(match.scores, [0, 0, 0]);
    assert.equal(sudokuHint(match.position), null);
    assert.equal(playLocalSudoku(match, wrong), match);
    const next = reload(anotherArcade(reload(match)));
    assert.equal(next.round, 2);
    assert.equal(next.position.starter, 1);
    assert.equal(next.position.level, level);
    assert.equal(arcadeStarted(next), false);
  }
});

test('same-device Sudoku passes after misses, preserves a tie and credits the next winner once', t => {
  t.mock.method(Math, 'random', () => 0);
  let match = startArcade(sudoku, 'local');
  for (const round of [1, 2]) {
    assert.equal(match.position.turn, round);
    assert.equal(sudokuHint(match.position), null);
    while (!arcadeFinished(match)) {
      const { board, solution, moves, turn } = match.position;
      const index = board.indexOf(0);
      // The first puzzle ties in reading order with one miss on the second
      // attempt. Next round, player one misses each turn.
      const miss = round === 1 ? moves.length === 1 : turn === 1;
      const digit = miss ? solution[index] % 9 + 1 : solution[index];
      match = playLocalSudoku(match, index * 10 + digit);
      assert.equal(match.position.turn, 3 - turn);
      assert.equal(match.position.owners[index], miss ? 0 : turn);
      if (moves.length === 1) {
        match = reload(match);
        const restart = reload(anotherArcade(match));
        assert.equal(restart.round, round);
        assert.equal(restart.position.turn, round);
        assert.deepEqual(restart.scores, match.scores);
      }
    }
    assert.equal(match.position.draw, round === 1);
    assert.equal(match.position.winner, round === 1 ? 0 : 2);
    assert.deepEqual(match.scores, [0, round - 1, 1]);
    assert.equal(playLocalSudoku(match, 1), match);
    const next = reload(anotherArcade(reload(match)));
    assert.equal(next.round, round + 1);
    assert.deepEqual(next.scores, match.scores);
    match = next;
  }
});

test('local saves reject mismatched modes, invalid scores, damaged histories and forged Sudoku answers', () => {
  const run = advance(startArcade(snake, 'local'), '1111');
  const start = startArcade(sudoku, 'local');
  const index = start.position.board.indexOf(0);
  const puzzle = playLocalSudoku(start, index * 10 + start.position.solution[index]);
  for (const match of [run, puzzle]) {
    for (const raw of [null, '', 'null', '[', '{}', '{"round":1}']) {
      assert.equal(loadArcade(raw, match.position, match.mode), null);
    }
    assert.equal(loadArcade(saveArcade(match), match.position, 'solo'), null);
    reject(match,
      s => { s.game = 'other'; }, s => { s.mode = 'online'; }, s => { s.round = 0; },
      s => { s.round = 1.5; }, s => { s.round++; }, s => { s.scores = null; },
      s => { s.scores.pop(); }, s => { s.scores[0] = -1; }, s => { s.scores[1] = 0.5; },
      s => { s.scores[2]++; });
  }
  const data = JSON.parse(saveArcade(run));
  assert.equal('position' in data, false);
  data.position = { winner: 1, runs: [{ score: 285 }] };
  assert.deepEqual(loadArcade(JSON.stringify(data), snake, 'local'), run);
  reject(run,
    s => { s.seed = 2 ** 32; }, s => { s.speed = 'chill'; }, s => { s.paths = null; },
    s => { s.paths.pop(); }, s => { s.paths[0] = 11; }, s => { s.paths[0] = '13'; },
    s => { s.paths[0] += '4'; }, s => { s.paths[1] = '1'; }, s => { s.paths[0] = '0'.repeat(10); },
    s => { s.paths[0] = '0321'.repeat(50_001); });
  const solo = advance(startArcade(snake, 'solo'), '000000000');
  reject(solo, s => { s.paths[1] = '1'; }, s => { s.scores[0]++; });
  reject(puzzle,
    s => { s.position = null; }, s => { s.position.level = 'hard'; }, s => { s.position.solo = true; },
    s => { s.position.givens[index] = 1; }, s => { s.position.solution[index] = 0; },
    s => { s.position.board[index] = 0; }, s => { s.position.owners[index] = 2; },
    s => { s.position.moves.push(0); }, s => { s.position.points[0]++; },
    s => { s.position.turn = 1; }, s => { s.position.winner = 2; });
});
