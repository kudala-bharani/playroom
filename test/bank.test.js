import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankView, createBank, maxRolls, stepBank, tickBank } from '../lib/bank.js';
import { fixture } from './roomFixture.js';

const deal=(settings={})=>createBank({
  botSeats:[], mode:'online', starter:1, seconds:0, rounds:3, count:2, level:'medium', ...settings,
},100);
const choose=(state,seat,kind,now=200)=>stepBank(state,seat,
  {kind,stage:state.stage,phase:state.phase,roll:state.faces.length},now);
const both=(s,a,b)=>choose(choose(s,1,a),2,b);
const roll=state=>tickBank(state,state.until);
const settle=(state,a,b)=>roll(both(state,a,b));

test('bank preserves the opening pot, keeps simultaneous choices secret and rejects duplicate decisions',t=>{
  t.mock.method(Math,'random',()=>0);
  const state=deal();
  assert.equal(state.pot,2);
  const held=choose(state,1,'bank');
  assert.equal(bankView(held,1).mine,'bank');
  for (const seat of [2,0]) {
    const v=bankView(held,seat);
    assert.equal(v.mine,null);
    assert.ok(!('choices' in v));
    assert.deepEqual(v.ready,[true,false]);
    assert.deepEqual(v.gains,[0,0]);
    v.faces.push(4);
  }
  assert.deepEqual(state.choices,[null,null]);
  assert.deepEqual(held.faces,[2]);
  assert.equal(choose(held,1,'roll'),null);
  assert.equal(choose(held,0,'bank'),null);
  for(const change of [{stage:2},{phase:'shake'},{roll:2},{roll:'1'},{kind:'bust'}]) {
    assert.equal(stepBank(held,2,{stage:1,phase:'decide',kind:'roll',roll:1,...change},100),null);
  }
  const shake=choose(held,2,'roll');
  assert.equal(shake.phase,'shake');
  assert.equal(tickBank(shake,shake.until-1),null);
  assert.equal(choose(shake,2,'roll'),null);
  const end=roll(shake);
  assert.equal(end.outcome,'bust');
  assert.deepEqual(end.gains,[2,0]);
  assert.deepEqual(end.points,[2,0]);
  assert.equal(tickBank(end,100000),null);
  assert.equal(choose(end,0,'next'),null);
  assert.equal(choose(end,2,'next').stage,2);
});

test('easy consumes its shield once and hard also busts on a two',t=>{
  const random=t.mock.method(Math,'random',()=>0);
  let board=settle(deal({level:'easy'}),'roll','roll');
  assert.equal(board.shield,false);
  assert.equal(board.outcome,'shield');
  assert.deepEqual(board.faces,[2,1]);
  assert.equal(board.pot,2);
  assert.equal(stepBank(board,2,{kind:'bank',stage:1,phase:'decide',roll:1},999),null);
  board=settle(board,'roll','bank');
  assert.equal(board.outcome,'bust');
  assert.deepEqual(board.points,[0,2]);
  random.mock.mockImplementation(()=>.2);
  const hard=settle(deal({level:'hard'}),'bank','roll');
  assert.equal(hard.faces[0],3);
  assert.equal(hard.faces[1],2);
  assert.equal(hard.outcome,'bust');
  const medium=settle(deal(),'bank','roll');
  assert.equal(medium.outcome,'safe');
  assert.equal(medium.pot,5);
  assert.equal(choose(medium,1,'roll'),null);
  assert.equal(choose(medium,2,'bank').outcome,'saved');
});

test('the sixth roll protects all remaining points and a finished match cannot restart via next',t=>{
  t.mock.method(Math,'random',()=>.99);
  let state=deal();
  for (let round=1;round<=3;round++) {
    for (let n=1;n<maxRolls;n++) state=settle(state,'roll','roll');
    assert.equal(state.outcome,'limit');
    assert.equal(state.phase,'reveal');
    assert.deepEqual(state.gains,[36,36]);
    assert.deepEqual(state.points,[36*round,36*round]);
    if (round<3) state=choose(state,1,'next');
  }
  assert.equal(state.draw,true);
  assert.equal(choose(state,2,'next'),null);
  assert.equal(tickBank(state,1e10),null);
});

test('shared device protects the handoff and timeouts bank only the active seat',()=>{
  let state=deal({mode:'local',count:4,seconds:15});
  for(let seat=1;seat<=4;seat++) {
    assert.equal(state.turn,seat);
    assert.equal(state.covered,true);
    assert.equal(choose(state,seat,'roll'),null);
    assert.equal(choose(state,seat%4+1,'open'),null);
    assert.equal(tickBank(state,1e8),null);
    const opened=choose(state,seat,'open',40000*seat);
    assert.equal(opened.until,40000*seat+15000);
    assert.equal(choose(opened,seat,'roll',opened.until),null);
    state=tickBank(opened,opened.until);
    if (seat<4) assert.equal(bankView(state,seat).mine,null);
  }
  assert.equal(state.phase,'reveal');
  assert.ok(state.gains.every(n=>n===state.pot));
  assert.equal(choose(state,0,'next').turn,2);
  let online=deal({seconds:15,count:8});
  const limit=online.until;
  online=choose(online,2,'roll',limit-1);
  assert.equal(online.until,limit);
  online=tickBank(online,limit);
  assert.equal(online.phase,'shake');
  assert.equal(online.gains[1],0);
  assert.equal(online.gains.filter(Boolean).length,7);
});

test('all levels allow bots to finish after the human sits out, including disjoint seats',()=>{
  for (const level of ['easy','medium','hard']) {
    for (let i=0;i<50;i++) {
      const state=deal({mode:'solo',count:4,botSeats:[1,3,4],starter:2,level});
      assert.equal(state.turn,2);
      assert.equal(bankView(state,1).mine,null);
      assert.equal(choose(state,1,'roll'),null);
      let board=choose(state,2,'bank');
      let n=0;
      while (board.phase==='shake') {
        assert.ok(++n<maxRolls);
        board=roll(board);
      }
      assert.equal(board.phase,'reveal');
      assert.equal(board.points[1],state.pot);
    }
  }
});

test('an expired roll settles once across competing room polls',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const f=fixture(t);
  const host=await f.post({action:'create',game:'bank',night:true,count:2,bots:0,rounds:3,seconds:0});
  const guest=await f.join(host.code);
  const send=(p,move,status)=>f.post({action:move?'move':'sync',code:host.code,token:p.token,
    stage:guest.night.stage,round:guest.round,version:guest.version,move},status);
  const move={kind:'roll',stage:1,phase:'decide',roll:1};
  f.race();
  const replies=await Promise.all([send(host,move),send(guest,move)]);
  const pending=replies.find(r=>r.position.phase==='shake');
  assert.ok(pending);
  now=pending.position.until;
  f.race();
  const [a,b]=await Promise.all([send(host),send(guest)]);
  assert.deepEqual(a.position.faces,b.position.faces);
  assert.equal(a.position.faces.length,2);
  assert.equal(a.version,pending.version+1);
  assert.equal(a.version,b.version);
  await send(host,move,409);
  assert.equal((await send(guest)).version,a.version);
});

test('a damaged roll save cannot trap the player on an endless shake',()=>{
  const board=both(deal(),'roll','bank');
  for (const invalid of [{faces:[9]},{faces:[]},{until:0},{choices:['roll',0]},{phase:'skip'}]) {
    assert.throws(()=>bankView({...board,...invalid},1),/Invalid roll/);
  }
});
