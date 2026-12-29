import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRoomRequest } from '../lib/rooms.js';
import { command, fixture, game, url } from './roomFixture.js';

test('private code joins, seat recovery, lost-response retries and full rooms', async t => {
  const { post, sqlite } = fixture(t);
  const create = { action: 'create', game: 'four', requestId: crypto.randomUUID() };
  const [host, retry] = await Promise.all([post(create), post(create)]);
  assert.deepEqual(host, retry);
  assert.match(host.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(host.seat, 1);
  assert.equal(host.status, 'waiting');
  assert.deepEqual(host.online, [true, false]);
  assert.equal(host.position.board.length, 42);
  assert.equal((await post(command(host, 'move', 2), 409)).error, 'waiting');

  const code = ' ' + host.code.slice(0, 3).toLowerCase() + '-' + host.code.slice(3) + ' ';
  const join = { action: 'join', code, requestId: crypto.randomUUID() };
  const guest = await post(join);
  assert.equal(guest.seat, 2);
  assert.equal(guest.code, host.code);
  assert.equal(guest.status, 'playing');
  assert.deepEqual(guest.online, [true, true]);
  assert.deepEqual(await post(join), guest);
  assert.notEqual(host.token, guest.token);
  assert.ok(!JSON.stringify(guest).includes(host.token));
  assert.equal((await post(create)).version, guest.version);
  assert.equal((await post(command(host))).status, 'playing');
  assert.deepEqual(await post(command(guest)), guest);

  const full = await post({ action: 'join', code }, 409);
  assert.equal(full.error, 'full');
  assert.equal(full.room, undefined);
  const rows = sqlite.prepare('SELECT * FROM rooms').all();
  assert.equal(rows.length, 1);
  for (const secret of [host.token, guest.token, create.requestId, join.requestId]) {
    assert.ok(!JSON.stringify(rows).includes(secret));
  }
  assert.equal((await post({ ...create, game: 'tic' }, 400)).error, 'invalid_request');
});

test('simultaneous joiners cannot both claim the second seat', async t => {
  const { post, create, race } = fixture(t);
  const host = await create();
  const requests = [crypto.randomUUID(), crypto.randomUUID()]
    .map(requestId => ({ action: 'join', requestId, code: host.code }));
  race();
  const results = await Promise.all(requests.map(request => post(request, null)));
  assert.deepEqual(results.map(result => result.error || 'joined').sort(), ['full', 'joined']);
  const index = results.findIndex(result => result.seat === 2);
  assert.deepEqual(await post(requests[index]), results[index]);
  assert.equal((await post(command(host))).version, 2);
});

test('a duplicate join retry during the first join returns the same seat', async t => {
  const { post, create, race } = fixture(t);
  const host = await create();
  const join = { action: 'join', requestId: crypto.randomUUID(), code: host.code };
  race();
  const [a, b] = await Promise.all([post(join), post(join)]);
  assert.deepEqual(a, b);
  assert.equal(a.version, 2);
});

test('seat tokens are scoped to a room and client-supplied state is ignored', async t => {
  const { post, host, guest, create, sync } = await game(t);
  const otherRoom = await create();
  for (const token of [undefined, 1, '', '0'.repeat(64), otherRoom.token]) {
    for (const action of ['sync', 'move', 'rematch', 'leave']) {
      const denied = await post({ action, code: host.code, token }, 403);
      assert.equal(denied.error, 'unauthorized');
      assert.equal(denied.room, undefined);
    }
  }
  assert.equal((await post(command(guest, 'move', 0), 409)).error, 'not_your_turn');
  assert.equal((await post(command(guest, 'rematch'), 409)).error, 'not_ended');
  const first = await sync(1);
  const result = await post({
    ...command(first, 'move', 0), seat: 2, position: { winner: 2 },
    scores: [0, 99, 0], game: 'four', left: 2, online: [false, false],
  });
  assert.equal(result.position.board[0], 1);
  assert.equal(result.position.winner, 0);
  assert.equal(result.position.turn, 2);
  assert.equal(result.left, 0);
  assert.deepEqual(result.scores, [0, 0, 0]);
  assert.deepEqual((await sync(2)).position, result.position);
});

test('invalid or duplicate moves never advance the board', async t => {
  const { post, sync } = await game(t);
  const first = await sync(1);
  for (const move of [-1, 9, 1.5, '1', null, true, [], undefined]) {
    const error = await post(command(first, 'move', move), 409);
    assert.equal(error.error, 'invalid_move');
    assert.deepEqual(error.room, first);
  }
  const accepted = await post(command(first, 'move', 1));
  const repeated = await post(command(first, 'move', 1), 409);
  assert.equal(repeated.error, 'stale');
  assert.deepEqual(repeated.room, accepted);
  const second = await sync(2);
  const occupied = await post(command(second, 'move', 1), 409);
  assert.equal(occupied.error, 'invalid_move');
  assert.equal((await sync(2)).version, accepted.version);
  await post(command(second, 'move', 2));
  // The original request cannot be replayed once the turn comes back around.
  assert.equal((await post(command(first, 'move', 3), 409)).error, 'stale');
  assert.deepEqual((await sync(1)).position.board, [0, 1, 2, 0, 0, 0, 0, 0, 0]);
});

test('competing winning moves score once even with both requests in flight', async t => {
  const { post, sync, play, race } = await game(t);
  await play([0, 1, 3, 2, 4, 5]);
  const first = await sync(1);
  race();
  const results = await Promise.all([6, 8].map(move => post(command(first, 'move', move), null)));
  const won = results.find(result => result.status === 'ended');
  const refused = results.find(result => result.error === 'stale');
  assert.deepEqual(refused.room, won);
  assert.equal(won.position.winner, 1);
  assert.equal(won.position.board.filter(Boolean).length, 7);
  assert.deepEqual(won.scores, [1, 0, 0]);
  assert.equal((await post(command(won, 'move', 7), 409)).error, 'ended');
  assert.deepEqual((await sync(2)).scores, won.scores);
});

test('draws, idempotent votes, simultaneous rematches and alternating starters', async t => {
  const { post, play, sync, race } = await game(t);
  const drawn = await play([0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(drawn.status, 'ended');
  assert.equal(drawn.position.draw, true);
  assert.deepEqual(drawn.scores, [0, 0, 1]);
  const votes = (await Promise.all([sync(1), sync(2)])).map(room => command(room, 'rematch'));
  const awaiting = await post(votes[0]);
  assert.deepEqual(awaiting.rematch, [true, false]);
  assert.deepEqual(await post(votes[0]), awaiting);
  const round2 = await post(votes[1]);
  assert.equal(round2.round, 2);
  assert.equal(round2.position.turn, 2);
  assert.equal(round2.position.starter, 2);
  assert.deepEqual(round2.rematch, [false, false]);
  assert.deepEqual(await post(votes[1]), round2);
  const won = await play([2, 3, 4, 0, 6]);
  assert.equal(won.position.winner, 2);
  assert.deepEqual(won.scores, [0, 1, 1]);
  assert.deepEqual((await post(votes[0])).rematch, [false, false]);

  const nextVotes = votes.map(vote => ({ ...vote, round: 2 }));
  race();
  await Promise.all(nextVotes.map(vote => post(vote)));
  const next = await sync(2);
  assert.equal(next.round, 3);
  assert.equal(next.position.turn, 1);
  assert.deepEqual(next.scores, [0, 1, 1]);
  assert.deepEqual(next.position.board, Array(9).fill(0));
  assert.equal((await post(votes[1], 409)).error, 'stale');
});

test('Four in a Row checks gravity, rejects full columns, and scores a win', async t => {
  const { post, play, sync } = await game(t, 'four');
  const full = await play([0, 0, 0, 0, 0, 0]);
  assert.deepEqual(full.position.board.filter((_, i) => i % 7 === 0), [2, 1, 2, 1, 2, 1]);
  const first = await sync(1);
  for (const move of [0, 7, 8, -1, '3']) {
    assert.equal((await post(command(first, 'move', move), 409)).error, 'invalid_move');
  }
  const won = await play([1, 6, 2, 5, 3]);
  assert.equal(won.position.winner, 1);
  assert.deepEqual(won.position.line, [35, 36, 37, 38]);
  assert.deepEqual(won.scores, [1, 0, 0]);
  assert.deepEqual((await sync(2)).position, won.position);
});

test('concurrent polling refreshes each seat just once while preserving concurrent moves', async t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { sqlite, post, sync, race } = await game(t);
  const writes = () => sqlite.prepare('SELECT total_changes() AS count').get().count;
  const initialWrites = writes();
  now += 31_000;
  race();
  const [first, second] = await Promise.all([sync(1), sync(1)]);
  assert.equal(writes(), initialWrites + 1);
  assert.deepEqual(first, second);
  assert.deepEqual(first.online, [true, false]);
  race();
  const [moved] = await Promise.all([post(command(first, 'move', 5)), sync(2)]);
  const view = await sync(2);
  assert.deepEqual(view.online, [true, true]);
  assert.deepEqual(view.position, moved.position);
  assert.equal(view.version, first.version + 1);
});

test('retrying a lost create or join restores both players without taking new seats', async t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { post } = fixture(t);
  const create = { action: 'create', game: 'tic', requestId: crypto.randomUUID() };
  const host = await post(create);
  const join = { action: 'join', code: host.code, requestId: crypto.randomUUID() };
  const guest = await post(join);
  now += 31_000;
  const reconnected = await post(create);
  assert.equal(reconnected.token, host.token);
  assert.equal(reconnected.version, guest.version);
  assert.deepEqual(reconnected.online, [true, false]);
  const restored = await post(join);
  assert.equal(restored.token, guest.token);
  assert.deepEqual(restored.online, [true, true]);
});

test('presence throttles writes, restores a disconnected player and enforces expiry', async t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { sqlite, post, sync, play, host, guest, create } = await game(t);
  const writes = () => sqlite.prepare('SELECT total_changes() AS count').get().count;
  const initialWrites = writes();
  for (let i = 1; i <= 8; i++) {
    now += 1_200;
    await sync(1);
    await sync(2);
  }
  assert.equal(writes(), initialWrites);
  now += 1000;
  const active = await sync(1);
  assert.equal(writes(), initialWrites + 1);
  assert.equal(active.version, guest.version);
  now += 21_000;
  const away = await sync(1);
  assert.deepEqual(away.online, [true, false]);
  const restored = await sync(2);
  assert.deepEqual(restored.online, [true, true]);
  assert.deepEqual((await sync(1)).online, [true, true]);
  assert.equal(restored.version, guest.version);
  const played = await play([2, 0]);
  now = played.expiresAt - 1;
  const keptAlive = await sync(1);
  assert.ok(keptAlive.expiresAt > played.expiresAt);
  assert.deepEqual(keptAlive.position, played.position);
  now = keptAlive.expiresAt;
  assert.equal((await post(command(host), 404)).error, 'not_found');
  assert.equal((await post({ action: 'join', code: host.code }, 404)).error, 'not_found');
  await create();
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM rooms').get().count, 1);
});

test('leaving closes a waiting or active room, preserving the other player’s final view', async t => {
  const { post, host, guest, sync, create, play } = await game(t);
  const waiting = await create();
  const closed = await post(command(waiting, 'leave'));
  assert.equal(closed.status, 'closed');
  assert.equal((await post({ action: 'join', code: waiting.code }, 409)).error, 'closed');
  const last = await play([4, 5]);
  const left = await post(command(guest, 'leave'));
  assert.equal(left.left, 2);
  assert.deepEqual(left.online, [true, false]);
  assert.equal(left.status, 'closed');
  const view = await sync(1);
  assert.equal(view.left, 2);
  assert.deepEqual(view.position, last.position);
  assert.deepEqual(await post(command(host, 'leave')), view);
  assert.equal((await post(command(view, 'move', 8), 409)).error, 'closed');
});

test('malformed, oversized and cross-site requests fail without exposing the database', async t => {
  const { db, post } = fixture(t);
  for (const message of [null, [], {}, { action: 'patch' }, { action: 'create', game: 'other' },
    { action: 'create', game: 'tic', requestId: 'short' }]) {
    assert.equal((await post(message, 400)).error, 'invalid_request');
  }
  for (const code of [null, "1' OR 1", 'ABCDEFG', '000000', '123', {}]) {
    assert.equal((await post({ action: 'join', code }, 400)).error, 'invalid_code');
  }
  const request = (body, headers = {}) => new Request(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body,
  });
  const valid = JSON.stringify({ action: 'create', game: 'tic' });
  for (const invalid of [
    request('{'), request(' '.repeat(1024) + valid), request(valid, { 'Content-Length': '2048' }),
    request(valid, { 'Content-Type': 'text/plain' }), request(valid, { 'Sec-Fetch-Site': 'cross-site' }),
  ]) assert.equal((await handleRoomRequest(invalid, db)).status, 400);
  assert.equal((await handleRoomRequest(new Request(url), db)).status, 405);
  assert.equal((await handleRoomRequest(request(valid), undefined)).status, 503);
  const broken = { prepare() { throw new Error('sensitive data'); } };
  const failure = await handleRoomRequest(request(valid), broken);
  assert.equal(failure.status, 503);
  assert.doesNotMatch(await failure.text(), /sensitive data/);
});
