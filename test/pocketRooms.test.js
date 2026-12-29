import test from 'node:test';
import assert from 'node:assert/strict';
import { command, fixture, game } from './roomFixture.js';
import { memoryView } from '../lib/memory.js';
import { createMancala, stepMancala } from '../lib/mancala.js';

const create = (count, bots, size) => ({
  action: 'create', game: 'memory', count, bots, size, requestId: crypto.randomUUID(),
});
const join = ({ code }) => ({ action: 'join', code, requestId: crypto.randomUUID() });
const move = (player, current, index) => ({ ...command(player, 'move', index), version: current.version });
const vote = (player, current) => ({ ...command(player, 'rematch'), round: current.round });
const roomKeys = [
  'botSeats', 'bots', 'code', 'count', 'expiresAt', 'game', 'joined', 'left', 'occupied',
  'online', 'position', 'rematch', 'round', 'scores', 'seat', 'status', 'token', 'version',
].sort();
const viewKeys = [
  'attempts', 'count', 'draw', 'faces', 'flips', 'game', 'last', 'open', 'owners',
  'points', 'size', 'starter', 'turn', 'winner',
].sort();

function memoryRoom(t) {
  const f = fixture(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const row = code => f.sqlite.prepare('SELECT * FROM rooms WHERE code = ?').get(code);
  const state = room => JSON.parse(row(room.code).match_json).position;

  // Exercise the real request handler and compare every successful snapshot
  // and every conflict against both an allowlist and the private SQLite row.
  async function post(message, expected = 200) {
    const data = await f.post(message, expected);
    const text = JSON.stringify(data);
    assert.doesNotMatch(text, /"(cards|moves|extraSeats|initialBots|botAt|hash|seen|match_json)":/);
    if (data.error) {
      assert.deepEqual(Object.keys(data).sort(), data.room ? ['error', 'message', 'room'] : ['error', 'message']);
      if (!data.room) return data;
    }
    const room = data.room ?? data;
    const publicState = room.position;
    assert.deepEqual(Object.keys(room).sort(), roomKeys);
    assert.deepEqual(Object.keys(publicState).sort(), viewKeys);
    assert.equal(room.game, 'memory');
    if (message.token) assert.equal(room.token, message.token);
    assert.equal(publicState.faces.length, publicState.size * 2);
    for (const [index, face] of publicState.faces.entries()) {
      if (publicState.owners[index] || publicState.open.includes(index)) {
        assert.ok(Number.isInteger(face) && face >= 0 && face < 12);
      } else assert.equal(face, -1);
    }
    const stored = row(room.code);
    const match = JSON.parse(stored.match_json);
    for (const hash of [stored.host_hash, stored.guest_hash, ...match.extraSeats.map(player => player?.hash)]) {
      if (hash) assert.ok(!text.includes(hash));
    }
    // Two overlapping joins or votes can legitimately return adjacent versions.
    if (room.version === stored.version) assert.deepEqual(publicState, memoryView(match.position));
    return data;
  }

  async function open(count, bots, size, humans = count - bots) {
    const players = [await post(create(count, bots, size))];
    while (players.length < humans) players.push(await post(join(players[0])));
    return players;
  }

  async function tick(players, current, delay) {
    const [one, two] = players;
    now += delay - 1;
    assert.equal((await post(command(one))).version, current.version);
    now++;
    f.race();
    const [a, b] = await Promise.all([post(command(one)), post(command(two))]);
    assert.equal(a.version, current.version + 1);
    assert.equal(b.version, a.version);
    assert.deepEqual(a.position, b.position);
    assert.deepEqual(a.scores, b.scores);
    return a;
  }
  return { post, open, tick, state, race: f.race, advance: ms => { now += ms; } };
}

test('online Memory validates seats and pair counts and retries the original private deal', async t => {
  const { post, state, race } = memoryRoom(t);
  for (const size of [null, 0, 3, 5, 7, 10, 8.5, 13, '6', true]) {
    assert.equal((await post(create(3, 1, size), 400)).error, 'invalid_request');
  }
  for (const [count, bots] of [[1, 0], [5, 0], [2, 1], [3, 2], [4, -1], [3, 0.5], ['4', 0], [3, null]]) {
    assert.equal((await post(create(count, bots, 8), 400)).error, 'invalid_request');
  }
  const request = create(3, 1);
  const [host, retry] = await Promise.all([post(request), post(request)]);
  assert.deepEqual(retry, host);
  const original = state(host);
  assert.equal(host.position.size, 8);
  assert.deepEqual(host.position.faces, Array(16).fill(-1));
  assert.equal((await post(move(host, host, 0), 409)).error, 'waiting');
  for (const change of [{ size: 12 }, { bots: 0 }, { count: 4 }]) {
    assert.equal((await post({ ...request, ...change }, 400)).error, 'invalid_request');
  }

  const enter = join(host);
  race();
  const [guest, again] = await Promise.all([post(enter), post(enter)]);
  assert.deepEqual(again, guest);
  assert.notEqual(guest.token, host.token);
  assert.equal(guest.status, 'playing');
  assert.deepEqual(guest.botSeats, [3]);
  assert.deepEqual(state(host), original);
  assert.equal((await post(join(host), 409)).error, 'full');
  const first = await post(move(host, guest, 0));
  assert.deepEqual(await post(request), first);
  assert.deepEqual((await post(enter)).position, first.position);
  assert.deepEqual(state(host).cards, original.cards);
  const wrong = await post({ ...command(host), token: '0'.repeat(64) }, 403);
  assert.equal(wrong.room, undefined);
  const another = await post(create(2, 0, 6));
  assert.equal((await post({ ...command(guest), code: another.code }, 403)).room, undefined);
});

test('concurrent Memory flips claim a tile once, block invalid actions and hide a miss on schedule', async t => {
  const { post, open, state, race, tick } = memoryRoom(t);
  const [host, guest] = await open(2, 0, 6);
  for (const index of [null, undefined, '0', -1, 12, 1.5, false, [], {}]) {
    assert.equal((await post(move(host, guest, index), 409)).error, 'invalid_move');
  }
  assert.equal((await post(move(guest, guest, 1), 409)).error, 'not_your_turn');
  for (const action of ['roll', 'offer', 'accept', 'resign']) {
    assert.equal((await post(command(await post(command(host)), action), 409)).error, 'invalid_move');
  }
  const firstRequest = {
    ...move(host, guest, 0), seat: 2, points: [9, 9], cards: [5, 5], position: { winner: 2 },
  };
  race();
  const firstResults = await Promise.all([post(firstRequest, null), post(firstRequest, null)]);
  const first = firstResults.find(r => !r.error);
  assert.deepEqual(firstResults.find(r => r.error === 'stale').room, first);
  assert.deepEqual(first.position.open, [0]);
  assert.equal(first.position.flips, 1);
  assert.equal(first.position.attempts, 0);
  assert.equal((await post(move(host, first, 0), 409)).error, 'invalid_move');
  assert.deepEqual((await post(command(guest))).position, first.position);

  const cards = state(host).cards;
  const other = cards.findIndex(id => id !== cards[0]);
  const missed = await post(move(host, first, other));
  assert.deepEqual(missed.position.open, [0, other]);
  assert.equal(missed.position.turn, 1);
  assert.equal(missed.position.attempts, 1);
  assert.equal((await post(move(host, missed, 3), 409)).error, 'invalid_move');
  assert.equal((await post(command(host, 'clear'), 400)).error, 'invalid_request');
  const hidden = await tick([host, guest], missed, 1550);
  assert.equal(hidden.position.turn, 2);
  assert.equal(hidden.position.flips, 2);
  assert.deepEqual(hidden.position.open, []);
  assert.deepEqual(hidden.position.faces, Array(12).fill(-1));
  assert.deepEqual((await post(move(host, missed, 0), 409)).room.position, hidden.position);

  const partner = cards.indexOf(cards[0], 1);
  const next = await post(move(guest, hidden, 0));
  const claim = await post(move(guest, next, partner));
  assert.deepEqual(claim.position.points, [0, 1]);
  assert.equal(claim.position.turn, 2);
  assert.deepEqual(claim.position.open, []);
  assert.equal(claim.position.owners[partner], 2);
  assert.equal((await post(move(guest, claim, partner), 409)).error, 'invalid_move');
  assert.equal((await post(move(host, claim, 3), 409)).error, 'not_your_turn');
  assert.deepEqual((await post(command(host))).position, claim.position);
});

test('Memory fills lobby gaps, preserves human seats and runs one timed bot flip per poll race', async t => {
  const { open, post, state, tick, advance } = memoryRoom(t);
  const [host, departed, third] = await open(4, 0, 12, 3);
  const vacancy = await post(command(departed, 'leave'));
  assert.deepEqual(vacancy.occupied, [true, false, true, false]);
  assert.equal((await post({ ...command(third, 'fill'), version: vacancy.version }, 409)).error, 'invalid_fill');
  const full = await post({ ...command(host, 'fill'), version: vacancy.version });
  assert.deepEqual(full.botSeats, [2, 4]);
  assert.equal((await post(command(third))).seat, 3);
  assert.equal((await post(command(departed), 403)).error, 'unauthorized');
  assert.equal((await post(join(host), 409)).error, 'full');

  const cards = state(host).cards;
  const first = await post(move(host, full, 0));
  const missed = await post(move(host, first, cards.findIndex(id => id !== cards[0])));
  const players = [host, third];
  const hidden = await tick(players, missed, 1550);
  assert.equal(hidden.position.turn, 2);
  const botFirst = await tick(players, hidden, 810);
  assert.equal(botFirst.position.open.length, 1);
  assert.equal(botFirst.position.flips, 3);
  assert.equal(botFirst.position.turn, 2);
  assert.equal((await post(move(host, botFirst, 0), 409)).error, 'not_your_turn');
  const botSecond = await tick(players, botFirst, 810);
  assert.equal(botSecond.position.flips, 4);
  assert.equal(botSecond.position.attempts, 2);
  const closed = await post(command(third, 'leave'));
  assert.equal(closed.status, 'closed');
  assert.equal(closed.left, 3);
  advance(5000);
  assert.deepEqual((await post(command(host))).position, botSecond.position);
  assert.equal((await post(move(host, closed, 1), 409)).error, 'closed');
});

// Play from the public stream only. Store faces revealed during the game,
// use known pairs where possible, and explore unknown tiles otherwise.
function humanChoice(position, seen) {
  const remaining = position.owners.flatMap((owner, i) => owner || position.open.includes(i) ? [] : [i]);
  if (position.open.length === 1) {
    const face = position.faces[position.open[0]];
    const partner = remaining.find(i => seen.get(i) === face);
    if (partner !== undefined) return partner;
  } else {
    const known = new Set();
    for (const i of remaining) {
      if (!seen.has(i)) continue;
      if (known.has(seen.get(i))) return i;
      known.add(seen.get(i));
    }
  }
  return remaining.find(i => !seen.has(i)) ?? remaining[0];
}

test('all 18 Memory size and seat combinations finish full games and rotate every rematch', async t => {
  const { open, post, race, tick } = memoryRoom(t);
  let rounds = 0;
  for (const size of [6, 8, 12]) for (const count of [2, 3, 4]) for (let bots = 0; bots <= count - 2; bots++) {
    const players = await open(count, bots, size);
    let current = players.at(-1);
    const scores = Array(count).fill(0);
    for (let starter = 1; starter <= count; starter++) {
      const seen = new Map();
      assert.equal(current.status, 'playing');
      assert.equal(current.round, starter);
      assert.equal(current.position.starter, starter);
      assert.equal(current.position.turn, starter);
      assert.equal(current.position.size, size);
      assert.equal(current.position.flips, 0);
      assert.deepEqual(current.position.faces, Array(size * 2).fill(-1));
      while (current.status === 'playing') {
        const { version, position } = current;
        const actor = players[position.turn - 1];
        const hiding = position.open.length === 2;
        if (hiding || !actor) current = await tick(players, current, hiding ? 1550 : 810);
        else current = await post(move(actor, current, humanChoice(position, seen)));
        assert.equal(current.version, version + 1);
        assert.equal(current.position.flips, position.flips + Number(!hiding));
        assert.equal(current.position.attempts, Math.floor(current.position.flips / 2));
        assert.ok(current.position.attempts <= size * (2 * size - 1));
        current.position.faces.forEach((face, index) => {
          if (face !== -1) seen.set(index, face);
        });
      }
      const { winner, draw, points, owners } = current.position;
      if (winner) scores[winner - 1]++;
      assert.equal(current.status, 'ended');
      assert.equal(draw, !winner);
      assert.equal(points.reduce((sum, score) => sum + score), size);
      assert.ok(owners.every(Boolean));
      assert.deepEqual(current.scores, scores);
      for (const actor of players) assert.deepEqual((await post(command(actor))).position, current.position);
      assert.equal((await post(move(players[0], current, 0), 409)).error, 'ended');
      const votes = players.map(player => vote(player, current));
      const first = await post(votes[0]);
      assert.equal(first.status, 'ended');
      assert.deepEqual(await post(votes[0]), first);
      if (players.length > 2) race();
      await Promise.all(votes.slice(1).map(request => post(request)));
      const next = await post(command(players[0]));
      assert.equal(next.version, current.version + players.length);
      assert.equal(next.position.turn, starter % count + 1);
      assert.deepEqual(next.rematch, Array(count).fill(false));
      assert.deepEqual(next.scores, scores);
      assert.deepEqual(await post(votes[0]), next);
      current = next;
      rounds++;
    }
  }
  assert.equal(rounds, 60);
});

test('a last-pair race in Memory can end in a three-way tie without incrementing wins', async t => {
  const { post, open, tick, race, state } = memoryRoom(t);
  const players = await open(3, 0, 6);
  let room = players.at(-1);
  const { cards } = state(room);
  const pairs = [...new Set(cards)].map(face => [cards.indexOf(face), cards.lastIndexOf(face)]);
  for (const [seat, player] of players.entries()) {
    for (let n = 0; n < 2; n++) {
      const [one, two] = pairs.shift();
      room = await post(move(player, room, one));
      const request = move(player, room, two);
      if (pairs.length) room = await post(request);
      else {
        race();
        const both = await Promise.all([post(request, null), post(request, null)]);
        room = both.find(reply => !reply.error);
        assert.deepEqual(both.find(reply => reply.error === 'stale').room, room);
      }
    }
    if (seat < 2) {
      room = await post(move(player, room, pairs[0][0]));
      room = await post(move(player, room, pairs[1][0]));
      room = await tick(players, room, 1550);
    }
  }
  assert.equal(room.status, 'ended');
  assert.equal(room.position.draw, true);
  assert.deepEqual(room.position.points, [2, 2, 2]);
  assert.deepEqual(room.scores, [0, 0, 0]);
});

test('Mancala rejects the wrong row, stores, empty pits and stale submissions after a bonus turn', async t => {
  const { post, host, guest, sync, race } = await game(t, 'mancala');
  const initial = await sync(1);
  assert.deepEqual(initial.position, createMancala());
  assert.equal((await post(command(guest, 'move', 9), 409)).error, 'not_your_turn');
  for (const pit of [-1, 6, 7, 12, 13, 14, '2', 2.5, null, true, {}, []]) {
    const rejected = await post(command(initial, 'move', pit), 409);
    assert.equal(rejected.error, 'invalid_move');
    assert.deepEqual(rejected.room, initial);
  }
  for (const action of ['roll', 'offer', 'accept', 'decline', 'resign']) {
    assert.equal((await post(command(initial, action), 409)).error, 'invalid_move');
  }
  const first = { ...command(initial, 'move', 2), turn: 2, board: [], scores: [0, 20, 0] };
  race();
  const outcomes = await Promise.all([post(first, null), post(first, null)]);
  const accepted = outcomes.find(result => result.status === 'playing');
  assert.deepEqual(outcomes.find(result => result.error === 'stale').room, accepted);
  assert.deepEqual(accepted.position.board, [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(accepted.position.extra, true);
  assert.equal(accepted.position.turn, 1);
  assert.equal((await post(command(accepted, 'move', 2), 409)).error, 'invalid_move');
  const next = await post(move(host, accepted, 0));
  assert.equal(next.position.turn, 2);
  assert.deepEqual((await sync(2)).position, next.position);
  assert.equal((await post(move(guest, next, 5), 409)).error, 'invalid_move');
});

test('Mancala awards wins and draws once, sweeps the last stones and alternates starters', async t => {
  const { post, host, guest, sync, race } = await game(t, 'mancala');
  const players = [host, guest];
  const line = [0, 11, 3, 12, 5, 8, 0, 9, 3, 11, 10, 0, 11, 3, 12];
  const drawLine = [4, 9, 11, 5, 12, 4, 8, 0, 11, 1, 7, 5, 10, 3, 9, 12, 0, 10, 1, 11, 5, 4, 7, 5, 1, 9, 3, 12];
  let current = await sync(1);
  for (const [pits, stores, scores] of [
    [line, [41, 7], [1, 0, 0]],
    [line.map(pit => (pit + 7) % 14), [7, 41], [1, 1, 0]],
    [drawLine, [24, 24], [1, 1, 1]],
  ]) {
    let expected = createMancala(current.position.starter);
    let captures = 0;
    for (const [index, pit] of pits.entries()) {
      const before = current.version;
      const request = move(players[expected.turn - 1], current, pit);
      if (index < pits.length - 1) current = await post(request);
      else {
        race();
        const outcomes = await Promise.all([post(request, null), post(request, null)]);
        current = outcomes.find(result => !result.error);
        assert.deepEqual(outcomes.find(result => result.error === 'stale').room, current);
      }
      expected = stepMancala(expected, pit);
      assert.deepEqual(current.position, expected);
      assert.equal(current.version, before + 1);
      assert.equal(current.position.board.reduce((sum, stones) => sum + stones), 48);
      captures += current.position.captured;
    }
    assert.ok(captures > 0 && expected.swept > 0);
    assert.equal(current.status, 'ended');
    assert.equal(current.position.draw, stores[0] === stores[1]);
    assert.deepEqual([expected.board[6], expected.board[13]], stores);
    assert.deepEqual(current.scores, scores);
    assert.deepEqual((await sync(2)).position, expected);
    assert.equal((await post(move(host, current, 0), 409)).error, 'ended');
    const votes = players.map(actor => vote(actor, current));
    race();
    await Promise.all(votes.map(request => post(request)));
    const next = await sync(1);
    assert.equal(next.round, current.round + 1);
    assert.deepEqual(next.scores, scores);
    assert.deepEqual(next.position, createMancala(3 - expected.starter));
    assert.deepEqual(await post(votes[0]), next);
    current = next;
  }
});
