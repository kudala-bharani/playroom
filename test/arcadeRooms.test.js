import assert from 'node:assert/strict';
import test from 'node:test';
import { createSnakeMatch } from '../lib/snake.js';
import { command, fixture } from './roomFixture.js';

const roomFields = [
  'code', 'token', 'seat', 'game', 'status', 'position', 'round', 'scores',
  'rematch', 'left', 'online', 'version', 'expiresAt',
].sort();
const sudokuFields = [
  'game', 'level', 'starter', 'turn', 'solo', 'winner', 'draw', 'last', 'wrong',
  'givens', 'board', 'owners', 'points', 'mistakes', 'attempts', 'bonus',
].sort();
const create = options => ({ action: 'create', requestId: crypto.randomUUID(), ...options });
const join = ({ code }) => ({ action: 'join', code, requestId: crypto.randomUUID() });
const move = (player, room, value) => ({ ...command(room, 'move', value), token: player.token });

function arcade(t) {
  const f = fixture(t);
  const row = code => f.sqlite.prepare('SELECT * FROM rooms WHERE code = ?').get(code);
  const state = room => JSON.parse(row(room.code).match_json).position;

  // Check every response, including failures and conflicting requests. The
  // answer key and attempted digits may only appear in the private SQL row.
  async function post(message, expected = 200) {
    const result = await f.post(message, expected);
    const text = JSON.stringify(result);
    assert.doesNotMatch(text, /"(solution|moves|match_json|host_hash|guest_hash)":/);
    if (result.error) {
      assert.deepEqual(Object.keys(result).sort(), result.room ? ['error', 'message', 'room'] : ['error', 'message']);
      if (!result.room) return result;
    }
    const room = result.room ?? result;
    assert.deepEqual(Object.keys(room).sort(), roomFields);
    if (message.token) assert.equal(room.token, message.token);
    const stored = row(room.code);
    for (const hash of [stored.host_hash, stored.guest_hash]) if (hash) assert.ok(!text.includes(hash));
    const position = JSON.parse(stored.match_json).position;
    assert.equal(room.game, position.game);
    if (room.game === 'sudoku') {
      assert.deepEqual(Object.keys(room.position).sort(), sudokuFields);
      assert.equal(room.position.solo, false);
      // A concurrent vote or move may have already written the next version.
      if (room.version === stored.version) {
        const { moves, solution, ...visible } = position;
        assert.equal(solution.length, 81);
        const bonus = visible.wrong || visible.last < 0 ? 0 : completedUnits(visible.board, visible.last);
        assert.deepEqual(room.position, { ...visible, attempts: moves.length, bonus });
      }
    } else if (room.version === stored.version) assert.deepEqual(room.position, position);
    return result;
  }

  async function reject(request, error) {
    const result = await post(request, 409);
    assert.equal(result.error, error);
    return result.room;
  }

  async function open(options) {
    const host = await post(create(options));
    const guest = await post(join(host));
    return [await post(command(host)), guest];
  }

  async function rematch(players, ended) {
    const votes = players.map(player => ({ ...command(ended, 'rematch'), token: player.token }));
    f.race();
    await Promise.all(votes.map(request => post(request)));
    const fresh = await post(command(players[0]));
    assert.equal(fresh.status, 'playing');
    assert.equal(fresh.round, ended.round + 1);
    assert.equal(fresh.version, ended.version + 2);
    assert.equal(fresh.position.starter, 3 - ended.position.starter);
    assert.equal(fresh.position.turn, fresh.position.starter);
    assert.deepEqual(fresh.rematch, [false, false]);
    assert.deepEqual(fresh.scores, ended.scores);
    assert.deepEqual(await post(votes[0]), fresh);
    return fresh;
  }

  return { post, state, reject, open, rematch, race: f.race };
}

for (const [game, key, choices] of [
  ['snake', 'speed', ['classic', 'chill', 'turbo']],
  ['sudoku', 'level', ['easy', 'medium', 'hard']],
]) {
  test(game + ' rooms validate options and coalesce simultaneous create and join retries', async t => {
    const { post, state, reject, race } = arcade(t);
    for (const invalid of [null, false, 1, '', 'Easy', 'fast', 'constructor', {}, [choices[0]]]) {
      assert.equal((await post(create({ game, [key]: invalid }), 400)).error, 'invalid_request');
    }
    for (const option of [undefined, ...choices]) {
      const request = create({ game, [key]: option });
      const [host, retry] = await Promise.all([post(request), post(request)]);
      assert.deepEqual(retry, host);
      assert.equal(host.status, 'waiting');
      assert.equal(host.position[key], option ?? choices[0]);
      const original = state(host);
      await reject(command(host, 'move', game === 'snake' ? '0:1' : 1), 'waiting');
      const changed = choices.find(value => value !== host.position[key]);
      await post({ ...request, [key]: changed }, 400);
      const enter = join(host);
      race();
      const [guest, duplicate] = await Promise.all([post(enter), post(enter)]);
      assert.deepEqual(duplicate, guest);
      assert.equal(guest.status, 'playing');
      assert.equal(guest.version, host.version + 1);
      assert.equal(guest.seat, 2);
      assert.notEqual(guest.token, host.token);
      assert.deepEqual(guest.position, host.position);
      assert.deepEqual(state(guest), original);
      await reject(join(host), 'full');
      await post({ ...command(host), token: '0'.repeat(64) }, 403);
      const value = game === 'snake' ? '0:1' : original.board.indexOf(0) * 10 + 1;
      const first = await post(move(host, guest, value));
      assert.deepEqual(await post(request), first);
      assert.deepEqual((await post(enter)).position, first.position);
      const closed = await post(command(guest, 'leave'));
      assert.equal(closed.status, 'closed');
      await reject(move(host, closed, value), 'closed');
    }
  });
}

test('Snake rejects malformed batches and applies one copy of a simultaneous same-seat retry', async t => {
  const { post, reject, open, race } = arcade(t);
  const [host, guest] = await open({ game: 'snake', speed: 'chill' });
  const batch = '0:' + '0321'.repeat(16);
  const request = { ...command(guest, 'move', batch), seat: 1, runs: [], score: 285, winner: 2 };
  for (const value of [undefined, 1, {}, [], '1:1', '0:13', '0:1x', '0:1111111111', batch + '0']) {
    assert.deepEqual(await reject(move(guest, guest, value), 'invalid_move'), guest);
  }
  for (const version of [undefined, null, 0, -1, '2', 1.5, guest.version + 1]) {
    assert.deepEqual(await reject({ ...request, version }, 'stale'), guest);
  }
  for (const round of [undefined, '1', 0, 2]) await reject({ ...request, round }, 'stale');
  await reject(command(host, 'rematch'), 'not_ended');
  race();
  const results = await Promise.all([post(request, null), post(request, null)]);
  const current = results.find(result => !result.error);
  assert.deepEqual(results.find(result => result.error === 'invalid_move').room, current);
  assert.equal(current.version, guest.version + 1);
  assert.deepEqual(current.position.runs.map(run => run.ticks), [0, 64]);
  assert.deepEqual(current.position.runs.map(run => run.score), [0, 0]);
  assert.deepEqual(current.scores, [0, 0, 0]);
  assert.deepEqual(await reject(request, 'invalid_move'), current);
  assert.deepEqual((await post(command(host))).position, current.position);
});

test('concurrent Snake runs advance independently, award both seats and draws once, and isolate rematches', async t => {
  const { post, reject, open, race, rematch } = arcade(t);
  const players = await open({ game: 'snake', speed: 'turbo' });
  let room = players[0];
  const scores = [0, 0, 0];
  for (const winner of [1, 2, 0]) {
    const { seed, starter } = room.position;
    assert.deepEqual(room.position, createSnakeMatch(seed, 'turbo', starter));
    const first = players.map(player => move(player, room, winner && player.seat !== winner ? '0:000' : '0:11'));
    race();
    const replies = await Promise.all(first.map(request => post(request)));
    assert.deepEqual(replies.map(r => r.version).sort((a, b) => a - b), [room.version + 1, room.version + 2]);
    // The slower client is allowed to send its next batch with an older
    // board version. Only its own clock and round have to match.
    const middle = players.map((player, i) => move(player, replies[i], first[i].move === '0:11' ? '2:11' : '3:000'));
    await post(middle[0]);
    const shared = await post(middle[1]);
    assert.equal(shared.version, room.version + 4);
    assert.deepEqual(shared.position.runs.map(run => run.ticks), middle.map(m => m.move === '2:11' ? 4 : 6));
    const ends = players.map((player, i) => {
      const run = shared.position.runs[i];
      // Hit the body without eating a second apple, whichever side it fell on.
      const turn = [130, 131].includes(run.apple) ? '230' : '032';
      return move(player, shared, run.score ? '4:' + turn : '6:000');
    });
    const partial = await post(ends[0]);
    assert.equal(partial.status, 'playing');
    assert.equal(partial.position.turn, 2);
    assert.deepEqual(partial.scores, scores);
    await reject(ends[0], 'invalid_move');
    race();
    const finals = await Promise.all([post(ends[1], null), post(ends[1], null)]);
    const ended = finals.find(result => !result.error);
    assert.deepEqual(finals.find(result => result.error === 'ended').room, ended);
    assert.equal(ended.version, room.version + 6);
    assert.equal(ended.status, 'ended');
    assert.equal(ended.position.winner, winner);
    assert.equal(ended.position.draw, winner === 0);
    assert.deepEqual(ended.position.runs.map(run => run.score), players.map(p => Number(!winner || p.seat === winner)));
    scores[winner ? winner - 1 : 2]++;
    assert.deepEqual(ended.scores, scores);
    room = await rematch(players, ended);
    for (const request of first) {
      assert.deepEqual((await reject(request, 'stale')).position, room.position);
      await reject({ ...request, version: room.version }, 'stale');
    }
  }
});

test('Sudoku keeps wrong attempts private, passes the turn and rejects stale or illegal moves', async t => {
  const { post, reject, open, state, race } = arcade(t);
  const [host, guest] = await open({ game: 'sudoku', level: 'medium' });
  const { board, solution } = state(host);
  const index = board.indexOf(0);
  const correct = index * 10 + solution[index];
  const wrong = index * 10 + solution[index] % 9 + 1;
  const clue = board.findIndex(Boolean);
  for (const value of [0, -1, 810, 22.5, '11', '0:1', [], null, {}, index * 10, clue * 10 + board[clue]]) {
    assert.deepEqual(await reject(command(host, 'move', value), 'invalid_move'), host);
  }
  await reject(command(guest, 'move', correct), 'not_your_turn');
  for (const action of ['roll', 'resign', 'offer']) await reject(command(host, action), 'invalid_move');
  const request = { ...command(host, 'move', wrong), solution: [], moves: [], points: [99, 0], solo: true };
  race();
  const both = await Promise.all([post(request, null), post(request, null)]);
  const missed = both.find(result => !result.error);
  assert.deepEqual(both.find(result => result.error === 'stale').room, missed);
  assert.equal(missed.position.turn, 2);
  assert.equal(missed.position.wrong, true);
  assert.equal(missed.position.last, index);
  assert.equal(missed.position.attempts, 1);
  assert.equal(missed.position.bonus, 0);
  assert.deepEqual(missed.position.board, board);
  assert.deepEqual(missed.position.mistakes, [1, 0]);
  assert.deepEqual(missed.position.points, [0, 0]);
  assert.deepEqual(state(missed).moves, [wrong]);
  await reject(command(missed, 'move', correct), 'not_your_turn');
  const saved = await post(move(guest, missed, correct));
  assert.equal(saved.position.owners[index], 2);
  assert.equal(saved.position.board[index], solution[index]);
  assert.equal(saved.position.turn, 1);
  assert.equal(saved.position.wrong, false);
  assert.deepEqual(state(saved).moves, [wrong, correct]);
  await reject(move(host, saved, correct), 'invalid_move');
  assert.deepEqual((await reject(request, 'stale')).position, saved.position);
  assert.deepEqual((await post(command(host))).position, saved.position);
});

function completedUnits(board, index) {
  const row = Math.floor(index / 9), column = index % 9;
  const box = 27 * Math.floor(row / 3) + 3 * Math.floor(column / 3);
  const offsets = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return [
    offsets.every(i => board[9 * row + i]),
    offsets.every(i => board[9 * i + column]),
    offsets.every(i => board[box + 9 * Math.floor(i / 3) + i % 3]),
  ].filter(Boolean).length;
}

test('Sudoku awards completed rows, columns and boxes, settles each round once and rotates starters', async t => {
  const { post, reject, open, state, race, rematch } = arcade(t);
  // Reproducible puzzles. On the first easy board, one mistake after the
  // first placement and then filling in reading order earns each player 33.
  let sample = 0;
  t.mock.method(Math, 'random', () => sample);
  for (const level of ['easy', 'medium', 'hard']) {
    sample = 0;
    const players = await open({ game: 'sudoku', level });
    let room = players[0];
    const scores = [0, 0, 0];
    for (const round of [1, 2]) {
      const { board, solution, moves } = state(room);
      assert.deepEqual(moves, []);
      assert.equal(room.position.level, level);
      assert.deepEqual(room.position.board, room.position.givens);
      assert.deepEqual(room.position.owners, Array(81).fill(0));
      assert.deepEqual(room.position.mistakes, [0, 0]);
      assert.deepEqual(room.position.points, [0, 0]);
      const points = [0, 0];
      let seat = round;
      let attempts = 0;
      while (board.includes(0)) {
        const index = board.indexOf(0);
        const miss = round === 1 && attempts === 1;
        const digit = miss ? solution[index] % 9 + 1 : solution[index];
        const request = move(players[seat - 1], room, index * 10 + digit);
        if (!miss) board[index] = digit;
        const bonus = miss ? 0 : completedUnits(board, index);
        if (!miss) points[seat - 1] += 1 + bonus;
        const before = room.version;
        if (board.includes(0)) {
          room = await post(request);
          assert.equal(room.status, 'playing');
          assert.deepEqual(room.scores, scores);
        } else {
          assert.equal(bonus, 3);
          race();
          const results = await Promise.all([post(request, null), post(request, null)]);
          room = results.find(result => !result.error);
          assert.deepEqual(results.find(result => result.error === 'stale').room, room);
        }
        assert.equal(room.version, before + 1);
        assert.equal(room.position.attempts, ++attempts);
        assert.equal(room.position.owners[index], miss ? 0 : seat);
        assert.equal(room.position.bonus, bonus);
        assert.equal(room.position.wrong, miss);
        assert.deepEqual(room.position.points, points);
        assert.deepEqual(room.position.board, board);
        seat = 3 - seat;
        assert.equal(room.position.turn, seat);
      }
      const winner = points[0] === points[1] ? 0 : points[0] > points[1] ? 1 : 2;
      scores[winner ? winner - 1 : 2]++;
      if (level === 'easy' && round === 1) assert.deepEqual(points, [33, 33]);
      assert.equal(room.status, 'ended');
      assert.equal(room.position.winner, winner);
      assert.equal(room.position.draw, !winner);
      assert.deepEqual(room.scores, scores);
      for (const player of players) assert.deepEqual((await post(command(player))).position, room.position);
      await reject(command(room, 'move', 1), 'ended');
      sample = round / 16;
      const prior = room;
      room = await rematch(players, prior);
      assert.notDeepEqual(room.position.givens, prior.position.givens);
      const index = room.position.board.indexOf(0);
      const value = index * 10 + state(room).solution[index];
      const oldMove = move(players[room.position.turn - 1], prior, value);
      await reject(oldMove, 'stale');
      await reject({ ...oldMove, version: room.version }, 'stale');
    }
  }
});
