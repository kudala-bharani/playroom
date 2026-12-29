import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { handleRoomRequest } from '../lib/rooms.js';

const migrations = new URL('../db/', import.meta.url);
const schema = readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()
  .map(name => readFileSync(new URL(name, migrations), 'utf8')).join('\n');
const publicKeys = [
  'code', 'token', 'seat', 'game', 'position', 'status', 'round', 'scores', 'rematch',
  'left', 'online', 'version', 'expiresAt', 'count', 'bots', 'botSeats', 'joined', 'occupied',
].sort();

function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  sql.exec(schema);
  t.after(() => sql.close());

  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  // An optional fixed invite exercises collisions without changing seat credentials.
  let die = 1;
  let codeByte;
  const random = crypto.getRandomValues.bind(crypto);
  t.mock.method(crypto, 'getRandomValues', bytes => {
    if (bytes.length === 1) return bytes.fill(die - 1);
    if (bytes.length === 6 && codeByte !== undefined) return bytes.fill(codeByte);
    return random(bytes);
  });

  // Force competing requests to read precisely the same row before writing.
  let afterRead;
  function race(parties = 2) {
    const { promise, resolve } = Promise.withResolvers();
    afterRead = () => {
      if (--parties === 0) { afterRead = null; resolve(); }
      return promise;
    };
  }
  const db = {
    prepare(query) {
      const statement = sql.prepare(query);
      return {
        bind(...args) {
          return {
            async run() { return statement.run(...args); },
            async first() {
              const row = statement.get(...args);
              if (afterRead && query.startsWith('SELECT * FROM rooms WHERE code')) await afterRead();
              return row ?? null;
            },
          };
        },
      };
    },
  };

  async function post(message, expected = 200) {
    const response = await handleRoomRequest(new Request('https://playroom.test/api/rooms', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message),
    }), db);
    const data = await response.json();
    if (expected !== null) assert.equal(response.status, expected, data.message);
    const room = data.room ?? data;
    if (room.game === 'ludo') {
      assert.deepEqual(Object.keys(room).sort(), publicKeys);
      assert.doesNotMatch(JSON.stringify(data), /"(hash|seen|extraSeats|botAt|initialBots)":/);
      for (const key of ['scores', 'rematch', 'online', 'occupied']) assert.equal(room[key].length, room.count);
    }
    return data;
  }

  async function open(count, bots = 0, joined = count - bots) {
    const host = await post(create(count, bots));
    const players = [host];
    while (players.length < joined) players.push(await post(join(host)));
    return players;
  }
  return { sql, post, open, race, advance: ms => { now += ms; }, face: value => { die = value; },
    fixCode: byte => { codeByte = byte; } };
}

const create = (count, bots) => ({ action: 'create', game: 'ludo', count, bots, requestId: crypto.randomUUID() });
const join = ({ code }) => ({ action: 'join', code, requestId: crypto.randomUUID() });
const command = ({ code, token }, action = 'sync', { version, round } = {}) =>
  ({ action, code, token, version, round });

test('existing two-player rooms keep their original seat credentials and live board', async t => {
  const { sql, post } = fixture(t);
  const code = 'ABCDEF';
  const host = { code, token: 'a'.repeat(64) };
  const guest = { code, token: 'b'.repeat(64) };
  const digest = player => createHash('sha256').update(player.token).digest('hex');
  const match = {
    position: {
      game: 'tic', board: [0, 0, 0, 0, 1, 0, 0, 0, 0], starter: 1, turn: 2,
      winner: 0, draw: false, line: [], last: 4,
    },
    round: 3, scores: [1, 0, 1], rematch: [false, false], left: 0,
  };
  sql.prepare(`INSERT INTO rooms
    (code, host_hash, guest_hash, match_json, version, host_seen, guest_seen, expires)
    VALUES (?, ?, ?, ?, 21, ?, ?, ?)`).run(code, digest(host), digest(guest),
    JSON.stringify(match), Date.now(), Date.now(), Date.now() + 7_200_000);
  const restored = await post(command(guest));
  assert.equal(restored.seat, 2);
  assert.deepEqual(restored.position, match.position);
  assert.equal((await post(join(host), 409)).message, 'This room already has two players.');
  assert.equal((await post(command(guest, 'roll', restored), 409)).error, 'invalid_move');
  const result = await post({ ...command(guest, 'move', restored), move: 8 });
  assert.equal(result.version, 22);
  assert.deepEqual(result.scores, match.scores);
  assert.deepEqual((await post(command(host))).position.board, [0, 0, 0, 0, 1, 0, 0, 0, 2]);
});

test('validates Ludo size and reserves at least two human seats', async t => {
  const { post, sql } = fixture(t);
  for (const [count, bots] of [[1, 0], [5, 1], ['3', 0], [3.5, 1], [2, 1], [3, 2], [4, 3],
    [4, -1], [4, 0.5], [4, '1'], [4, null], [4, undefined]]) {
    assert.equal((await post(create(count, bots), 400)).error, 'invalid_request');
  }
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM rooms').get().n, 0);
  const message = create(4, 1);
  const host = await post(message);
  assert.deepEqual(await post(message), host);
  assert.equal((await post({ ...message, bots: 0 }, 400)).error, 'invalid_request');
  assert.equal((await post({ ...message, count: 3 }, 400)).error, 'invalid_request');
  assert.equal(host.status, 'waiting');
  assert.deepEqual(host.occupied, [true, false, false, true]);
  assert.deepEqual(host.online, host.occupied);
  for (const action of ['roll', 'move', 'rematch']) {
    assert.equal((await post(command(host, action, host), 409)).error, 'waiting');
  }
  assert.equal((await post(command(host, 'fill', host), 409)).error, 'invalid_fill');
});

test('all 2–4 player configurations start exactly when the last human joins', async t => {
  const { post, open } = fixture(t);
  for (const count of [2, 3, 4]) {
    for (let bots = 0; bots <= count - 2; bots++) {
      const players = await open(count, bots);
      const current = players.at(-1);
      for (const [i, player] of players.entries()) {
        assert.equal(player.joined, i + 1);
        assert.equal(player.seat, i + 1);
        assert.equal(player.bots, bots);
        assert.equal(player.version, i + 1);
        assert.equal(player.status, player === current ? 'playing' : 'waiting');
        assert.equal((await post(command(player))).seat, i + 1);
      }
      assert.deepEqual(current.occupied, Array(count).fill(true));
      assert.deepEqual(current.online, current.occupied);
      assert.deepEqual(current.rematch, Array(count).fill(false));
      assert.deepEqual(current.scores, Array(count).fill(0));
      assert.equal(current.position.turn, 1);
      assert.equal(current.position.count, count);
      const full = await post(join(current), 409);
      assert.equal(full.error, 'full');
      assert.equal(full.room, undefined);
    }
  }
});

test('racing guests fill distinct seats and recover the same private seat on retry', async t => {
  const { post, open, race, sql } = fixture(t);
  const [host] = await open(4, 0, 1);
  const requests = Array.from({ length: 4 }, () => join(host));
  race(4);
  const results = await Promise.all(requests.map(request => post(request, null)));
  assert.equal(results.filter(result => result.error === 'full').length, 1);
  assert.deepEqual(results.filter(r => r.seat).map(r => r.seat).sort(), [2, 3, 4]);
  const view = await post(command(host));
  assert.equal(view.version, 4);
  const serialized = JSON.stringify(view);
  const row = sql.prepare('SELECT * FROM rooms WHERE code = ?').get(host.code);
  for (const hash of [row.host_hash, row.guest_hash, ...JSON.parse(row.match_json).extraSeats.map(s => s.hash)]) {
    assert.ok(hash && !serialized.includes(hash));
  }
  for (const [index, result] of results.entries()) {
    if (!result.seat) continue;
    const restored = await post(requests[index]);
    assert.equal(restored.token, result.token);
    assert.equal(restored.seat, result.seat);
    assert.equal(restored.version, 4);
    assert.ok(!serialized.includes(restored.token));
    assert.ok(!JSON.stringify(row).includes(restored.token));
  }
});

test('lobby departures release only the departing seat, and fill never renumbers a player', async t => {
  const { post, race } = fixture(t);
  const message = create(4, 0);
  const host = await post(message);
  const second = await post(join(host));
  const thirdRequest = join(host);
  race();
  const [third, duplicate] = await Promise.all([post(thirdRequest), post(thirdRequest)]);
  assert.deepEqual(third, duplicate);
  assert.equal((await post(command(third, 'fill', third), 409)).error, 'invalid_fill');

  const gap = await post(command(second, 'leave'));
  assert.equal(gap.status, 'waiting');
  assert.equal(gap.joined, 2);
  assert.deepEqual(gap.occupied, [true, false, true, false]);
  assert.equal((await post(command(second), 403)).error, 'unauthorized');
  assert.equal((await post(command(third))).seat, 3);
  assert.deepEqual(gap.botSeats, []);

  const replacement = await post(join(host));
  assert.equal(replacement.seat, 2);
  assert.notEqual(replacement.token, second.token);
  const open = await post(command(third, 'leave'));
  assert.equal((await post(command(third), 403)).error, 'unauthorized');
  assert.deepEqual(open.occupied, [true, true, false, false]);
  assert.equal((await post(command(host, 'fill', replacement), 409)).error, 'stale');
  const filled = await post(command(host, 'fill', open));
  assert.equal(filled.status, 'playing');
  assert.equal(filled.joined, 2);
  assert.equal(filled.bots, 2);
  assert.deepEqual(filled.online, [true, true, true, true]);
  assert.deepEqual(await post(message), filled);
  assert.equal((await post(join(host), 409)).error, 'full');
  assert.equal((await post(command(replacement))).seat, 2);
});

test('filling non-adjacent open seats keeps the remaining colors and accepts only human votes', async t => {
  const { open, post, advance, sql } = fixture(t);
  const [host, guest, third] = await open(4, 0, 3);
  const gap = await post(command(guest, 'leave'));
  const filled = await post(command(host, 'fill', gap));
  assert.deepEqual(filled.botSeats, [2, 4]);
  assert.deepEqual(filled.online, [true, true, true, true]);
  assert.deepEqual(filled.occupied, [true, true, true, true]);
  assert.equal(filled.status, 'playing');
  assert.equal((await post(join(host), 409)).error, 'full');
  assert.equal((await post(command(guest), 403)).error, 'unauthorized');
  assert.equal((await post(command(third))).seat, 3);
  const first = await post(command(host, 'roll', filled));
  assert.equal(first.position.turn, 2);
  advance(760);
  const second = await post(command(third));
  assert.equal(second.position.turn, 3);
  const played = await post(command(third, 'roll', second));
  assert.equal(played.position.turn, 4);
  advance(760);
  assert.equal((await post(command(host))).position.turn, 1);
  const match = JSON.parse(sql.prepare('SELECT match_json FROM rooms').get().match_json);
  match.position.pawns[0] = [56,56,56,55];
  sql.prepare('UPDATE rooms SET match_json = ?').run(JSON.stringify(match));
  const win = await post(command(host, 'roll', await post(command(host))));
  assert.equal(win.status, 'ended');
  const vote = await post(command(third, 'rematch', win));
  assert.equal(vote.round, 1);
  assert.deepEqual(vote.rematch, [false,false,true,false]);
  const next = await post(command(host, 'rematch', win));
  assert.equal(next.round, 2);
  assert.equal(next.position.turn, 2);
  advance(760);
  assert.equal((await post(command(third))).position.turn, 3);
});

test('fill and an arriving human compete atomically for the same seat', async t => {
  const { open, post, race } = fixture(t);
  const [host, guest] = await open(4, 1, 2);
  race();
  const [fill, arrival] = await Promise.all([
    post(command(host, 'fill', guest), null), post(join(host), null),
  ]);
  const final = await post(command(host));
  assert.equal(final.version, 3);
  assert.equal(final.status, 'playing');
  if (fill.error) {
    assert.equal(fill.error, 'stale');
    assert.equal(arrival.seat, 3);
    assert.equal(final.bots, 1);
  } else {
    assert.equal(arrival.error, 'full');
    assert.equal(final.bots, 2);
  }
});

test('rolls and pawn moves validate the actor, phase, version and legal pawn on the server', async t => {
  const { open, post, face, race } = fixture(t);
  const [host, second, third] = await open(3);
  const [stranger] = await open(2);
  for (const action of ['move', 'roll', 'fill', 'sync', 'rematch', 'leave']) {
    const rejected = await post({ ...command(stranger, action, third), code: host.code }, 403);
    assert.equal(rejected.error, 'unauthorized');
    assert.equal(rejected.room, undefined);
  }
  assert.equal((await post(command(second, 'roll', third), 409)).error, 'not_your_turn');
  assert.equal((await post({ ...command(host, 'move', third), move: 0 }, 409)).error, 'invalid_move');

  face(6);
  const attempt = { ...command(host, 'roll', third), die: 1, seat: 2, scores: [9, 9, 9], position: { winner: 2 } };
  race();
  const results = await Promise.all([post(attempt, null), post(attempt, null)]);
  const first = results.find(result => result.position);
  assert.deepEqual(results.find(result => result.error === 'stale').room, first);
  assert.equal(first.position.rolls, 1);
  assert.equal(first.position.last.die, 6);
  assert.deepEqual(first.position.pawns[0], [0, -1, -1, -1]);
  assert.deepEqual(first.scores, [0, 0, 0]);

  const pending = await post(command(host, 'roll', first));
  assert.equal(pending.position.die, 6);
  assert.equal((await post(command(host, 'roll', pending), 409)).error, 'invalid_move');
  for (const move of [undefined, null, '1', true, -1, 2.5, 4]) {
    assert.equal((await post({ ...command(host, 'move', pending), move }, 409)).error, 'invalid_move');
  }
  race();
  const contested = await Promise.all([0, 1].map(move => post({ ...command(host, 'move', pending), move }, null)));
  assert.equal(contested.filter(result => result.error === 'stale').length, 1);
  const resolved = await post(command(host));
  assert.equal(resolved.position.die, 0);
  assert.equal(resolved.version, pending.version + 1);
  const passed = await post(command(host, 'roll', resolved));
  assert.equal(passed.position.turn, 2);
  assert.equal(passed.position.last.reason, 'triple');
  assert.deepEqual((await post(command(third))).position, passed.position);
});

test('bot polls wait for the display delay and commit only one complete roll under contention', async t => {
  const { post, open, advance, race, face } = fixture(t);
  const [host, guest] = await open(4, 2);
  const one = await post(command(host, 'roll', guest));
  const two = await post(command(guest, 'roll', one));
  assert.equal(two.position.turn, 3);
  face(6);
  for (let step = 1; step <= 3; step++) {
    advance(749);
    const before = await post(command(host));
    assert.equal(before.position.rolls, 1 + step);
    advance(1);
    assert.equal((await post(command(host, 'roll', before), 409)).error, 'not_your_turn');
    race();
    const [a, b] = await Promise.all([post(command(host)), post(command(guest))]);
    assert.equal(a.version, before.version + 1);
    assert.equal(a.version, b.version);
    assert.deepEqual(a.position, b.position);
    assert.equal(a.position.rolls, step + 2);
    assert.equal(a.position.die, 0);
    assert.equal(a.position.turn, step < 3 ? 3 : 4);
    assert.equal(a.position.last.reason, step < 3 ? 'move' : 'triple');
  }
  face(1);
  advance(20_000);
  const last = await post(command(guest));
  assert.equal(last.position.rolls, 6);
  assert.equal(last.position.turn, 1);
  assert.equal((await post(command(host))).version, last.version);
});

test('all four heartbeats survive concurrent updates, retain seats and expire after inactivity', async t => {
  const { post, open, advance, race } = fixture(t);
  const players = await open(4);
  advance(31_000);
  const waiting = await post(command(players[0]));
  assert.deepEqual(waiting.online, [true, false, false, false]);
  assert.deepEqual(waiting.occupied, [true, true, true, true]);
  assert.equal(waiting.version, 4);
  race(4);
  await Promise.all(players.map((player, i) => post(command(player, i ? 'sync' : 'roll', waiting))));
  const active = await post(command(players[3]));
  assert.deepEqual(active.online, [true, true, true, true]);
  assert.equal(active.version, 5);
  advance(2 * 60 * 60 * 1000);
  assert.equal((await post(command(players[2]), 404)).error, 'not_found');
});

test('host departure closes a lobby and any human leaving during play closes the game', async t => {
  const { open, post, advance } = fixture(t);
  const [host, guest] = await open(4, 0, 2);
  await post(command(host, 'leave'));
  assert.equal((await post(command(guest))).status, 'closed');
  assert.equal((await post(join(host), 409)).error, 'closed');
  const [one, two, three] = await open(4, 1);
  let board = three;
  for (const actor of [one, two, three]) board = await post(command(actor, 'roll', board));
  assert.equal(board.position.turn, 4);
  await post(command(three, 'leave'));
  advance(1000);
  const view = await post(command(one));
  assert.equal(view.status, 'closed');
  assert.equal(view.left, 3);
  assert.equal(view.online[2], false);
  assert.deepEqual(view.position, board.position);
});

// Finish a whole match through real requests. Only the designated winner
// rolls a six to leave the yard. Every other seat rolls one and passes.
async function finish(f, players, current, winner) {
  for (let i = 0; i < 250; i++) {
    const { turn, pawns } = current.position;
    const steps = pawns[turn - 1].find(step => step >= 0 && step < 56);
    f.face(turn !== winner ? 1 : steps === undefined ? 6 : Math.min(5, 56 - steps));
    const actor = players[turn - 1];
    if (!actor) f.advance(750);
    const request = actor ? command(actor, 'roll', current) : command(players[0]);
    if (turn === winner && steps === 55 && pawns[turn - 1].filter(step => step === 56).length === 3) {
      f.race();
      const results = await Promise.all([f.post(request, null), f.post(request, null)]);
      const won = results.find(result => result.status === 'ended');
      assert.equal(won.position.winner, winner);
      assert.equal(won.version, current.version + 1);
      assert.equal(results.filter(result => result.error === 'stale').length, actor ? 1 : 0);
      return won;
    }
    current = await f.post(request);
  }
  assert.fail('Ludo failed to finish');
}

for (const [count, bots] of [[2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [4, 2]]) {
  test(`${count} seats with ${bots} ${bots === 1 ? 'bot' : 'bots'} score once and rotate after every human votes`, async t => {
    const f = fixture(t);
    const players = await f.open(count, bots);
    let room = players.at(-1);
    const scores = Array(count).fill(0);
    for (let winner = count; winner > 0; winner--) {
      room = await finish(f, players, room, winner);
      scores[winner - 1]++;
      assert.deepEqual(room.scores, scores);
      assert.equal((await f.post(command(players[0], 'roll', room), 409)).error, 'ended');
      const votes = players.map(player => command(player, 'rematch', room));
      const first = await f.post(votes[0]);
      assert.equal(first.status, 'ended');
      assert.deepEqual(first.rematch, [true, ...Array(count - 1).fill(false)]);
      assert.deepEqual(await f.post(votes[0]), first);
      if (players.length > 2) f.race(players.length - 1);
      await Promise.all(votes.slice(1).map(vote => f.post(vote)));
      const next = await f.post(command(players[0]));
      assert.equal(next.round, room.round + 1);
      assert.equal(next.version, room.version + players.length);
      assert.equal(next.position.turn, room.position.starter % count + 1);
      assert.equal(next.position.rolls, 0);
      assert.deepEqual(next.rematch, Array(count).fill(false));
      assert.deepEqual(next.scores, scores);
      assert.deepEqual(await f.post(votes[0]), next);
      room = next;
    }
  });
}

test('an invite collision never grants an existing seat or overwrites its board', async t => {
  const { post, fixCode } = fixture(t);
  fixCode(0);
  const host = await post(create(4, 2));
  const guest = await post(join(host));
  const played = await post(command(host, 'roll', guest));
  const request = create(2, 0);
  const busy = await post(request, 503);
  assert.equal(busy.error, 'unavailable');
  assert.equal(busy.token, undefined);
  assert.deepEqual((await post(command(guest))).position, played.position);
  fixCode(1);
  const fresh = await post(request);
  assert.notEqual(fresh.code, host.code);
  assert.equal(fresh.position.rolls, 0);
});

test('an expired request creates a fresh lobby even when many older rooms need cleanup', async t => {
  const { post, advance, sql } = fixture(t);
  for (let i = 0; i < 64; i++) await post(create(2,0));
  advance(1000);
  const request = create(3,1);
  const host = await post(request);
  const guest = await post(join(host));
  await post(command(host, 'roll', guest));
  advance(7_200_001);
  const fresh = await post(request);
  assert.equal(fresh.status, 'waiting');
  assert.equal(fresh.position.rolls, 0);
  assert.equal(fresh.joined, 1);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM rooms').get().n, 1);
});
