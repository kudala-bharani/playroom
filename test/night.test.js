import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixture } from './roomFixture.js';
import { canSeatFour, canTimeTurn, partyGames } from '../lib/gameOptions.js';

const create = (f, game='lobby', options={}) => f.post({action:'create',night:true,name:'Milo',game,...options});
const join = (f, room, name='Luna', watch=false) => f.post({action:'join',code:room.code,name,watch});
const send = (f, who, room, action='sync', body={}, status=200) =>
  f.post({action,code:room.code,version:room.version,round:room.round,stage:room.night?.stage,token:who.token,...body},status);
const pick = (f,who,room,game,players=[1,2],options={}) => send(f,who,room,'switch',{game,players,...options});

function privateCheck(room) {
  const text = JSON.stringify(room);
  for (const key of ['hash','host_hash','guest_hash','seen','extraSeats','credentials','deck','deckIndex','untilServer','spots','order','solutions']) {
    assert.ok(!text.includes('"'+key+'":'),key+' leaked');
  }
}
test('one night, multiple lineups and unique votes, winner retained through a spectator round',async t=>{
  const f=fixture(t);
  const host=await create(f);
  assert.equal(host.game,'lobby');
  const two=await join(f,host);
  const watch=await join(f,host,'Pip',true);
  assert.equal(watch.seat,0);
  assert.equal(watch.night.me,3);
  await send(f,two,watch,'switch',{game:'tic',players:[1,2]},403);
  await send(f,host,watch,'switch',{game:'tic',players:[1,3]},400);
  const players=[host,two,watch];
  let board=await pick(f,host,watch,'tic',[2,1]);
  assert.equal(board.seat,2);
  await send(f,watch,board,'move',{move:0},403);
  const opened=board;
  for (const move of [0,3,1,4,2]) {
    board=await send(f,players[board.night.seats[board.position.turn-1]-1],board,'move',{move});
  }
  assert.equal(board.status,'ended');
  assert.equal(board.night.members[1].wins,1);
  assert.equal(board.night.members[2].played,0);
  assert.equal(board.night.history[0].names[0],'Luna');
  privateCheck(board);
  assert.equal((await send(f,host,opened,'move',{move:2},409)).room.night.completed,1);
  await send(f,watch,board,'rematch',{},403);
  f.race();
  const requests=await Promise.all([send(f,host,board,'rematch'),send(f,two,board,'rematch')]);
  const replay=requests.find(r=>r.round===2);
  assert.ok(replay);
  assert.equal(replay.night.completed,1);
  const ready=await send(f,watch,replay,'role',{watch:false});
  const next=await pick(f,host,ready,'hangman',[3,1,2]);
  assert.equal(next.seat,2);
  assert.equal(next.code,host.code);
  await send(f,host,replay,'move',{move:2},409);
  const locked=await send(f,watch,next,'move',{move:{word:'Z',clue:'letter'}});
  assert.equal(locked.position.answer,'');
  const solved=await send(f,host,locked,'move',{move:'Z'});
  assert.equal(solved.night.completed,2);
  assert.deepEqual(solved.night.members.map(p=>p.wins),[1,2,0]);
  const moved=await send(f,host,solved,'lobby');
  assert.equal(moved.game,'lobby');
  assert.equal(moved.night.completed,2);
  const guestPlay=await pick(f,host,moved,'chess',[3,2]);
  assert.equal(guestPlay.seat,0);
  await send(f,host,guestPlay,'resign',{},403);
  const result=await send(f,watch,guestPlay,'resign');
  assert.equal(result.night.members[1].wins,3);
  assert.equal(result.night.members[0].played,2);
  const leaving=await send(f,host,result,'leave');
  assert.equal(leaving.status,'closed');
  const after=await send(f,two,result);
  assert.notEqual(after.night.host,1);
  assert.equal(after.night.members.length,2);
  assert.equal(after.night.completed,3);
});

test('room lineup stays stable through dropped joins, concurrent joins, departures and host migration',async t=>{
  const f=fixture(t);
  const host=await create(f);
  const request={action:'join',code:host.code,requestId:crypto.randomUUID(),name:'Luna'};
  f.race();
  const [a,b]=await Promise.all([f.post(request),f.post(request)]);
  assert.equal(a.token,b.token);
  assert.equal(b.night.members.length,2);
  f.race();
  const [c,d]=await Promise.all([join(f,host,'C'),join(f,host,'D')]);
  const current=await send(f,host,d);
  assert.equal(current.night.members.length,4);
  assert.notEqual(c.night.me,d.night.me);
  const r=await pick(f,host,current,'ludo',[1,2,3,4]);
  await send(f,b,r,'leave');
  const lobby=await send(f,c,r);
  assert.equal(lobby.game,'lobby');
  assert.equal(lobby.night.members.length,3);
  await send(f,b,r,'sync',{},403);
  await send(f,c,lobby,'claim',{},409);
  await send(f,host,lobby,'leave');
  const rest=await send(f,c,lobby);
  assert.equal(rest.night.members.length,2);
  const nextHost=rest.night.host===c.night.me?c:d;
  const started=await pick(f,nextHost,rest,'four',[c.night.me,d.night.me]);
  assert.equal(started.game,'four');
  await send(f,c,started,'name',{name:'  Coral 🐻  '});
  const renamed=await send(f,c,started);
  assert.equal(renamed.night.members.find(p=>p.id===c.night.me).name,'Coral');
  await send(f,d,renamed,'name',{name:'coral'},400);
  for(let i=0;i<6;i++) await join(f,rest,'spectator',true);
  assert.equal((await f.post({action:'join',code:rest.code,watch:true},409)).error,'full_house');
});

test('turn expiry is decided on the server once, ends a fixed series, never credits late moves',async t=>{
  const real=Date.now;
  let now=real();
  t.mock.method(Date,'now',()=>now);
  const f=fixture(t);
  const host=await create(f);
  const guest=await join(f,host);
  const board=await pick(f,host,guest,'tic',[1,2],{clock:15,limit:1});
  assert.equal(board.deadline,now+15000);
  now+=5000;
  const next=await send(f,host,board,'move',{move:0});
  assert.equal(next.deadline,now+15000);
  now+=15001;
  f.race();
  await Promise.all([send(f,host,next),send(f,guest,next,'move',{move:1},null)]);
  const result=await send(f,guest,next);
  assert.equal(result.position.board[1],0);
  assert.equal(result.position.winner,1);
  assert.equal(result.timedOut,2);
  assert.equal(result.deadline,0);
  assert.equal(result.night.completed,1);
  assert.equal(result.seriesOver,true);
  await send(f,guest,result,'rematch',{},409);
  await send(f,host,result,'switch',{game:'ludo',clock:60,players:[1,2]},400);
  const expired=await pick(f,host,result,'chess',[1,2],{clock:30,limit:3});
  now+=31000;
  const take=await send(f,guest,expired,'claim');
  assert.equal(take.night.host,2);
  assert.equal(take.night.completed,2);
  now+=2*60*60*1000+1;
  await send(f,host,take,'sync',{},404);
});

test('spectators can see all 30 games but cannot access hidden game state or take actions',async t=>{
  const f=fixture(t);
  const host=await create(f);
  const two=await join(f,host);
  const spectator=await join(f,host,'Watcher',true);
  let room=spectator;
  const games=['tic','four','ludo','chess','boxes','mancala','memory','snake','sudoku','vault','trails',
    'ladders','hangman','merge','angle','quiz','lines','rally','checkers','reversi',...partyGames];
  assert.equal(games.length,30);
  for(const game of games) {
    room=await pick(f,host,room,game,[1,2],{bots:game==='signal'?1:0,clock:canTimeTurn(game)?60:0});
    let w=await send(f,spectator,room);
    assert.equal(w.seat,0);
    assert.equal(w.status,'playing',game);
    assert.equal(w.game,game);
    assert.equal(w.code,host.code);
    assert.equal(w.position.game,game);
    assert.equal(w.rematch.length,game==='signal'?3:2);
    assert.equal('count' in w,canSeatFour(game));
    privateCheck(w);
    for(const action of ['rematch','move','fill','roll','offer','resign']) {
      await send(f,spectator,room,action,{move:1},403);
    }
    for(const key of ['solution','deck','order','historyOfPrompts','spots','deal','routes']) {
      assert.ok(!(key in w.position),game+' leaked '+key);
    }
    if(game==='signal') assert.equal(w.position.word,'');
    if(game==='hangman') {
      room=await send(f,host,room,'move',{move:{word:'QUARTZ'}});
      w=await send(f,spectator,room);
      assert.ok(!JSON.stringify(w).includes('QUARTZ'));
    }
    if(game==='trivia') {
      assert.equal(w.position.correct,null);
      room=await send(f,two,room,'move',{move:{stage:1,phase:'answer',kind:'answer',choice:1}});
      assert.deepEqual((await send(f,spectator,room)).position.answers,[null,null]);
    }
  }
});

test('parties deal only after the last player joins, handle fills, and close while waiting',async t=>{
  for(const game of partyGames) {
    const f=fixture(t);
    const host=await create(f,game,{count:4,bots:0,seconds:0});
    assert.equal(host.status,'waiting');
    assert.ok(!host.position.question);
    const guest=await join(f,host);
    const watcher=await join(f,host,'Watch',true);
    assert.equal(watcher.joined,2);
    const end=await send(f,host,watcher,'leave');
    assert.equal(end.status,'closed');
    assert.equal((await send(f,guest,watcher)).status,'closed');
    const fresh=await create(f,game,{count:4,bots:0});
    const player=await join(f,fresh);
    const third=await join(f,fresh,'Three');
    await send(f,player,third,'leave');
    if (game==='sketch') {
      await send(f,fresh,await send(f,fresh,third),'fill',{},409);
    } else {
      const started=await send(f,fresh,await send(f,fresh,third),'fill');
      assert.equal(started.status,'playing');
      assert.deepEqual(started.botSeats,[2,4]);
      assert.deepEqual(started.position.botSeats,[2,4]);
      assert.equal(started.position.mode,'online');
    }
  }
});

test('a second guest can take over a stranded quick room without letting the old host close it',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const f=fixture(t);
  const one=await create(f,'ludo',{count:4,bots:0});
  const two=await join(f,one);
  const three=await join(f,one,'Jo');
  await send(f,two,three,'claim',{},409);
  now+=31_000;
  await send(f,three,three);
  const claim=await send(f,two,three,'claim');
  assert.equal(claim.game,'lobby');
  assert.equal(claim.night.keep,true);
  assert.equal(claim.night.host,2);
  assert.equal(claim.seat,0);
  await send(f,two,claim,'switch',{game:'ludo',players:[1,2]},400);
  const board=await pick(f,two,claim,'ludo',[2,3],{bots:2});
  assert.deepEqual(board.botSeats,[3,4]);
  await send(f,one,board,'leave');
  const after=await send(f,two,board);
  assert.equal(after.status,'playing');
  assert.equal(after.night.members.length,2);
});

test('full game nights can welcome late viewers, rotate seats and remove stale members only from the lobby',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const f=fixture(t);
  const host=await create(f);
  assert.equal(host.seat,0);
  const two=await join(f,host);
  const a=await send(f,two,two,'suggest',{game:'tic'});
  assert.equal(a.night.members[1].suggestion,'tic');
  await send(f,two,a,'suggest',{game:'unknown'},400);
  const cleared=await send(f,two,a,'suggest',{game:null});
  assert.equal(cleared.night.members[1].suggestion,null);
  const b=await send(f,two,cleared,'suggest',{game:'sketch'});
  const board=await pick(f,host,b,'tic');
  assert.equal(board.night.members[1].suggestion,undefined);
  const late=await join(f,host,'You');
  assert.equal(late.night.members[2].name,'Player 3');
  assert.equal(late.seat,0);
  assert.equal(late.night.members[2].watch,false);
  await send(f,late,board,'move',{move:0},403);
  await send(f,late,board,'suggest',{game:'tic'},400);
  await send(f,host,board,'remove',{member:2},403);
  const after=await pick(f,host,late,'chess',[3,1]);
  assert.equal(after.seat,2);
  const lobby=await send(f,host,after,'lobby');
  await send(f,host,lobby,'remove',{member:2},409);
  await send(f,late,lobby,'remove',{member:2},403);
  now+=31000;
  await send(f,two,lobby);
  await send(f,host,lobby,'remove',{member:2},409);
  const removed=await send(f,host,lobby,'remove',{member:3});
  assert.equal(removed.night.members.length,2);
  await send(f,late,removed,'sync',{},403);
  const again=await join(f,host,'Faye');
  assert.equal(again.night.me,4);
  assert.equal(again.night.members[2].name,'Faye');
});

test('unchanged polling is compact, still updates presence and returns a full response on any board change',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const f=fixture(t);
  const one=await create(f);
  const two=await join(f,one);
  const spectator=await join(f,one,'Mina',true);
  const board=await pick(f,one,spectator,'sketch');
  const since=board.version;
  const ping=await send(f,one,board,'sync',{since});
  assert.equal(ping.unchanged,true);
  assert.ok(JSON.stringify(ping).length<180);
  assert.ok(!('token' in ping || 'position' in ping));
  assert.deepEqual(ping.members,[true,true,true]);
  now+=31_000;
  const pulse=await send(f,two,board,'sync',{since});
  assert.deepEqual(pulse.members,[false,true,false]);
  const full=await send(f,spectator,board,'name',{name:'Minnie'});
  assert.equal(full.version,since+1);
  assert.ok(full.position);
  const joined=await send(f,one,board,'sync',{since});
  assert.equal(joined.night.me,1);
  assert.equal(joined.night.members[2].name,'Minnie');
  assert.equal(joined.version,full.version);
});

test('quick room rules are editable only by the host before play, and timeout votes cannot reset a clock',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const f=fixture(t);
  const one=await create(f,'chess');
  const watch=await join(f,one,'Mira',true);
  await send(f,watch,watch,'rules',{clock:30,limit:1},409);
  await send(f,one,watch,'rules',{clock:13,limit:5},400);
  const setup=await send(f,one,watch,'rules',{clock:30,limit:3});
  assert.equal(setup.deadline,0);
  const two=await join(f,one);
  assert.equal(two.deadline,now+30000);
  await send(f,one,two,'rules',{clock:0,limit:0},409);
  now+=11000;
  const offered=await send(f,two,two,'offer');
  assert.equal(offered.deadline,two.deadline);
  now+=20000;
  const expired=await send(f,one,offered,'accept');
  assert.equal(expired.position.winner,2);
  assert.equal(expired.night.completed,1);
  assert.equal(expired.night.history[0].timeout,true);
  assert.equal(expired.night.members[2].wins,1);
  const stale=await send(f,watch,expired,'sync',{since:offered.version});
  assert.equal(stale.night.completed,1);
  assert.equal(stale.status,'ended');
});

test('eight members share one link through all ten party games, concurrent submissions and rotations back to a pair',async t=>{
  const f=fixture(t);
  const host=await create(f);
  const joined=await Promise.all(Array.from({length:7},(_,i)=>join(f,host,'Guest '+(i+1))));
  const players=[host,...joined].sort((a,b)=>a.night.me-b.night.me);
  const ids=players.map(p=>p.night.me);
  assert.deepEqual(ids,[1,2,3,4,5,6,7,8]);
  let room=await send(f,host,host);
  assert.equal(room.night.members.length,8);
  await send(f,host,room,'switch',{game:'ludo',players:ids},400);
  await send(f,host,room,'switch',{game:'trivia',players:ids,bots:1},400);
  for (const game of [...partyGames.filter(id=>id!=='trivia'),'trivia']) {
    room=await pick(f,host,room,game,ids,{seconds:0});
    assert.equal(room.count,8);
    assert.equal(room.position.points.length,8);
    assert.deepEqual(room.night.seats,ids);
    assert.equal((await f.post({action:'join',code:host.code},409)).error,'full_house');
    if(game==='sketch') {
      const view=await send(f,players[7],room);
      assert.equal(view.position.prompt,'');
      assert.equal(view.position.total,8);
    }
  }
  for(let i=1;i<=5;i++) {
    const check=await send(f,host,room);
    const responses=await Promise.all(players.map((who,j)=>send(f,who,check,'move',{
      move:{kind:'answer',phase:'answer',choice:j%4,stage:i}})));
    assert.equal(responses.filter(r=>r.position.phase==='reveal').length,1);
    room=await send(f,host,check);
    assert.equal(room.position.answers.length,8);
    assert.deepEqual(room.position.answers,[0,1,2,3,0,1,2,3]);
    if (i<5) room=await send(f,players[7],room,'move',{move:{kind:'next',phase:'reveal',stage:i}});
  }
  assert.equal(room.night.completed,1);
  assert.equal(room.night.members.filter(m=>m.played===1).length,8);
  const duel=await pick(f,host,room,'tic',[7,8]);
  assert.equal(duel.seat,0);
  assert.equal(duel.night.completed,1);
  assert.equal(duel.code,host.code);
  assert.equal((await send(f,players[7],duel)).seat,2);
});

test('a large quick party keeps bot settings within range even with gaps between people',async t=>{
  const f=fixture(t);
  const host=await create(f,'sync',{count:8,bots:0});
  const guests=[];
  for(let n=0;n<5;n++) guests.push(await join(f,host,'Pal '+n));
  await send(f,guests[1],guests.at(-1),'leave');
  await send(f,guests[2],guests.at(-1),'leave');
  let room=await send(f,host,host);
  assert.equal(room.joined,4);
  await send(f,host,room,'fill',{},409);
  const entrant=await join(f,host,'Ari');
  assert.equal(entrant.seat,3);
  room=await send(f,host,entrant,'fill');
  assert.equal(room.status,'playing');
  assert.deepEqual(room.botSeats,[4,7,8]);
  assert.deepEqual(room.position.botSeats,[4,7,8]);
  await f.post({action:'create',night:true,game:'trivia',count:8,bots:4},400);
  await f.post({action:'create',night:true,game:'sketch',count:9,bots:0},400);
});

test('a spectator can fill the last waiting place in a full room without another invitation',async t=>{
  const f=fixture(t);
  const one=await create(f,'sketch',{count:8,bots:0});
  const watcher=await join(f,one,'Sage',true);
  for(let i=2;i<=7;i++) await join(f,one,'Friend '+i);
  const before=await send(f,watcher,watcher);
  assert.equal(before.status,'waiting');
  assert.equal(before.joined,7);
  assert.equal(before.night.members.length,8);
  const ready=await send(f,watcher,before,'role',{watch:false});
  assert.equal(ready.status,'playing');
  assert.equal(ready.joined,8);
  assert.equal(ready.seat,8);
  assert.equal(ready.night.members.length,8);
  assert.equal(ready.night.seats[7],watcher.night.me);
  assert.equal(ready.position.mode,'online');
  const again=await send(f,watcher,before,'role',{watch:false});
  assert.deepEqual(again.night.seats,ready.night.seats);
});

test('two waiting spectators can race for one seat and only one plays',async t=>{
  const f=fixture(t);
  const one=await create(f,'tic',{clock:30});
  const a=await join(f,one,'A',true);
  const b=await join(f,one,'B',true);
  f.race();
  const results=await Promise.all([a,b].map(w=>send(f,w,b,'role',{watch:false})));
  assert.deepEqual(results.map(v=>v.seat).sort(),[0,2]);
  const game=await send(f,one,b);
  assert.equal(game.status,'playing');
  assert.ok(game.deadline);
  assert.equal(game.night.seats.length,2);
  assert.equal(game.night.members.length,3);
});

test('only players tied for the top score receive a draw',async t=>{
  const f=fixture(t);
  const players=[await create(f)];
  for (const name of ['Sage','Rae']) players.push(await join(f,players[0],name));
  let board=await pick(f,players[0],players[2],'sync',[1,2,3],{rounds:1,seconds:0});
  for (const [index,choice] of [0,0,1].entries()) {
    board=await send(f,players[index],board,'move',{
      move:{kind:'pick',phase:board.position.phase,stage:board.position.stage,choice,prediction:1}
    });
  }
  assert.deepEqual(board.position.points,[2,2,0]);
  assert.deepEqual(board.night.members.map(p=>p.draws),[1,1,0]);
  assert.deepEqual(board.night.members.map(p=>p.played),[1,1,1]);
  assert.equal(board.night.completed,1);
});

test('sitting out cancels a rematch vote until the player explicitly votes again',async t=>{
  const f=fixture(t);
  const host=await create(f,'chess');
  const guest=await join(f,host);
  const done=await send(f,host,guest,'resign');
  const vote=await send(f,host,done,'rematch');
  assert.deepEqual(vote.rematch,[true,false]);
  const sit=await send(f,host,vote,'role',{watch:true});
  assert.deepEqual(sit.rematch,[false,false]);
  assert.equal(sit.needsLineup,true);
  await send(f,guest,sit,'rematch',{},409);
  const playing=await send(f,host,sit,'role',{watch:false});
  const waiting=await send(f,guest,playing,'rematch');
  assert.equal(waiting.round,1);
  const rematch=await send(f,host,waiting,'rematch');
  assert.equal(rematch.round,2);
});
