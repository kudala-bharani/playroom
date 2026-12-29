import assert from "node:assert/strict";
import test from "node:test";
import { createCurling, curlingView, FLIGHT_MS, stepCurling, tickCurling } from "../lib/curling.js";
import { aimAt, endPoints, guide, RINK, simulate } from "../lib/curlingPhysics.js";
import { fixture } from "./roomFixture.js";

const {house,middle}=RINK;
const base={mode:"online",count:4,starter:1,rounds:1,level:"medium",seconds:0,botSeats:[]};
const start=(settings={})=>createCurling({...base,...settings},100);
const stone=(seat,x=house,y=middle)=>({seat,x,y,id:seat});
const move=(state,x=house,y=middle,bend=0)=>({kind:"slide",x,y,bend,stage:state.stage,phase:state.phase});
const launch=(state,x,y,bend)=>stepCurling(state,state.turn,move(state,x,y,bend),500);
const advance=state=>stepCurling(state,state.turn,{kind:"next",phase:state.phase,stage:state.stage},10000);
const settle=state=>tickCurling(state,state.until);

test("curling aims have a common stopping point, opposite curls and stable fixed-step playback",()=>{
  const paths=[];
  for (const bend of [-1,0,1]) {
    const aim=aimAt(house,middle,bend);
    assert.deepEqual(guide(aim,0),{x:RINK.start,y:middle});
    assert.deepEqual(guide(aim,1),{x:house,y:middle});
    const shot=simulate([],1,1,aim,true);
    assert.deepEqual(shot.stones,[stone(1)]);
    assert.equal(shot.hit,-1);
    assert.ok(shot.frames.length>90);
    paths.push(shot.frames[30][0].y);
    assert.deepEqual(simulate([],1,1,aim).stones,shot.frames.at(-1));
  }
  assert.ok(paths[0]<paths[1] && paths[1]<paths[2]);
  assert.ok(Math.abs(paths[0]+paths[2]-2*middle)<.01);
});

test("a hard straight shot takes out an opposing stone, a curl goes around it",()=>{
  const guard=Object.freeze(stone(1));
  const stones=Object.freeze([guard]);
  const shot=simulate(stones,2,2,aimAt(730,middle,0),true);
  assert.ok(shot.hit>0);
  assert.deepEqual(shot.stones.map(s=>s.seat),[2]);
  assert.deepEqual(endPoints(2,shot.stones),{gains:[0,4],closest:2});
  for (const bend of [1,-1]) {
    const around=simulate(stones,2,2,aimAt(730,middle,bend),true);
    assert.equal(around.hit,-1);
    assert.deepEqual(around.stones,[guard,stone(2,730)]);
  }
  const angled=simulate(stones,2,2,aimAt(630,middle+25,0));
  assert.ok(angled.stones[0].y<middle && angled.stones[1].y>middle);
  assert.deepEqual(guard,stone(1));
});

test("each stone scores for the ring under its center, with one bonus for a sole closest player",()=>{
  assert.deepEqual(endPoints(4,[]),{gains:[0,0,0,0],closest:0});
  assert.deepEqual(endPoints(4,[stone(1,house+44),stone(2,house-84),stone(3,house,middle+124),stone(4,house,middle-125)]),
    {gains:[4,2,1,0],closest:1});
  assert.deepEqual(endPoints(2,[stone(1,house+30),stone(2,house-30)]),{gains:[3,3],closest:0});
  assert.deepEqual(endPoints(2,[stone(1,house+30),stone(1,house-30)]),{gains:[7,0],closest:1});
  assert.deepEqual(endPoints(2,[stone(1,house+44),stone(2,house-44),stone(2)]),{gains:[3,7],closest:2});
});

test("spectators, taps in flight, replayed commands, invalid aims and out-of-turn players cannot shoot",()=>{
  const board=start();
  const input=move(board);
  const empty=JSON.stringify(board);
  for (const seat of [0,2,4,5,null,"1",1.5]) assert.equal(stepCurling(board,seat,input,200),null);
  for (const invalid of [null,[],{},false, ...[
    {x:131},{x:736},{x:NaN},{x:"584"},{y:24},{y:336},{y:1.1},{y:Infinity},
    {kind:"next"},{phase:"slide"},{stage:0},{bend:2},{bend:"0"},
  ].map(fields=>({...input,...fields}))]) assert.equal(stepCurling(board,1,invalid,200),null);
  const shot=launch(board);
  assert.equal(JSON.stringify(board),empty);
  assert.equal(shot.phase,"slide");
  assert.equal(shot.until,500+FLIGHT_MS);
  assert.equal(stepCurling(shot,1,input,501),null);
  assert.equal(tickCurling(shot,shot.until-1),null);
  assert.deepEqual(settle(shot),settle(JSON.parse(JSON.stringify(shot))));
  let state=settle(shot);
  assert.equal(state.turn,2);
  assert.equal(state.until,0);
  assert.deepEqual(state.points,[0,0,0,0]);
  assert.deepEqual(curlingView(state,0),curlingView(state,2));
  assert.equal(tickCurling(state,999999999),null);
  for (let i=0;i<3;i++) state=settle(launch(state,300,120));
  assert.equal(state.turn,1);
  assert.equal(stepCurling(state,1,input,7000),null);
  assert.equal(state.stage,5);
});

test("an expired clock skips exactly one shot, all misses tie, the next end rotates, final totals are locked",()=>{
  let state=start({seconds:15,rounds:3,count:2});
  assert.equal(state.until,15100);
  for (let end=1;end<=3;end++) {
    assert.equal(state.turn,end===2?2:1);
    for (let i=0;i<4;i++) {
      assert.equal(stepCurling(state,state.turn,move(state),state.until),null);
      const miss=settle(state);
      assert.equal(miss.spent,true);
      assert.equal(miss.shot,null);
      state=settle(miss);
    }
    assert.equal(state.phase,"reveal");
    assert.deepEqual(state.stones,[]);
    assert.equal(state.draw,end===3);
    if (end<3) {
      const prior=state;
      state=advance(state);
      assert.equal(state.end,end+1);
      assert.equal(stepCurling(state,1,{kind:"next",phase:"reveal",stage:prior.stage},999),null);
    }
  }
  assert.equal(state.winner,0);
  assert.equal(state.stage,12);
  assert.equal(advance(state),null);
  assert.equal(tickCurling(state,1e9),null);
});

test("eight people can throw two stones each and the final end is scored once",()=>{
  let state=start({count:8});
  const turns=[];
  for (let i=0;i<16;i++) {
    turns.push(state.turn);
    state=settle(launch(state,i===15?house:210, i===15?middle:60));
    if (i<15) assert.deepEqual(state.points,Array(8).fill(0));
  }
  assert.deepEqual(turns,[1,2,3,4,5,6,7,8,1,2,3,4,5,6,7,8]);
  assert.equal(state.winner,8);
  assert.equal(state.draw,false);
  assert.equal(state.points[7],4);
  assert.deepEqual(state.points,state.gains);
  assert.equal(advance(state),null);
  assert.equal(stepCurling(state,8,move(state),600),null);
});

test("solo and mixed bot seats finish at every level, even when the last player is a bot",()=>{
  for (const level of ["easy","medium","hard"]) {
    for (const settings of [
      {mode:"solo",count:2,botSeats:[2]}, {mode:"solo",count:4,botSeats:[2,3,4]},
      {mode:"local",count:4,botSeats:[3]}, {mode:"online",count:8,botSeats:[2,5,8]},
    ]) {
      const {botSeats,count}=settings;
      let state=start({...settings,level,rounds:3});
      for (let end=1;end<=3;end++) {
        for (let i=0;i<2*count;i++) {
          const isBot=botSeats.includes(state.turn);
          if (isBot) {
            assert.equal(stepCurling(state,state.turn,move(state),0),null);
            assert.ok(state.until);
          }
          const shot=isBot?settle(state):launch(state);
          assert.equal(shot.phase,"slide");
          assert.ok(shot.shot);
          state=settle(shot);
          assert.ok(state.stones.length<=2*count);
          assert.ok(state.stones.every(s=>s.x>=132 && s.x<=735 && s.y>=25 && s.y<=335));
        }
        assert.equal(state.phase,"reveal");
        assert.ok(!botSeats.includes(state.turn));
        if (end<3) state=advance(state);
      }
      assert.ok(state.winner || state.draw);
    }
  }
});

test("invalid settings and damaged saved positions are rejected",()=>{
  for(const s of [{count:1},{count:9},{count:5,mode:"local"},{seconds:12},{rounds:6},{level:"master"}])
    assert.throws(()=>start(s),RangeError);
  const ready=start();
  for(const stones of [null,{},[null],[{...stone(1),x:NaN}],Array(9).fill(stone(1))])
    assert.throws(()=>curlingView({...ready,stones},1));
  const flying=launch(ready);
  for(const bad of [{shot:null},{shot:{x:234,y:-1,bend:0}},{gains:{}},{until:0},{stage:-1},{points:[0,0,0,null]}])
    assert.throws(()=>curlingView({...flying,...bad},1),RangeError);
});

test("eight seats share one timed game, with a retried throw and simultaneous checks at the final whistle",async t=>{
  let now=Date.now();
  t.mock.method(Date,"now",()=>now);
  const {post,race}=fixture(t);
  const owner=await post({action:"create",game:"curling",count:8,night:true,bots:0,rounds:1,seconds:15});
  const seats=[owner];
  while (seats.length<8) seats.push(await post({action:"join",code:owner.code}));
  let room=seats.at(-1);
  const request=(seat,shot)=>({
    code:owner.code,token:seats[seat-1].token,version:room.version,stage:room.night.stage,round:room.round,
    action:shot?"move":"sync",move:shot,
  });
  assert.equal(room.status,"playing");
  const first=request(1,move(room.position));
  race();
  const responses=await Promise.all([post(first,null),post(first,null)]);
  assert.equal(responses.filter(r=>r.position).length,1);
  room=await post(request(2));
  assert.equal(room.position.phase,"slide");
  for (let stage=1;stage<=16;stage++) {
    if (stage===2) {
      now=room.position.until;
      room=await post(request(2));
      assert.equal(room.position.spent,true);
    } else if (stage>2) {
      const p=room.position;
      const aim=stage===16?move(p,730,middle):move(p,240,70);
      room=await post(request(p.turn,aim));
    }
    assert.equal(room.position.stage,stage);
    assert.equal(room.position.phase,"slide");
    assert.equal(room.night.completed,0);
    now=room.position.until;
    if (stage<16) room=await post(request(1));
  }
  race();
  const final=await Promise.all([post(request(1)),post(request(8))]);
  assert.deepEqual(final[0].position,final[1].position);
  room=final[0];
  assert.equal(room.status,"ended");
  assert.equal(room.position.winner,8);
  assert.deepEqual(room.position.points,[0,0,0,0,0,0,0,4]);
  for (const {seat} of seats) {
    const synced=await post(request(seat));
    assert.deepEqual(synced.position,room.position);
    assert.equal(synced.night.completed,1);
    assert.equal(synced.night.members[seat-1].played,1);
    assert.equal(synced.night.members[seat-1].wins,seat===8?1:0);
  }
});
