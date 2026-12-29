import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conquestChoices } from '../lib/conquestBoard.js';
import { newGames, partyRounds } from '../lib/gameOptions.js';
import { sprintRacks } from '../lib/sprintWords.js';
import { fixture } from './roomFixture.js';

test('eight friends finish all six games on one link with rotated seats, correct records and no stale moves',async t=>{
  const f=fixture(t);
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const host=await f.post({action:'create',night:true,game:'lobby'});
  const {code}=host;
  const friends=[host];
  for (let i=1;i<8;i++) friends.push(await f.join(code));
  const ids=friends.map(p=>p.night.me);
  const expected=friends.map(()=>({played:0,wins:0,draws:0}));
  const send=(p,r,action='sync',body={},status)=>f.post({action,code,token:p.token,version:r.version,
    round:r.round,stage:r.night.stage,...body},status);
  let room=friends.at(-1);
  for (const [index,game] of newGames.entries()) {
    const people=ids.slice(index).concat(ids.slice(0,index));
    const seat=n=>friends[people[n-1]-1];
    const prior=room;
    room=await send(host,room,'switch',{game,players:people,rounds:partyRounds[game][0],seconds:0});
    assert.equal(room.status,'playing');
    assert.equal(room.count,8);
    assert.deepEqual(room.night.seats,people);
    assert.equal(room.code,code);
    await send(host,prior,'move',{move:{kind:'next',stage:1,phase:'reveal'}},409);
    const play=(n,kind,data={})=>send(seat(n),room,'move',{
      move:{stage:room.position.stage,phase:room.position.phase,kind,...data},
    });
    async function together(action) {
      // Exercise optimistic retries against the same initial version.
      f.race();
      const received=await Promise.all(people.map((_,i)=>action(i+1)));
      room=await send(host,room);
      assert.equal(received.filter(r=>r.version===room.version).length,1);
      return received;
    }
    let moves=0;
    while (room.status==='playing') {
      assert.ok(++moves<140,game+' must finish');
      const v=room.position;
      if (v.phase==='reveal') {
        room=await play(8,'next');
      } else if (game==='curling') {
        room=await play(v.turn,'slide',{x:584,y:120+v.turn*14,bend:v.turn%3-1});
        assert.equal(room.position.phase,'slide');
        now=room.position.until;
        room=await send(host,room);
      } else if (game==='conquest') {
        const best=conquestChoices(v).filter(Boolean).sort((a,b)=>b.gain-a.gain)[0];
        room=await play(v.turn,'pick',{color:best.color});
      } else if (game==='auction') {
        const replies=await together(n=>play(n,'bid',{amount:n===1?1:2}));
        assert.equal(room.position.buyer,1);
        assert.deepEqual(room.position.wallets,[12-v.stage,12,12,12,12,12,12,12]);
        for (const reply of replies.filter(r=>r.position.phase!=='reveal')) {
          assert.deepEqual(reply.position.bids,[]);
          assert.ok(!('sequence' in reply.position));
        }
      } else if (game==='bank') {
        await together(n=>play(n,'bank',{roll:v.faces.length}));
        assert.ok(room.position.gains.every(score=>score===v.pot));
      } else if (game==='sprint') {
        const word=sprintRacks.find(w=>[...w].every(c=>v.rack.includes(c)));
        room=await play(1,'word',{word});
        assert.deepEqual((await send(seat(2),room)).position.lists[0],[]);
        await together(n=>play(n,'finish'));
        assert.equal(room.position.points[0],6);
      } else if (game==='echo') {
        const opened=await together(n=>play(n,'open'));
        const {pattern,watchAt,length,interval}=opened[0].position;
        assert.equal(pattern.length,length);
        assert.ok(opened.every(r=>r.position.pattern.join(',')===pattern.join(',')));
        now=watchAt+length*interval;
        await together(n=>play(n,'guess',{tiles:n===1?pattern:[pattern[0]%9+1,...pattern.slice(1)]}));
        assert.deepEqual(room.position.gains,[length+2,...Array(7).fill(length-1)]);
      } else assert.fail('Missing full-game scenario for '+game);
    }
    assert.equal(room.status,'ended');
    assert.equal(room.night.completed,index+1);
    assert.equal(room.night.history[0].game,game);
    const {points,draw,winner}=room.position;
    assert.equal(points.length,8);
    const best=Math.max(...points);
    for (const [i,person] of people.entries()) {
      const record=expected[person-1];
      record.played++;
      if (winner===i+1) record.wins++;
      if (draw && points[i]===best) record.draws++;
    }
    for (const friend of friends) {
      const snapshot=await send(friend,room);
      assert.equal(snapshot.position.winner,winner);
      assert.deepEqual(snapshot.position.points,points);
      assert.equal(snapshot.night.completed,index+1);
      assert.deepEqual(snapshot.night.members.map(({played,wins,draws})=>({played,wins,draws})),expected);
    }
    room=await send(host,room,'lobby');
    assert.equal(room.game,'lobby');
    assert.equal(room.night.completed,index+1);
  }
});
