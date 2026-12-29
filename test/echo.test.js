import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEcho, echoView, stepEcho, tickEcho, leadIn } from '../lib/echo.js';
import { fixture } from './roomFixture.js';

const settings={mode:'online', count:4, starter:1, rounds:3, level:'medium', seconds:0, botSeats:[]};
const deal=(options={})=>createEcho({...settings,...options},100);
const answer=(state,seat,kind,now,tiles)=>stepEcho(state,seat,
  {stage:state.stage,phase:state.phase,kind,tiles},now);
const lastFlash=(state,seat)=>state.starts[seat-1]+state.interval*state.length;

test('only a player who started playback sees the pattern, only until the last flash',()=>{
  const initial=deal({botSeats:[3,4]});
  const state=answer(initial,1,'open',130);
  assert.equal(initial.starts[0],0);
  assert.equal(state.starts[0],130+leadIn);
  for(const seat of [0,2,3,4]) {
    assert.deepEqual(echoView(state,seat,250).pattern,[]);
    assert.equal(echoView(state,seat,250).watchAt,0);
  }
  const end=lastFlash(state,1);
  const view=echoView(state,1,end-1);
  assert.deepEqual(view.pattern,state.pattern);
  assert.deepEqual(view.guesses,[]);
  assert.ok(!('starts' in view || 'deadlines' in view));
  view.pattern[0]=0;
  assert.ok(state.pattern[0]>0);
  assert.deepEqual(echoView(state,1,end).pattern,[]);
  assert.equal(answer(state,1,'open',end),null);
  assert.equal(answer(state,1,'guess',end-1,state.pattern),null);
  for (const seat of [2,0,-1,3,4,5]) assert.equal(answer(state,seat,'guess',end,state.pattern),null);
  for (const list of [[],null,{},Array(4),[1,2,3],[1,2,3,4,5],['1',2,3,4],[0,2,3,4],[1,2.5,3,4],[4,3,2,10]]) {
    assert.equal(answer(state,1,'guess',end,list),null);
  }
  const ready=answer(state,1,'guess',end,state.pattern);
  assert.equal(answer(ready,1,'guess',end,state.pattern),null);
  assert.deepEqual(echoView(ready,2,end).guesses,[]);
  assert.deepEqual(echoView(ready,0,end).pattern,[]);
  assert.equal(tickEcho(ready,1e9),null);
});

test('all levels grow in steps, avoid consecutive repeats and award full and partial credit',()=>{
  for (const [level,base,interval] of [['easy',3,900],['medium',4,710],['hard',5,530]]) {
    let board=deal({level,rounds:7,count:2});
    let score=0;
    for(let stage=1;stage<=7;stage++) {
      assert.equal(board.stage,stage);
      const size=base+Math.floor(stage/2);
      assert.equal(board.length,size);
      assert.equal(board.interval,interval);
      assert.ok(board.pattern.every((value,i)=>value>=1 && value<=9 && value!==board.pattern[i-1]));
      for(const seat of [1,2]) board=answer(board,seat,'open',100);
      const end=lastFlash(board,2);
      const guess=board.pattern.slice();
      guess[0]=guess[0]%9+1;
      board=answer(board,1,'guess',end,board.pattern);
      board=answer(board,2,'guess',end,guess);
      score+=size;
      assert.deepEqual(board.points,[score+2*stage,score-stage]);
      assert.deepEqual(echoView(board,0,end).guesses,[board.pattern,guess]);
      assert.equal(board.phase,'reveal');
      assert.equal(answer(board,0,'next',end),null);
      if (stage<7) {
        board=answer(board,2,'next',end);
        assert.equal(stepEcho(board,1,{stage:stage,phase:'memory',kind:'open'},end),null);
      }
    }
    assert.equal(board.winner,1);
    assert.equal(answer(board,1,'next',1e5),null);
  }
});

test('covered local turns wait for handoff, reloading cannot reset the original deadline',()=>{
  let state=deal({mode:'local',seconds:15,starter:2,botSeats:[1,3]});
  assert.equal(state.turn,2);
  assert.equal(state.until,0);
  assert.equal(tickEcho(state,100000),null);
  assert.equal(answer(state,4,'open',1000),null);
  state=answer(state,2,'open',1000);
  assert.equal(state.until,lastFlash(state,2)+15000);
  const reload={...state,covered:true};
  assert.deepEqual(echoView(reload,2,1000).pattern,[]);
  assert.deepEqual(answer(reload,2,'open',2000),state);
  assert.equal(answer(state,2,'guess',state.until,state.pattern),null);
  state=tickEcho(state,state.until);
  assert.equal(state.turn,4);
  assert.equal(state.covered,true);
  assert.equal(state.until,0);
  state=answer(state,4,'open',200000);
  state=answer(state,4,'guess',lastFlash(state,4),state.pattern);
  assert.equal(state.phase,'reveal');
  assert.equal(state.gains[1],0);
  assert.equal(state.gains[3],6);
  assert.equal(answer(state,0,'next',200300).turn,4);
});

test('two different clocks expire independently, including an unopened online seat',()=>{
  let state=deal({seconds:15,count:3});
  assert.equal(state.until,20100);
  state=answer(state,1,'open',100);
  state=answer(state,2,'open',5100);
  assert.equal(state.until,18840);
  assert.equal(echoView(state,2,5100).until,23840);
  state=tickEcho(state,18840);
  assert.equal(state.until,20100);
  assert.deepEqual(state.guesses,[[],null,null]);
  assert.equal(answer(state,1,'guess',18841,state.pattern),null);
  state=tickEcho(state,20100);
  assert.equal(state.until,23840);
  assert.deepEqual(state.guesses,[[],null,[]]);
  assert.equal(answer(state,3,'open',20100),null);
  state=tickEcho(state,23840);
  assert.deepEqual(state.gains,[0,0,0]);
  assert.equal(state.phase,'reveal');
});

test('a room accepts a valid guess on the same request that times out a different player',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const f=fixture(t);
  const host=await f.post({action:'create',game:'echo',night:true,rounds:3,seconds:15,count:2,bots:0});
  const {code}=host;
  const second=await f.join(code);
  const spectator=await f.post({action:'join',watch:true,code});
  const play=(who,move,status)=>f.post({action:move?'move':'sync',token:who.token,code,
    stage:second.night.stage,version:second.version,round:second.round,move},status);
  const open={stage:1,phase:'memory',kind:'open'};
  const first=await play(host,open);
  now+=5000;
  const later=await play(second,open);
  assert.equal(later.position.until,first.position.until+5000);
  assert.deepEqual(later.position.pattern,first.position.pattern);
  await play(spectator,open,403);
  assert.deepEqual((await play(spectator)).position.pattern,[]);
  now=first.position.until;
  const locked=await play(second,{kind:'guess',stage:1,phase:'memory',tiles:later.position.pattern});
  assert.equal(locked.position.phase,'reveal');
  assert.deepEqual(locked.position.gains,[0,6]);
  assert.deepEqual((await play(spectator)).position.guesses,[[],later.position.pattern]);
  const next=await play(second,{kind:'next',stage:1,phase:'reveal'});
  assert.equal(next.position.stage,2);
  assert.deepEqual(next.position.pattern,[]);
});
