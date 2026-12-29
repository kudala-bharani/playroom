import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceSnake, createSnake, createSnakeMatch, SIDE, snakeTick, tickMs } from '../lib/snake.js';

function walk(run, directions) {
  for (const direction of directions) {
    run = snakeTick(run, Number(direction));
    assert.ok(run);
  }
  return run;
}

function checkRun(run) {
  assert.ok(Object.isFrozen(run) && Object.isFrozen(run.body));
  assert.equal(run.body.length, 4 + run.score);
  assert.equal(run.recent.length, Math.min(64, run.ticks));
  assert.equal(new Set(run.body).size, run.body.length);
  assert.ok(run.body.every(c => Number.isInteger(c) && c >= 0 && c < SIDE * SIDE));
  assert.equal(run.won, run.body.length === SIDE * SIDE);
  if (run.won) {
    assert.ok(run.over);
    assert.equal(run.apple, -1);
  } else {
    assert.ok(Number.isInteger(run.apple) && run.apple >= 0 && run.apple < SIDE * SIDE);
    assert.ok(!run.body.includes(run.apple));
  }
}

test('Snake opens facing its first apple with a frozen four-cell body and a legal seed', () => {
  assert.equal(SIDE, 17);
  const run = createSnake(0);
  assert.deepEqual(run, {
    seed: 0, speed: 'classic', body: [144, 143, 142, 141], dir: 1, apple: 148, ticks: 0,
    recent: '', score: 0, over: false, won: false, crash: -1,
  });
  checkRun(run);
  checkRun(createSnake(0xffffffff, 'turbo'));
  for (const value of [-1, 1.1, '0', null, [], undefined, true, Infinity, NaN, 2 ** 32]) {
    assert.throws(() => createSnake(value), RangeError);
  }
  for (const value of ['', null, 1, false, 'easy', 'constructor', ['turbo']]) {
    assert.throws(() => createSnake(1, value), RangeError);
  }
  for (const value of [-1, '1', null, 0, 1.2, 3]) {
    assert.throws(() => createSnakeMatch(1, 'chill', value), RangeError);
  }
});

test('each speed accelerates with apples, stays distinct and respects a playable minimum', () => {
  const times = score => ['chill', 'classic', 'turbo'].map(speed => tickMs({ speed, score }));
  assert.deepEqual(times(0), [215, 155, 115]);
  for (let score = 1; score <= SIDE * SIDE - 4; score++) {
    const now = times(score);
    const before = times(score - 1);
    assert.ok(now[0] > now[1] && now[1] > now[2]);
    assert.ok(now.every((step, i) => Number.isInteger(step) && step <= before[i] && before[i] - step <= 2));
  }
  assert.deepEqual(times(SIDE * SIDE - 4), [135, 95, 75]);
});

test('ticks reject invalid inputs and reversals and leave JSON snapshots unchanged', () => {
  const start = JSON.parse(JSON.stringify(createSnake(10)));
  for (const direction of [-1, 1.1, '1', '0', true, null, 4, 3, NaN, Infinity, {}]) {
    assert.equal(snakeTick(start, direction), null);
  }
  for (const dir of [0, 1, 2, 3]) {
    assert.equal(snakeTick({ ...start, dir }, (dir + 2) % 4), null);
  }
  assert.equal(snakeTick({ ...start, ticks: Number.MAX_SAFE_INTEGER }), null);
  const forward = snakeTick(start);
  assert.deepEqual(forward.body, [145,144,143,142]);
  assert.equal(forward.ticks, 1);
  assert.equal(forward.apple, start.apple);
  assert.equal(forward.score, 0);
  checkRun(forward);
  assert.deepEqual(start, createSnake(10));
  assert.ok(!Object.isFrozen(start) && !Object.isFrozen(start.body));
});

test('all four wall collisions preserve the last legal body without wrapping', () => {
  for (const [directions, edge] of [['1'.repeat(9), 152], ['0'.repeat(9), 8],
    ['2'.repeat(9), 280], ['0' + '3'.repeat(9), 119]]) {
    const before = walk(createSnake(0), directions.slice(0, -1));
    const end = snakeTick(before);
    assert.ok(!before.over && end.over && !end.won);
    assert.equal(end.crash, -1);
    assert.deepEqual(end.body, before.body);
    assert.equal(end.body[0], edge);
    assert.equal(end.ticks, directions.length);
    assert.equal(snakeTick(end), null);
    checkRun(end);
  }
});

test('a moving tail is safe but the same turn after eating strikes a body segment', () => {
  const start = createSnake(0);
  const loop = walk(start, '0321'.repeat(10));
  assert.equal(loop.score, 0);
  assert.ok(!loop.over);
  assert.equal(loop.body[0], start.body[0]);
  const fed = walk(start, '1111');
  assert.equal(fed.score, 1);
  assert.deepEqual(fed.body, [148,147,146,145,144]);
  const before = walk(fed, '03');
  const crash = snakeTick(before, 2);
  assert.ok(crash.over && !crash.won);
  assert.equal(crash.dir, 2);
  assert.equal(crash.crash, 147);
  assert.equal(crash.score, 1);
  assert.equal(crash.ticks, 7);
  assert.deepEqual(crash.body, before.body);
  assert.equal(snakeTick(crash, 1), null);
});

test('deterministic apples vary by seed and remain independent of speed and tick count', () => {
  const targets = new Set();
  for (let seed = 0; seed < 512; seed++) {
    const direct = walk(createSnake(seed, 'turbo'), '1111');
    const detour = walk(createSnake(seed, 'chill'), '03211111');
    checkRun(direct);
    assert.equal(detour.apple, direct.apple);
    assert.deepEqual(detour.body, direct.body);
    targets.add(direct.apple);
  }
  assert.ok(targets.size > 180);
});

test('seeded games agree with an independent coordinate simulation through every legal and fatal tick', () => {
  let sequence = 15;
  for (let seed = 0; seed < 300; seed++) {
    let run = createSnake(seed);
    let body = [[8,8], [7,8], [6,8], [5,8]];
    let score = 0;
    do {
      sequence = (Math.imul(sequence, 1664525) + 1013904223) >>> 0;
      const turn = (sequence >>> 29) - 1;
      const dir = run.ticks < 4 ? 1 : (run.dir + (turn === -1 || turn === 1 ? turn : 0) + 4) % 4;
      const [x,y] = body[0];
      const candidate = [[x,y-1], [x+1,y], [x,y+1], [x-1,y]][dir];
      const next = candidate[0] + candidate[1] * SIDE;
      const out = candidate.some(n => n < 0 || n >= SIDE);
      const eats = !out && next === run.apple;
      const rest = eats ? body : body.slice(0,-1);
      const hit = rest.some(([a,b]) => candidate[0] === a && candidate[1] === b);
      if (!out && !hit) {
        body = [candidate, ...rest];
        if (eats) score++;
      }
      const previous = run;
      run = snakeTick(run, dir);
      checkRun(run);
      assert.deepEqual(run.body, body.map(([a,b]) => b * SIDE + a));
      assert.equal(run.dir, dir);
      assert.equal(run.score, score);
      assert.equal(run.ticks, previous.ticks + 1);
      assert.equal(run.over, out || hit);
      assert.equal(run.crash, hit ? next : -1);
      if (!eats) assert.equal(run.apple, previous.apple);
      assert.ok(run.ticks < 10000);
    } while (!run.over);
  }
});

test('batch validation rejects incorrect seats, stale clocks, malformed input and illegal suffixes atomically', () => {
  const initial = createSnakeMatch(25);
  const packet = '0:' + '0321'.repeat(16);
  for (const seat of [-1, 0, 3, '1', 1.5, null]) assert.equal(advanceSnake(initial, seat, packet), null);
  for (const command of ['', '0:', '0', '00:1', '1:1', '0:1:1', '-0:1', '0:4', '0:13',
    '0:002', '0:1111111111', '0:\n', '0:1\r\n', '0: 1', '0:１', null, {}, ['0:1'], 1, packet+'0']) {
    assert.equal(advanceSnake(initial, 1, command), null, String(command));
  }
  const p = advanceSnake(initial, 1, packet);
  assert.equal(p.runs[0].ticks, 64);
  assert.equal(advanceSnake(p, 1, packet), null);
  assert.equal(advanceSnake(p, 1, '64:1').runs[0].ticks, 65);
  assert.deepEqual(initial, createSnakeMatch(25));
});

test('seats advance independently on both starters, with immutable results and no input mutation', () => {
  for (const starter of [1,2]) {
    const start = createSnakeMatch(0xffffffff, 'chill', starter);
    const saved = JSON.parse(JSON.stringify(start));
    assert.equal(start.turn, starter);
    assert.deepEqual(start.runs[0], start.runs[1]);
    const a = advanceSnake(saved, 1, '0:1111');
    const b = advanceSnake(start, 2, '0:000');
    const both = advanceSnake(a, 2, '0:000');
    assert.deepEqual(both, advanceSnake(b, 1, '0:1111'));
    assert.equal(both.turn, starter);
    assert.equal(both.winner, 0);
    assert.equal(both.draw, false);
    assert.equal(both.runs[0].score, 1);
    assert.equal(both.runs[1].score, 0);
    for (const state of [start, a, b, both]) {
      assert.ok(Object.isFrozen(state) && Object.isFrozen(state.runs));
      state.runs.forEach(checkRun);
    }
    assert.deepEqual(saved, start);
    assert.ok(saved.runs.every(run => !Object.isFrozen(run) && !Object.isFrozen(run.body)));
  }
});

test('wait for both runs to finish, then award a win or a draw exactly once', () => {
  const one = '0:1111032';
  const zero = '0:000000000';
  for (const [a,b,winner] of [[one,zero,1],[zero,one,2],[one,one,0],[zero,zero,0]]) {
    const initial = createSnakeMatch(0);
    const first = advanceSnake(initial, 1, a);
    const second = advanceSnake(initial, 2, b);
    assert.equal(first.turn, 2);
    assert.equal(second.turn, 1);
    assert.equal(first.winner, 0);
    assert.equal(first.draw, false);
    assert.equal(advanceSnake(first, 1, first.runs[0].ticks + ':1'), null);
    const final = advanceSnake(first, 2, b);
    assert.deepEqual(final, advanceSnake(second, 1, a));
    assert.equal(final.winner, winner);
    assert.equal(final.draw, !winner);
    assert.equal(advanceSnake(final, 2, '0:1'), null);
  }
});

// Follow a closed loop covering all but the top-left corner. On this seed
// the corner is the final apple, so all 285 are reachable without fixtures.
function snakeRoute() {
  const path = [];
  for (let x = 1; x < SIDE; x += 2) path.push(SIDE+x,x,x+1,SIDE+x+1);
  for (let y = 2; y < SIDE; y++) {
    for (let x = 1; x < SIDE; x++) path.push(y*SIDE+(y%2 ? x : SIDE-x));
  }
  for (let y = SIDE - 1; y > 0; y--) path.push(y*SIDE);
  path.reverse();
  const directions = new Map();
  for (const [i, cell] of path.entries()) {
    const delta = path[(i + 1) % path.length] - cell;
    directions.set(cell, [-SIDE,1,SIDE,-1].indexOf(delta));
  }
  return directions;
}

test('a legal full-board game wins on the last apple, also when replayed in batches', () => {
  const route = snakeRoute();
  let run = createSnake(488);
  let match = createSnakeMatch(488);
  let directions = '';
  while (!run.over) {
    assert.ok(run.ticks < 100000);
    const head = run.body[0];
    const dir = run.apple === 0 && head === 1 ? 3 : route.get(head);
    directions += dir;
    const score = run.score;
    run = snakeTick(run,dir);
    if (run.score !== score) checkRun(run);
    if (directions.length === 64 || run.over) {
      match = advanceSnake(match, 2, match.runs[1].ticks + ':' + directions);
      assert.deepEqual(match.runs[1], run);
      directions = '';
    }
  }
  assert.equal(run.score, 285);
  assert.ok(run.won);
  assert.equal(run.apple, -1);
  assert.equal(run.body[0], 0);
  assert.equal(snakeTick(run), null);
  assert.equal(advanceSnake(match, 1, '0:000000000').winner, 2);
});
