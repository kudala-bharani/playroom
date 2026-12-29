import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { acceptsLive, advertiseLive, liveRooms } from '../server/live.js';
import { fixture } from './roomFixture.js';

class FakeSocket extends EventTarget {
  readyState = 1;
  sent = [];

  send(text) {
    this.sent.push(JSON.parse(text));
    this.dispatchEvent(new Event('sent'));
  }

  close(code) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.dispatchEvent(Object.assign(new Event('close'), { code }));
  }

  receive(message) {
    const data = typeof message === 'string' ? message : JSON.stringify(message);
    this.dispatchEvent(new MessageEvent('message', { data }));
  }

  async read(id, who, since) {
    this.receive({ id, ...sync(who, since) });
    const signal = AbortSignal.timeout(2000);
    while (!this.sent.some(packet => packet.id === id)) await once(this, 'sent', { signal });
    return this.sent.find(packet => packet.id === id);
  }

  async reject(message) {
    const closed = once(this, 'close', { signal: AbortSignal.timeout(2000) });
    this.receive(message);
    await closed;
  }
}

const sync = ({ code, token }, since) => ({ action:'sync', code, token, since });
const change = (who, board, action, extra = {}) => ({ ...sync(who), action,
  version:board.version, stage:board.night.stage, round:board.round, ...extra });

function setup(t) {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const f = fixture(t);
  const live = liveRooms(f.db);
  function connect(service = live) {
    const socket = new FakeSocket();
    service.accept(socket);
    t.after(() => socket.close());
    return socket;
  }
  return { ...f, connect, advance(ms) { now += ms; } };
}

test('only the approved site can upgrade the plain room endpoint', () => {
  const site = 'https://games.example';
  const request = (path = '/api/rooms', origin = site, method = 'GET', upgrade = 'WebSocket') =>
    new Request('https://rooms.example' + path, { method, headers:{ origin, upgrade } });
  assert.equal(acceptsLive(request(), site), true);
  assert.equal(acceptsLive(request(), undefined), false);
  for (const req of [request('/api/rooms?room=ABCDEF'), request('/api/rooms/ABCDEF'),
    request(undefined, 'null'), request(undefined, site + '.invalid'),
    request(undefined, site, 'POST'), request(undefined, site, 'GET', 'other')]) {
    assert.equal(acceptsLive(req, site), false);
  }
  const response = advertiseLive(Response.json({}));
  assert.equal(response.headers.get('Playroom-Updates'), 'websocket-v1');
  assert.equal(response.headers.get('Access-Control-Expose-Headers'), 'Playroom-Updates');
});

test('live sync preserves private views, tracks seat changes and sends only room-scoped version hints', async t => {
  const { post, join, connect } = setup(t);
  const host = await post({ action:'create', game:'lobby', night:true });
  const guest = await join(host.code);
  const watcher = await post({ action:'join', code:host.code, watch:true });
  const other = await post({ action:'create', game:'lobby', night:true });
  const player = connect(), observer = connect(), stranger = connect(), idle = connect();
  assert.equal((await player.read(1, host, watcher.version)).body.unchanged, true);
  await observer.read(1, watcher);
  await stranger.read(1, other);

  const board = await post(change(host, watcher, 'switch', { game:'signal', players:[1,2], bots:1 }));
  assert.deepEqual(player.sent.slice(1), [{ version:board.version }]);
  assert.deepEqual(observer.sent.slice(1), [{ version:board.version }]);
  assert.equal(stranger.sent.length, 1);
  assert.deepEqual(idle.sent, []);
  const own = await player.read(2, host, watcher.version);
  const watched = await observer.read(2, watcher);
  assert.deepEqual(own, { id:2, status:200, body:await post(sync(host)) });
  assert.deepEqual(watched, { id:2, status:200, body:await post(sync(watcher)) });
  assert.ok(own.body.position.word);
  assert.equal(watched.body.seat, 0);
  assert.equal(watched.body.position.word, '');
  assert.equal(watched.body.position.odd, 0);
  assert.ok(!JSON.stringify(watched).includes(guest.token));

  const ready = await post(change(watcher, board, 'role', { watch:false }));
  const next = await post(change(host, ready, 'switch', { game:'signal', players:[2,3], bots:1 }));
  const seated = await observer.read(3, watcher, board.version);
  const sittingOut = await player.read(3, host, board.version);
  assert.equal(seated.body.seat, 2);
  assert.ok(seated.body.position.word);
  assert.equal(sittingOut.body.seat, 0);
  assert.equal(sittingOut.body.position.word, '');
  assert.deepEqual(player.sent.slice(3, -1), [{ version:ready.version }, { version:next.version }]);
  const pulse = await player.read(4, host, next.version);
  assert.deepEqual(pulse, { id:4, status:200, body:await post(sync(host, next.version)) });
  assert.equal(pulse.body.unchanged, true);
  assert.equal(stranger.sent.length, 1);
  assert.deepEqual(idle.sent, []);
});

test('a failed move sends no hint and closing a socket leaves the seat usable over HTTP', async t => {
  const { post, join, race, connect } = setup(t);
  const host = await post({ action:'create', game:'tic', night:true });
  const guest = await join(host.code);
  const socket = connect();
  await socket.read(1, guest);
  const request = change(host, guest, 'move', { move:0 });
  race();
  const replies = await Promise.all([post(request, null), post(request, null)]);
  const played = replies.find(r => r.status === 'playing');
  assert.ok(replies.some(r => r.error === 'stale'));
  assert.deepEqual(socket.sent.slice(1), [{ version:played.version }]);
  socket.close(1000);
  const fallback = await post(sync(guest, guest.version));
  assert.equal(fallback.position.board[0], 1);
  const reply = await post(change(guest, fallback, 'move', { move:4 }));
  assert.equal(reply.position.board[4], 2);
  assert.equal(socket.sent.length, 2);
});

test('a live read and HTTP poll settling the same timeout record one result and one hint', async t => {
  const { post, join, race, connect, advance } = setup(t);
  const host = await post({ action:'create', game:'tic', night:true, clock:15 });
  const guest = await join(host.code);
  const socket = connect();
  await socket.read(1, host);
  advance(15001);
  race();
  const [result, poll] = await Promise.all([
    socket.read(2, host, guest.version), post(sync(guest, guest.version)),
  ]);
  assert.equal(result.body.version, guest.version + 1);
  assert.equal(result.body.night.completed, 1);
  assert.equal(result.body.timedOut, 1);
  assert.equal(result.body.position.winner, 2);
  assert.deepEqual(result.body.position, poll.position);
  assert.deepEqual(socket.sent.filter(m => !m.id), [{ version:poll.version }]);
});

test('a sync still reads changes made through a different server without a local hint', async t => {
  const { post, db, join, connect } = setup(t);
  // Both servers use the same store. Their in-memory listeners are separate.
  const socket = connect(liveRooms({ prepare:db.prepare }));
  const host = await post({ action:'create', game:'tic', night:true });
  await socket.read(1, host);
  const guest = await join(host.code);
  assert.equal(socket.sent.length, 1);
  const snapshot = await socket.read(2, host, host.version);
  assert.equal(snapshot.body.version, guest.version);
  assert.equal(snapshot.body.status, 'playing');
  assert.deepEqual(snapshot.body, await post(sync(host)));
});

test('overlapping polls retain the latest read and closed connections discard pending replies', async t => {
  const { post, join, connect } = setup(t);
  const host = await post({ action:'create', game:'tic', night:true });
  const socket = connect();
  const first = socket.read(1, host);
  socket.receive({ id:2, ...sync(host) });
  const last = socket.read(3, host, host.version);
  await Promise.all([first, last]);
  assert.deepEqual(socket.sent.map(m => m.id), [1, 3]);
  assert.equal(socket.sent[1].body.unchanged, true);
  socket.receive({ id:4, ...sync(host) });
  socket.close();
  await join(host.code);
  assert.equal(socket.sent.length, 2);
});

test('slow or broken sockets cannot interrupt a join or updates for other members', async t => {
  const { post, join, connect } = setup(t);
  const host = await post({ action:'create', game:'tic', night:true });
  const slow = connect(), broken = connect(), healthy = connect();
  for (const socket of [slow, broken, healthy]) await socket.read(1, host);
  slow.bufferedAmount = 1_000_000;
  broken.send = () => { throw new Error('socket unavailable'); };
  const guest = await join(host.code);
  assert.equal(guest.status, 'playing');
  assert.equal(slow.readyState, 3);
  assert.equal(broken.readyState, 3);
  assert.deepEqual(healthy.sent.slice(1), [{ version:guest.version }]);
});

test('unauthorized and departed members cannot read a room, even with its current version', async t => {
  const { post, join, connect } = setup(t);
  const host = await post({ action:'create', game:'lobby', night:true });
  const guest = await join(host.code);
  const other = await post({ action:'create', game:'lobby', night:true });
  const denied = connect(), departed = connect();
  const bad = sync({ ...host, token:other.token }, guest.version);
  await denied.reject({ id:1, ...bad });
  assert.deepEqual(denied.sent, [{ id:1, status:403, body:await post(bad, 403) }]);
  await departed.read(1, guest);
  const left = await post(change(guest, guest, 'leave'));
  const prior = sync(guest, left.version);
  await departed.reject({ id:2, ...prior });
  assert.deepEqual(departed.sent.at(-1), { id:2, status:403, body:await post(prior, 403) });
  assert.equal(denied.sent.length, 1);
});

test('a socket cannot change identity or room, submit moves, or accept malformed frames', async t => {
  const { post, join, connect } = setup(t);
  const host = await post({ action:'create', game:'tic', night:true });
  const guest = await join(host.code);
  const other = await post({ action:'create', game:'tic', night:true });
  for (const who of [guest, other, { ...host, code:other.code }]) {
    const socket = connect();
    await socket.read(1, host);
    await socket.reject({ id:2, ...sync(who) });
    assert.equal(socket.sent.length, 1);
  }
  const valid = { id:1, ...sync(host) };
  for (const input of ['{', 'null', '[]', JSON.stringify(valid).padEnd(8192), sync(host),
    ...[0, -1, 1.5, '1'].map(id => ({ ...valid, id })),
    ...[-1, 1.5, '1'].map(since => ({ ...valid, since })),
    { ...valid, code:'******' }, { ...valid, token:'' },
    { id:1, ...change(host, guest, 'move', { move:0 }) }, { ...valid, action:'leave' }]) {
    const socket = connect();
    await socket.reject(input);
    assert.deepEqual(socket.sent, []);
  }
  assert.equal((await post(sync(host))).version, guest.version);
});
