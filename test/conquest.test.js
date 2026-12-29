import test from "node:test";
import assert from "node:assert/strict";
import { conquestChoices, conquestMap, gemCount, mapRadius, nextFrontier } from "../lib/conquestBoard.js";
import { createConquest, stepConquest, tickConquest, conquestView } from "../lib/conquest.js";
import { fixture } from "./roomFixture.js";

const settings={count:2,mode:"online",starter:1,level:"medium",botSeats:[],seconds:0,rounds:1};
const start=(options={},now=100)=>createConquest({...settings,...options},now);
const best=state=>conquestChoices(state).filter(Boolean).sort((a,b)=>b.gain-a.gain)[0];
const pick=(board,color=best(board).color)=>({kind:"pick",phase:board.phase,stage:board.stage,color});
const proceed=board=>({kind:"next",phase:board.phase,stage:board.stage});
const cell=(q,r)=>conquestMap(3).findIndex(n=>n.q===q&&n.r===r);

test("Conquest has symmetric hex neighbors, interior homes and a legal opening for each player",()=>{
  for(let count=2;count<=8;count++) {
    const radius=mapRadius(count);
    const map=conquestMap(radius);
    assert.equal(map.length,1+3*radius*(radius+1));
    for(const spot of map) {
      spot.neighbors.forEach((index,d)=>{
        if(index!==-1) assert.equal(map[index].neighbors[(d+3)%6],spot.index);
      });
    }
    for(const level of Object.keys(gemCount)) {
      const s=start({level,count});
      assert.equal(s.radius,radius);
      assert.equal(s.homes.length,count);
      assert.equal(new Set(s.homes).size,count);
      assert.equal(s.owners.filter(Boolean).length,count);
      s.homes.forEach((j,i)=>{
        assert.equal(s.owners[j],i+1);
        assert.ok(map[j].neighbors.every(k=>k>=0 && !s.owners[k]));
        const options=conquestChoices(s,i+1);
        assert.equal(options.length,gemCount[level]);
        assert.ok(options.some(Boolean));
      });
      assert.deepEqual(s.points,Array(count).fill(1));
    }
  }
  assert.throws(()=>start({count:1,mode:"solo"}));
  assert.throws(()=>start({count:9}));
  assert.throws(()=>start({count:5,mode:"local"}));
  assert.throws(()=>start({rounds:4}));
  assert.throws(()=>start({seconds:22}));
  assert.throws(()=>start({botSeats:[2]}));
});

test("one color reaches every matching border patch but never jumps a gap",()=>{
  const s=start();
  s.owners.fill(0);
  s.homes=[cell(-2,0),cell(2,0)];
  s.homes.forEach((j,i)=>s.owners[j]=i+1);
  s.gems.fill(4);
  const group=[cell(-1,0),cell(0,0),cell(-3,1),cell(-2,-1)];
  for(const i of [...group,cell(2,1)]) s.gems[i]=1;
  const options=conquestChoices(s);
  assert.equal(options[0],null);
  assert.deepEqual(new Set(options[1].tiles),new Set(group));
  assert.equal(options[1].gain,5);
  assert.ok(options[1].claimed.includes(cell(-3,0))); // The isolated corner also fills.
  const next=stepConquest(s,1,pick(s,1),200);
  assert.equal(next.owners[cell(2,1)],0);
  assert.equal(next.owners[s.homes[1]],2);
  assert.deepEqual(next.points,[6,1]);
  assert.deepEqual(next.last.claimed,options[1].claimed);
  assert.equal(stepConquest(s,1,pick(s,0),200),null);
});

test("closing off a pocket awards it immediately and can finish the board",()=>{
  const s=start();
  s.owners.fill(2);
  s.homes=[cell(-1,0),cell(2,0)];
  for(const j of conquestMap(3)[cell(0,0)].neighbors) s.owners[j]=1;
  s.owners[cell(0,0)]=0;
  s.owners[cell(1,0)]=0;
  s.gems.fill(1);
  s.gems[cell(0,0)]=2;
  s.points=[5,30];
  const choice=conquestChoices(s)[1];
  assert.deepEqual(choice.tiles,[cell(1,0)]);
  assert.equal(choice.gain,2);
  const next=stepConquest(s,1,pick(s,1),200);
  assert.equal(next.phase,"reveal");
  assert.deepEqual(next.points,[7,30]);
  assert.equal(next.winner,2);
  assert.equal(next.until,0);
  assert.equal(next.owners[cell(0,0)],1);
  assert.equal(stepConquest(next,1,proceed(next),300),null);
});

test("turn order reverses at both ends, rotates the opener and skips closed borders",()=>{
  const s=start({count:4,starter:2});
  const sequence=[];
  for(let i=0;i<10;i++) {
    sequence.push(s.turn);
    Object.assign(s,nextFrontier(s,s.owners));
  }
  assert.deepEqual(sequence,[2,3,4,1,1,4,3,2,2,3]);
  const onlyPair=s.owners.map(n=>n===2 || n===4 ? 0 : n);
  assert.equal(nextFrontier({...s,turn:3,direction:1},onlyPair).turn,1);
  assert.equal(nextFrontier(s,s.owners.map(n=>n||1)),null);
});

test("unauthorized, stale and malformed choices are inert, even on a double turn",()=>{
  const s=start({count:4,botSeats:[3]});
  const move=pick(s), original=structuredClone(s);
  for(const seat of [-1,0,1.5,2,3,4,5,"1",null,undefined]) {
    assert.equal(stepConquest(s,seat,move,200),null);
  }
  for(const input of [false,"",null,{},[],{...move,stage:0},{...move,phase:"reveal"},
    {...move,kind:"next"},...[0.5,-1,5,6,200,"2",null,undefined].map(color=>({...move,color}))]) {
    assert.equal(stepConquest(s,1,input,200),null);
  }
  const twice={...s,turn:4};
  const first=pick(twice);
  const next=stepConquest(twice,4,first,200);
  assert.equal(next.turn,4);
  assert.equal(stepConquest(next,4,first,300),null);
  assert.deepEqual(s,original);
  const publicBoard=conquestView({...s,privateDeck:"hidden"},0);
  assert.deepEqual(publicBoard,s);
  publicBoard.owners.fill(99);
  assert.deepEqual(s,original);
  assert.throws(()=>conquestView({...s,owners:[]},1));
});

test("a damaged save cannot restore a broken map, score, clock or last capture",()=>{
  const s=start({seconds:15});
  const next=stepConquest(s,s.turn,pick(s),200);
  const closedTurn=next.owners.map(n=>n || 1);
  for (const patch of [
    {points:[1,1]}, {board:0}, {stage:null}, {until:0}, {phase:"reveal"},
    {last:{...next.last,color:99}}, {last:{...next.last,claimed:[9999]}},
    {owners:closedTurn,points:[closedTurn.filter(n=>n===1).length,1]},
  ]) assert.throws(()=>conquestView({...next,...patch},1),RangeError);
  assert.deepEqual(conquestView(next,1),next);
});

test("timeouts choose a smallest legal gain, and bots alone move on their own clock",()=>{
  const s=start({seconds:15,mode:"solo",botSeats:[2]});
  const smallest=Math.min(...conquestChoices(s).filter(Boolean).map(c=>c.gain));
  assert.equal(s.until,15100);
  assert.equal(tickConquest(s,s.until-1),null);
  assert.equal(stepConquest(s,1,pick(s),s.until),null);
  const bot=tickConquest(s,s.until);
  assert.equal(bot.last.gain,smallest);
  assert.equal(bot.last.timedOut,true);
  assert.equal(bot.turn,2);
  assert.ok(bot.until>s.until && bot.until<s.until+15000);
  assert.equal(stepConquest(bot,2,pick(bot),s.until+1),null);
  assert.equal(tickConquest(bot,bot.until-1),null);
  const next=tickConquest(bot,bot.until);
  assert.equal(next.last.timedOut,false);
  assert.equal(next.last.gain,best(bot).gain);
  assert.equal(next.stage,s.stage+2);
  assert.equal(tickConquest(start(),Number.MAX_SAFE_INTEGER),null);
});

test("all board sizes, difficulty levels and bots with seat gaps finish with conserved scores",()=>{
  for(const level of ["easy","medium","hard"]) {
    for(let count=2;count<=8;count++) {
      const botSeats=count===2?[2]:[2,5,7].filter(i=>i<=count);
      let s=start({mode:count===2?"solo":count===4?"local":"online",count,level,botSeats,rounds:3});
      let now=100;
      const cells=s.owners.length;
      while (!s.winner && !s.draw) {
        assert.ok(s.stage<=3*cells+3);
        assert.deepEqual(conquestView(s,0),JSON.parse(JSON.stringify(s)));
        const previous=structuredClone(s);
        let next;
        if (s.phase==="reveal") {
          assert.ok(s.owners.every(Boolean));
          assert.equal(stepConquest(s,0,proceed(s),now),null);
          next=stepConquest(s,s.turn,proceed(s),now);
          assert.equal(next.board,s.board+1);
          assert.equal(next.turn,s.board%count+1);
          assert.deepEqual(next.points,s.points.map(n=>n+1));
        } else {
          if (botSeats.includes(s.turn)) {
            now=s.until;
            next=tickConquest(s,now);
          } else {
            next=stepConquest(s,s.turn,pick(s),now);
          }
          assert.ok(next.points[s.turn-1]>s.points[s.turn-1]);
          s.owners.forEach((n,i)=>{if(n) assert.equal(next.owners[i],n);});
        }
        assert.deepEqual(s,previous);
        assert.equal(next.stage,s.stage+1);
        assert.equal(next.points.reduce((a,b)=>a+b),cells*(next.board-1)+next.owners.filter(Boolean).length);
        s=next;
      }
      assert.equal(s.board,3);
      assert.ok(s.owners.every(Boolean));
      const leaders=s.points.filter(n=>n===Math.max(...s.points));
      assert.equal(s.winner,leaders.length===1?s.points.indexOf(leaders[0])+1:0);
      assert.equal(s.draw,leaders.length>1);
    }
  }
});

test("eight online seats complete a game on the same public board and record just one result",async t=>{
  const {post,race}=fixture(t);
  const owner=await post({action:"create",game:"conquest",count:8,bots:0,night:true});
  const seats=[owner];
  assert.equal(owner.status,"waiting");
  for(let i=1;i<8;i++) seats.push(await post({action:"join",code:owner.code}));
  let room=seats.at(-1);
  const message=(seat,state,action,move)=>({
    code:room.code,token:seats[seat-1].token,version:state.version,action,move,
    round:state.round,stage:state.night.stage,
  });
  assert.equal(room.status,"playing");
  const first=message(1,room,"move",pick(room.position));
  race();
  const responses=await Promise.all([post(first,null),post(first,null)]);
  assert.equal(responses.filter(r=>r.position).length,1);
  room=await post(message(2,room,"sync"));
  assert.equal(room.position.stage,2);
  while(room.status==="playing") {
    const s=room.position;
    room=await post(message(s.turn,room,"move",pick(s)));
  }
  assert.equal(room.status,"ended");
  assert.equal(room.night.completed,1);
  assert.equal(room.night.members.every(m=>m.played===1),true);
  for(let seat=1;seat<=8;seat++) {
    const final=await post(message(seat,room,"sync"));
    assert.deepEqual(final.position,room.position);
  }
});
