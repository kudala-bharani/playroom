import assert from 'node:assert/strict';
import test from 'node:test';
import { command, fixture } from './roomFixture.js';

const create = (game, size) => ({ action: 'create', requestId: crypto.randomUUID(), game, size });
const join = ({ code }) => ({ action: 'join', code, requestId: crypto.randomUUID() });
const move = (player, room, value) => ({ ...command(room, 'move', value), token: player.token });
const roomFields = [
  'code', 'token', 'seat', 'game', 'status', 'position', 'round', 'scores',
  'rematch', 'left', 'online', 'version', 'expiresAt',
].sort();

function wordRooms(t) {
  const f = fixture(t);
  const read = f.sqlite.prepare('SELECT version, match_json FROM rooms WHERE code = ?');
  const stored = ({ code }) => JSON.parse(read.get(code).match_json).position;

  // Check every reply, including conflict responses and room recovery, against
  // the private SQLite state rather than relying on the game's own view helper.
  async function post(request, status = 200) {
    const data = await f.post(request, status);
    assert.doesNotMatch(JSON.stringify(data), /"(routes|match_json|host_hash|guest_hash)":/);
    if (data.error) {
      assert.deepEqual(Object.keys(data).sort(), data.room ? ['error', 'message', 'room'] : ['error', 'message']);
      if (!data.room) return data;
    }
    const room = data.room ?? data;
    assert.deepEqual(Object.keys(room).sort(), roomFields);
    if (request.token) assert.equal(room.token, request.token);
    const view = room.position;
    assert.equal(view.game, room.game);
    assert.equal(view.solo, false);
    if (view.game === 'vault') {
      if (!view.winner && !view.draw) assert.equal(view.answer, '');
      if (view.moves.length < 3) assert.equal(view.clue, '');
    }
    const row = read.get(room.code);
    // Simultaneous votes may already have advanced the database by a round.
    if (room.version === row.version) {
      const position = JSON.parse(row.match_json).position;
      if (room.game === 'vault') {
        assert.match(position.answer, /^[A-Z]{4,6}$/);
        assert.ok(position.clue);
        if (!position.winner && !position.draw) position.answer = '';
        if (position.moves.length < 3) position.clue = '';
      } else {
        assert.equal(position.routes.length, position.words.length);
        delete position.routes;
      }
      assert.deepEqual(view, position);
    }
    return data;
  }

  async function reject(request, error) {
    const result = await post(request, 409);
    assert.equal(result.error, error);
    return result.room;
  }

  async function duplicateMove(request) {
    f.race();
    const results = await Promise.all([post(request, null), post(request, null)]);
    const next = results.find(r => !r.error);
    assert.deepEqual(results.find(r => r.error === 'stale').room, next);
    assert.equal(next.version, request.version + 1);
    return next;
  }

  return { post, reject, duplicateMove, stored, race: f.race };
}

// Solve from the visible board. No submitted move needs the hidden routes.
function route({ board, size }, word, path = []) {
  if (path.length === word.length) return path.join('.');
  const last = path.at(-1);
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== word[path.length] || path.includes(i)) continue;
    if (last !== undefined && (Math.abs(i % size - last % size) > 1 ||
        Math.abs(Math.floor(i / size) - Math.floor(last / size)) > 1)) continue;
    const result = route({ board, size }, word, [...path, i]);
    if (result) return result;
  }
  if (!path.length) assert.fail('No visible path for ' + word);
}

const guesses = {
  4: ['FISH', 'HOME', 'STAR', 'BEAR'],
  5: ['CRANE', 'MOUSE', 'LEMON', 'SHEEP'],
  6: ['FLOWER', 'MARBLE', 'CANDLE', 'SILVER'],
};

for (const game of ['vault', 'trails']) {
  test(game + ' rooms validate settings and moves, recover lost responses and close both seats', async t => {
    const { post, reject, duplicateMove, stored, race } = wordRooms(t);
    for (const size of [null, true, '5', [5], 3, 4.5, 7]) {
      assert.equal((await post(create(game, size), 400)).error, 'invalid_request');
    }
    const request = create(game);
    const [host, retry] = await Promise.all([post(request), post(request)]);
    assert.deepEqual(retry, host);
    assert.equal(host.status, 'waiting');
    assert.equal(host.position.size, 5);
    const original = stored(host);
    const value = game === 'vault' ? guesses[5].find(w => w !== original.answer) : route(host.position, original.words[0]);
    await reject(command(host, 'move', value), 'waiting');
    await post({ ...request, size: 6 }, 400);
    await post({ ...request, game: game === 'vault' ? 'trails' : 'vault' }, 400);
    const enter = join(host);
    race();
    const [guest, duplicate] = await Promise.all([post(enter), post(enter)]);
    assert.deepEqual(duplicate, guest);
    assert.equal(guest.seat, 2);
    assert.notEqual(guest.token, host.token);
    await reject(join(host), 'full');
    assert.equal((await post({ ...command(host), token: '0'.repeat(64) }, 403)).room, undefined);

    const first = move(host, guest, value);
    for (const round of [undefined, '1', 0, 2]) await reject({ ...first, round }, 'stale');
    for (const version of [undefined, '2', 1, 3]) await reject({ ...first, version }, 'stale');
    await reject(command(guest, 'move', value), 'not_your_turn');
    await reject(command(host, 'rematch'), 'not_ended');
    const invalid = game === 'vault'
      ? ['PEAR', 'WORD!!', 'crane', 'QZXJQ', 'A1BCD']
      : ['0.1.0', '1..2', '0.12.24', '0.1.25', '00.1.2', value + '.'];
    for (const bad of [undefined, 1, null, {}, [value], ...invalid]) {
      await reject({ ...first, move: bad }, 'invalid_move');
    }
    assert.deepEqual(stored(host), original);
    const next = await duplicateMove({ ...first, seat: 2, solo: true, points: [99, 0], winner: 1, answer: value });
    assert.deepEqual(next.position.moves, [value]);
    assert.equal(next.position.turn, 2);
    assert.equal(next.status, 'playing');
    assert.deepEqual(await post(request), next);
    assert.deepEqual((await post(enter)).position, next.position);
    await reject(first, 'stale');
    await reject(move(guest, next, value), 'invalid_move');
    const closed = await post(command(guest, 'leave'));
    assert.equal(closed.status, 'closed');
    assert.equal((await post(command(host))).left, 2);
    await reject(move(guest, closed, value), 'closed');
    await reject(join(host), 'closed');
  });

  test(game + ' awards points once, settles simultaneous finishes and rotates fresh rematches at all sizes', async t => {
    const { post, reject, duplicateMove, stored, race } = wordRooms(t);
    for (const size of [4, 5, 6]) {
      const host = await post(create(game, size));
      const players = [host, await post(join(host))];
      let room = await post(command(host));
      const scores = [0, 0, 0];
      for (const round of [1, 2]) {
        const { answer, theme, words } = stored(room);
        assert.equal(room.round, round);
        assert.equal(room.position.starter, round);
        assert.equal(room.position.size, size);
        assert.deepEqual(room.position.points, [0, 0]);
        assert.deepEqual(room.position.moves, []);
        const points = [0, 0];
        const locks = Array(size).fill('');
        const moves = game === 'trails' ? words.map(word => route(room.position, word))
          : [...guesses[size].filter(w => w !== answer).slice(0, round === 1 ? 3 : 0), answer];
        let seat = round;
        for (const [index, value] of moves.entries()) {
          const last = index === moves.length - 1;
          assert.equal(room.position.turn, seat);
          const request = move(players[seat - 1], room, value);
          room = last ? await duplicateMove(request) : await post(request);
          if (game === 'vault') {
            for (let i = 0; i < size; i++) {
              if (value[i] !== answer[i] || locks[i]) continue;
              locks[i] = value[i];
              points[seat - 1]++;
            }
            if (value === answer) points[seat - 1] += 3;
            assert.deepEqual(room.position.locks, locks);
          } else {
            const bonus = index && words[index].includes(words[index-1].at(-1)) ? 3 : 0;
            points[seat - 1] += words[index].length + bonus;
            assert.equal(room.position.owners[index], seat);
          }
          assert.deepEqual(room.position.points, points);
          assert.deepEqual(room.position.moves, moves.slice(0, index + 1));
          if (!last) {
            assert.equal(room.status, 'playing');
            assert.deepEqual(room.scores, scores);
          }
          seat = 3 - seat;
        }
        const winner = points[0] === points[1] ? 0 : points[0] > points[1] ? 1 : 2;
        scores[winner ? winner - 1 : 2]++;
        assert.equal(room.status, 'ended');
        assert.equal(room.position.winner, winner);
        assert.equal(room.position.draw, !winner);
        assert.deepEqual(room.scores, scores);
        for (const player of players) assert.deepEqual((await post(command(player))).position, room.position);
        await reject(command(room, 'move', moves[0]), 'ended');
        const votes = players.map(player => ({ ...command(room, 'rematch'), token: player.token }));
        race();
        await Promise.all(votes.map(vote => post(vote)));
        const fresh = await post(command(host));
        assert.equal(fresh.version, room.version + 2);
        assert.equal(fresh.round, round + 1);
        assert.equal(fresh.status, 'playing');
        assert.deepEqual(fresh.scores, scores);
        assert.deepEqual(fresh.rematch, [false, false]);
        if (game === 'vault') assert.notEqual(stored(fresh).answer, answer);
        else assert.notEqual(fresh.position.theme, theme);
        assert.deepEqual(await post(votes[0]), fresh);
        await reject({ ...command(fresh, 'move', moves[0]), round }, 'stale');
        room = fresh;
      }
    }
  });
}

test('Vault reveals the answer after six misses and credits a draw exactly once', async t => {
  const { post, stored, duplicateMove } = wordRooms(t);
  const host = await post(create('vault', 4));
  const guest = await post(join(host));
  const { answer } = stored(host);
  // Each column uses ten different letters. Any four-letter answer can
  // eliminate at most four of these guesses by matching a slot.
  const misses = 'FISH TREE BOAT LUCK YARD ATOM SHIP DEWY ONYX PLUS'.split(' ')
    .filter(word => [...word].every((letter, i) => letter !== answer[i]));
  let room = guest;
  for (let i = 0; i < 6; i++) {
    const request = move(i % 2 ? guest : host, room, misses[i]);
    room = i === 5 ? await duplicateMove(request) : await post(request);
  }
  assert.equal(room.status, 'ended');
  assert.equal(room.position.answer, answer);
  assert.deepEqual(room.position.points, [0, 0]);
  assert.equal(room.position.draw, true);
  assert.deepEqual(room.scores, [0, 0, 1]);
});
