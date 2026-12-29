import test from 'node:test';
import assert from 'node:assert/strict';
import { command, fixture, game } from './roomFixture.js';
import { createBoxes, stepBoxes } from '../lib/boxes.js';
import { restoreChess } from '../lib/chess.js';

test('online chess enforces turns and legal moves, resolves mate once and changes sides', async t => {
  const { post, host, guest, sync, play, race } = await game(t, 'chess');
  const white = await sync(1);
  assert.equal(white.position.starter, 1);
  assert.equal((await post(command(guest,'move','e2e4'),409)).error, 'not_your_turn');
  for (const move of [1,null,'e1e8','a2a4q','a7a5','e1g1',{from:'e2',to:'e4'}]) {
    assert.equal((await post(command(white,'move',move),409)).error, 'invalid_move');
  }
  assert.equal((await post(command(white,'roll'),409)).error,'invalid_move');
  const penultimate = await play(['f2f3', 'e7e5', 'g2g4']);
  const mate = {...command(guest,'move','d8h4'),version:penultimate.version};
  race();
  const both = await Promise.all([post(mate,null), post(mate,null)]);
  assert.deepEqual(both.map(r=>r.error ?? 'ok').sort(), ['ok','stale']);
  const ended = await sync(1);
  assert.equal(ended.status, 'ended');
  assert.equal(ended.position.reason, 'mate');
  assert.equal(ended.position.san.at(-1), 'Qh4#');
  assert.equal(ended.position.winner, 2);
  assert.deepEqual(ended.position, restoreChess(ended.position));
  assert.deepEqual(ended.scores, [0,1,0]);
  assert.deepEqual((await sync(2)).position, ended.position);
  assert.deepEqual((await post(mate,409)).room.scores, ended.scores);
  assert.equal((await post(command(ended,'resign'),409)).error,'ended');
  race();
  await Promise.all([post(command(host,'rematch')),post(command(guest,'rematch'))]);
  const fresh = await sync(2);
  assert.equal(fresh.position.turn, 2);
  assert.equal(fresh.round, 2);
  assert.deepEqual(fresh.position.moves, []);
  assert.deepEqual(fresh.scores, [0,1,0]);
  const reply = await post(command(fresh,'move','e2e4'));
  assert.equal(reply.position.board[36], 'P');
  assert.equal(reply.position.turn, 1);
});

test('a chess draw requires the other seat, and moving rejects an incoming offer', async t => {
  const {post, host, guest, sync, play} = await game(t, 'chess');
  const send = async (seat,action,expected=200) => post(command(await sync(seat),action),expected);
  assert.equal((await send(1,'accept',409)).error,'invalid_move');
  assert.equal((await send(2,'decline',409)).error,'invalid_move');
  assert.equal((await send(1,'offer')).offer, 1);
  assert.equal((await send(1,'accept',409)).error, 'invalid_move');
  assert.equal((await send(2,'offer',409)).error, 'invalid_move');
  assert.equal((await send(1,'decline')).offer, 0);
  await send(2,'offer');
  assert.equal((await send(1,'decline')).offer, 0);
  await send(1,'offer');
  assert.equal((await play(['e2e4'])).offer, 1);
  assert.equal((await play(['e7e5'])).offer, 0);
  await send(2,'offer');
  const draw = await send(1,'accept');
  assert.equal(draw.ending,'agreement');
  assert.equal(draw.position.draw,true);
  assert.deepEqual(draw.scores, [0,0,1]);
  assert.equal(draw.status,'ended');
  await post(command(host,'rematch'));
  const next = await post(command(guest,'rematch'));
  assert.equal(next.ending, null);
  assert.equal(next.offer, 0);
  assert.equal(next.position.starter, 2);
  assert.equal((await send(1,'offer')).offer, 1);
  const end = await send(1,'resign');
  assert.equal(end.ending, 'resign');
  assert.equal(end.position.winner, 2);
  assert.equal(end.offer, 0);
  assert.deepEqual(end.scores,[0,1,1]);
  assert.equal((await send(2,'accept',409)).error, 'ended');
});

test('concurrent draw acceptance and checkmate settle one chess round and preserve its result', async t => {
  const {post, sync, play, race} = await game(t, 'chess');
  await play(['f2f3','e7e5','g2g4']);
  await post(command(await sync(1),'offer'));
  const black = await sync(2);
  race();
  const results = await Promise.all([post(command(black,'accept'),null),post(command(black,'move','d8h4'),null)]);
  const accepted = results.find(r=>!r.error);
  const stale = results.find(r=>r.error);
  assert.equal(stale.error, 'stale');
  assert.equal(accepted.status,'ended');
  assert.equal(accepted.offer,0);
  assert.deepEqual(stale.room.position, accepted.position);
  assert.equal(accepted.scores.reduce((a,b)=>a+b,0), 1);
  assert.deepEqual((await sync(1)).scores, accepted.scores);
});

test('server-side Boxes validates sizes, coalesces retries and handles a two-cell capture', async t => {
  const { post, join, race } = fixture(t);
  const create = {action:'create', game:'boxes', count:2, bots:0, size:3, requestId:crypto.randomUUID()};
  for (const size of [-1, 2, 6, 7, 3.5, null, true, '4', {}]) await post({...create,size},400);
  for (const [count,bots] of [[1,0],[4,3],[3,2],[5,0],[2,-1],[2,1.5]]) await post({...create,count,bots},400);
  const host = await post(create);
  assert.deepEqual(await post(create), host);
  await post({...create,size:4},400);
  const guest = await join(host.code);
  assert.equal(guest.position.size, 3);
  assert.equal((await post(command(guest,'offer'),409)).error, 'invalid_move');
  let current = await post(command(host));
  for (const invalid of [1.5,'0',-1,24,[],{},'d2d4']) await post(command(current,'move',invalid),409);
  for (const edge of [0,3,12,1,4,14]) {
    const player = current.position.turn === 1 ? host : guest;
    current = await post({...command(player,'move',edge),version:current.version});
  }
  const action = {...command(host,'move',13),version:current.version};
  race();
  const outcomes = await Promise.all([post(action,null),post(action,null)]);
  assert.equal(outcomes.filter(r=>r.error === 'stale').length,1);
  current = await post(command(host));
  assert.deepEqual(current.position.points,[2,0]);
  assert.equal(current.position.turn, 1);
  assert.equal((await post(command(current,'move',13),409)).error, 'invalid_move');
  assert.equal((await post(command(current,'move',2))).position.turn,2);
});

test('all online Boxes seat combinations finish on each grid, with one bot move per eligible poll', async t => {
  const {post,join,race} = fixture(t);
  let time = Date.now();
  t.mock.method(Date, 'now', () => time);
  let games = 0;
  for (const size of [3,4,5]) for (const count of [2,3,4]) for (let bots=0; bots<=count-2; bots++) {
    const host = await post({action:'create',game:'boxes',count,bots,size});
    const players = [host];
    while (players.length<count-bots) players.push(await join(host.code));
    let expected = createBoxes(count,1,size);
    let current = players.at(-1);
    assert.equal(current.status,'playing');
    assert.equal(current.bots, bots);
    assert.equal(current.joined,count-bots);
    assert.deepEqual(current.botSeats,Array.from({length:bots},(_,i)=>count-bots+i+1));
    while (!expected.draw && !expected.winner) {
      const before = current.version;
      const user = players[expected.turn-1];
      if (user) {
        const edge = expected.edges.indexOf(0);
        current = await post({...command(user,'move',edge), version:before});
        assert.equal(current.position.last, edge);
      } else {
        assert.equal((await post(command(host))).version,before);
        time += 735;
        race();
        const results = await Promise.all(players.slice(0,2).map(player=>post(command(player))));
        assert.deepEqual(results[0].position,results[1].position);
        current = results[0];
      }
      assert.equal(current.version,before+1);
      expected = stepBoxes(expected,current.position.last);
      assert.ok(expected);
      assert.deepEqual(current.position,expected);
    }
    assert.equal(current.status,'ended');
    assert.deepEqual(current.scores,current.scores.map((_,i)=>Number(expected.winner===i+1)));
    for (const player of players) {
      const other = await post(command(player));
      assert.deepEqual(other.position,expected);
      assert.equal(other.position.size, size);
      assert.equal(other.seat,player.seat);
      assert.equal(other.token,player.token);
    }
    for (const player of players) current = await post(command(player,'rematch'));
    assert.equal(current.status,'playing');
    assert.equal(current.round,2);
    assert.deepEqual(current.position,createBoxes(count,2,size));
    assert.ok(current.rematch.every(v=>!v));
    games++;
  }
  assert.equal(games,18);
});

test('Boxes fills gaps without reassigning people and carries a bot opener into a rematch', async t => {
  const {post,join} = fixture(t);
  let time = Date.now();
  t.mock.method(Date, 'now', () => time);
  const host = await post({action:'create',game:'boxes',count:4,bots:0,size:3});
  const first = await join(host.code);
  const other = await join(host.code);
  await post(command(first,'leave'));
  const start = await post(command(await post(command(host)), 'fill'));
  assert.deepEqual(start.botSeats, [2,4]);
  assert.equal((await post(command(other))).seat,3);
  let state = start;
  while (state.status === 'playing') {
    if (state.botSeats.includes(state.position.turn)) {
      time += 1000;
      state = await post(command(host));
    } else {
      const player = state.position.turn === 1 ? host : other;
      state = await post({...command(player,'move',state.position.edges.indexOf(0)),version:state.version});
    }
  }
  await post(command(host,'rematch'));
  const round = await post(command(other,'rematch'));
  assert.equal(round.position.turn, 2);
  assert.deepEqual(round.botSeats,[2,4]);
  time += 1000;
  assert.equal((await post(command(other))).position.turn, 3);
});

test('retired room links and cached seats never return the old position', async t => {
  const {post,create,sqlite} = fixture(t);
  const room = await create('chess');
  const prior = {position:{game:'retired',hidden:'private'}};
  sqlite.prepare('UPDATE rooms SET match_json = ? WHERE code = ?').run(JSON.stringify(prior),room.code);
  for (const request of [command(room),{action:'join',code:room.code}]) {
    const response = await post(request,404);
    assert.equal(response.error,'not_found');
    assert.equal(response.room,undefined);
    assert.ok(!JSON.stringify(response).includes('private'));
  }
  await post({action:'create',game:'retired'},400);
});
