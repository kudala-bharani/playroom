import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auctionView, bidLimit, createAuction, jewels, stepAuction, tickAuction } from '../lib/auction.js';
import { fixture } from './roomFixture.js';

const deal=(opts={})=>createAuction({
  mode:'online',count:4,starter:1,botSeats:[],rounds:8,seconds:0,level:'medium',...opts,
},100);
const act=(s,seat,kind,amount,now=200)=>stepAuction(s,seat,{phase:s.phase,stage:s.stage,kind,amount},now);
const bid=(s,seat,amount)=>act(s,seat,'bid',amount);
const table=(s,bids)=>bids.reduce((board,n,i)=>bid(board,i+1,n),s);

test('only the highest positive unique bid pays, and tied or saved bids never win',()=>{
  const state=deal();
  const sealed=bid(state,2,6);
  assert.deepEqual(state.bids,Array(4).fill(null));
  for (const seat of [1,2,0]) {
    const view=auctionView(sealed,seat);
    assert.equal(view.mine,seat===2?6:null);
    assert.deepEqual(view.bids,[]);
    assert.deepEqual(view.wallets,Array(4).fill(12));
    assert.ok(!('sequence' in view));
    view.collections[0][state.item]=10;
    view.wallets[1]=20;
  }
  assert.deepEqual(sealed.collections[0],[0,0,0,0]);
  assert.equal(sealed.wallets[1],12);
  const resolved=table(state,[3,6,6,0]);
  assert.equal(resolved.phase,'reveal');
  assert.equal(resolved.buyer,1);
  assert.deepEqual(resolved.gains,[jewels[state.item].value,0,0,0]);
  assert.deepEqual(resolved.points,resolved.gains);
  assert.deepEqual(resolved.wallets,[9,12,12,14]);
  assert.deepEqual(auctionView(resolved,0).bids,[3,6,6,0]);
  assert.equal(resolved.collections[0][state.item],1);
  assert.equal(act(resolved,0,'next'),null);
  assert.equal(table(state,[6,6,5,5]).buyer,0);
  assert.equal(table(state,[6,6,6,5]).buyer,4);
  assert.equal(table(state,[0,0,0,0]).buyer,0);
  assert.equal(table(state,[6,6,0,3]).buyer,4);
});

test('catalogue balances gems, previews only the next lot and rewards repeat gems',()=>{
  let board=deal({rounds:12,count:2});
  for (let i=0;i<12;i+=4) assert.equal(new Set(board.sequence.slice(i,i+4)).size,4);
  let total=0;
  for(let n=1;n<=12;n++) {
    assert.equal(board.stage,n);
    const {item,nextItem}=board;
    assert.notEqual(item,nextItem);
    const old={stage:n,phase:'bid',kind:'bid',amount:1};
    board=table(board,[1,0]);
    total+=jewels[item].value+(n>4?2:0);
    assert.deepEqual(board.points,[total,0]);
    assert.deepEqual(board.wallets,[12-n,12+2*n]);
    assert.equal(board.collections[0][item],Math.ceil(n/4));
    if(n===12) {
      assert.equal(nextItem,-1);
      assert.equal(board.winner,1);
      assert.equal(act(board,1,'next'),null);
    } else {
      board=act(board,1,'next');
      assert.equal(board.item,nextItem);
      assert.equal(stepAuction(board,1,old,999),null);
    }
  }
});

test('negative, fractional, over-budget, out-of-level and duplicate bids cannot alter the pot',()=>{
  for(const level of ['easy','medium','hard']) {
    let board=deal({level});
    const cap=bidLimit[level];
    for (const n of [undefined,null,NaN,1.25,'0',-1,cap+1,[2],true,{},1e9]) {
      assert.equal(bid(board,1,n),null);
    }
    for (const seat of [0,-1,5,1.5]) assert.equal(bid(board,seat,1),null);
    board=bid(board,3,cap);
    assert.equal(bid(board,3,0),null);
    assert.equal(bid(board,3,cap),null);
  }
  let spent=deal({count:2,level:'hard'});
  spent=act(table(spent,[8,0]),1,'next');
  assert.equal(spent.wallets[0],4);
  assert.equal(bid(spent,1,5),null);
  spent=act(table(spent,[4,0]),1,'next');
  assert.equal(bid(spent,1,1),null);
  assert.deepEqual(table(spent,[0,1]).wallets,[2,15]);
});

test('shared bids wait behind the cover and online timeout adds two coins to each uncommitted wallet',()=>{
  let state=deal({mode:'local',seconds:30});
  for(let i=1;i<=4;i++) {
    assert.equal(state.turn,i);
    assert.equal(state.until,0);
    assert.ok(state.covered);
    assert.equal(bid(state,i,1),null);
    assert.equal(act(state,i%4+1,'open'),null);
    assert.equal(tickAuction(state,100000),null);
    const next=act(state,i,'open',null,50000*i);
    assert.equal(next.until,50000*i+30000);
    state=i===4 ? tickAuction(next,next.until) : bid(next,i,i);
    if(i<4) assert.equal(auctionView(state,i).mine,null);
  }
  assert.equal(state.buyer,3);
  assert.deepEqual(state.wallets,[12,12,9,14]);
  assert.equal(act(state,0,'next').turn,2);
  const timed=bid(deal({count:8,seconds:15}),8,2);
  assert.equal(timed.until,15100);
  assert.equal(act(timed,1,'bid',2,timed.until),null);
  const resolved=tickAuction(timed,timed.until);
  assert.deepEqual(resolved.wallets,[14,14,14,14,14,14,14,10]);
  assert.equal(resolved.buyer,8);
});

test('bots precommit legal bids across levels and never spend more than their wallet',()=>{
  for(const level of ['easy','medium','hard']) {
    for(let n=0;n<40;n++) {
      let state=deal({mode:'solo',botSeats:[1,3,4],level,starter:2,rounds:12});
      for(let i=1;i<=12;i++) {
        const bots=state.botSeats;
        assert.equal(state.turn,2);
        for (const seat of bots) {
          const amount=state.bids[seat-1];
          assert.ok(Number.isInteger(amount) && amount>=0 && amount<=bidLimit[level]);
          assert.ok(amount<=state.wallets[seat-1]);
          if(i===12 && level!=='easy' && state.wallets[seat-1]>0) assert.ok(amount>0);
          assert.equal(bid(state,seat,0),null);
          assert.equal(auctionView(state,seat).mine,null);
        }
        state=bid(state,2,0);
        if(i<12) state=act(state,0,'next');
      }
      assert.ok(state.draw || state.winner>0);
    }
  }
});

test('racing duplicate room bids pay once and a watcher cannot see amounts until the reveal', async t=>{
  const f=fixture(t);
  const host=await f.post({action:'create',game:'auction',night:true,rounds:5,count:2,bots:0});
  const guest=await f.join(host.code);
  const viewer=await f.post({action:'join',code:host.code,watch:true});
  const move=(p,amount,status)=>f.post({action:'move',code:host.code,token:p.token,stage:viewer.night.stage,
    version:viewer.version,round:1,move:{stage:1,phase:'bid',kind:'bid',amount}},status);
  const sync=p=>f.post({action:'sync',code:host.code,token:p.token});
  await move(host,3);
  const sealed=await sync(viewer);
  assert.equal(sealed.position.mine,null);
  assert.deepEqual(sealed.position.bids,[]);
  await move(viewer,6,403);
  f.race();
  const results=await Promise.all([move(guest,4,null),move(guest,4,null)]);
  assert.equal(results.filter(r=>r.error==='invalid_move').length,1);
  const done=await sync(viewer);
  assert.deepEqual(done.position.bids,[3,4]);
  assert.deepEqual(done.position.wallets,[12,8]);
  assert.equal(done.version,sealed.version+1);
});

test('damaged auctions discard invalid wallet, gem and catalogue data',()=>{
  const state=deal();
  for (const change of [{sequence:[state.item]}, {nextItem:10}, {wallets:[0,1,2,-1]},
    {collections:[[],[],[],[]]}, {bids:[0,1,2,99]}, {phase:'rolling'}]) {
    assert.throws(()=>auctionView({...state,...change},1),/Invalid auction/);
  }
});
