import assert from "node:assert/strict";
import test from "node:test";
import { discMoves } from "../lib/discBot.js";
import { legalLines } from "../lib/lines.js";
import { rallyTick } from "../lib/rally.js";
import { mergeTick } from "../lib/merge.js";
import { command, fixture } from "./roomFixture.js";

const settings = {
  ladders: {count:2,bots:0}, checkers: {}, reversi: {}, lines: {}, hangman: {count:2}, quiz: {level:"hard"},
  angle: {level:"medium"}, rally: {speed:"turbo"}, merge: {target:1024},
};
const create = game => ({action:"create",requestId:crypto.randomUUID(),game,...settings[game]});
const joining = code => ({action:"join",code,requestId:crypto.randomUUID()});
const act = (room, player, action, move) => ({...command(room,action,move),token:player.token});

function checked(t) {
  const f = fixture(t);
  const select = f.sqlite.prepare("SELECT match_json FROM rooms WHERE code = ?");
  const stored = room => JSON.parse(select.get(room.code).match_json);
  async function post(request,status=200) {
    const data = await f.post(request,status);
    assert.doesNotMatch(JSON.stringify(data), /"(draws|deal|spots|match_json|guest_hash|host_hash|extraSeats|botAt)":/);
    if (data.error && !data.room) return data;
    const room = data.room ?? data;
    if (request.token) assert.equal(room.token, request.token);
    const p = room.position;
    if (p.game==="quiz" || p.game==="angle") {
      assert(!("seed" in p));
      assert(!("actual" in p));
      assert(!("correct" in p));
      assert(!p.question || (!("correct" in p.question) && !("explanation" in p.question)));
      if (p.moves.length%2===0) assert.equal(p.feedback,null);
      else assert.ok(p.feedback);
      if (p.game==="angle") assert.equal(p.history.length,Math.ceil(p.moves.length/2));
    }
    if (p.game==="hangman") {
      if (p.winner || p.draw) assert.match(p.answer,/^[A-Z]+$/);
      else assert.equal(p.answer,"");
    }
    return data;
  }
  return {post, race:f.race, stored, sqlite:f.sqlite};
}

test("Room creation rejects malformed choices and non-playable seats",async t=>{
  const {post}=checked(t);
  for (const [game,invalid] of [
    ["ladders",{count:4,bots:3}],["ladders",{count:2,bots:-1}],["ladders",{count:5}],
    ["hangman",{level:""}],["angle",{level:2}],["quiz",{level:"insane"}],
    ["rally",{speed:0}],["merge",{target:"512"}],["merge",{target:100}],
  ]) assert.equal((await post({...create(game),...invalid},400)).error,"invalid_request");
});

async function start(t, game) {
  const f = checked(t);
  const {post} = f;
  const request = create(game);
  const first = await post(request);
  assert.equal(first.status,"waiting");
  const retry = await post(request);
  assert.equal(retry.token,first.token);
  assert.equal(retry.code,first.code);
  const mismatch = {hangman:{count:3},ladders:{count:4},lines:{game:"quiz"},checkers:{game:"reversi"},reversi:{game:"checkers"},rally:{speed:"chill"},merge:{target:512}};
  await post({...request,...(mismatch[game]??{level:game==="quiz"?"easy":"hard"})},400);
  const join = joining(first.code);
  const b = await post(join);
  assert.equal((await post(join)).token,b.token);
  const a = await post(command(first));
  assert.equal(a.status,"playing");
  assert.deepEqual(a.position,b.position);
  assert.equal(a.seat,1);
  assert.equal(b.seat,2);
  assert.notEqual(a.token,b.token);
  assert.equal((await post(joining(a.code),409)).error,"full");
  return {...f,a,b};
}

async function replay({a,b,post,race},final) {
  assert.equal(final.status,"ended");
  assert.equal(final.scores.reduce((sum,n)=>sum+n),1);
  assert.equal(final.scores[final.position.winner ? final.position.winner-1 : 2],1);
  const votes = [a,b].map(player=>act(final,player,"rematch"));
  race();
  await Promise.all(votes.map(v=>post(v)));
  const next = await post(votes[0]);
  assert.equal(next.round,2);
  assert.equal(next.position.starter,2);
  assert.equal(next.status,"playing");
  for (const [k,v] of Object.entries(settings[a.game])) assert.equal(next.position[k]??next[k],v);
  assert.deepEqual(next.scores,final.scores);
  assert(!next.rematch.some(Boolean));
  assert.equal((await post({...command(next,"move",0),round:1},409)).error,"stale");
  if (next.game==="ladders") {
    const delayedRoll = {...act(next,b,"roll"),round:1};
    assert.equal((await post(delayedRoll,409)).error,"stale");
    assert.deepEqual((await post(command(a))).position.moves,[]);
  }
  const closed = await post(act(next,b,"leave"));
  assert.equal(closed.status,"closed");
  assert.equal((await post(command(a))).status,"closed");
}

function turn(p) {
  switch(p.game) {
    case "ladders": return ["roll"];
    case "checkers":
    case "reversi": return ["move",discMoves(p)[0]];
    case "lines": return ["move",legalLines(p)[0]];
    case "hangman": return ["move",p.phase==="setting"?{word:"Balloon"}:"BALON"[p.moves.length]];
    case "quiz": return ["move",p.feedback ? "next" : p.index%4];
    case "angle": return ["move",p.feedback ? "next" : 90];
  }
}

for (const game of ["ladders","lines","hangman","quiz","angle","checkers","reversi"]) {
  test(game+" · duplicate actions, opponents, complete game, simultaneous rematch and leave",async t=>{
    const f = await start(t,game);
    const {a,b,post,stored,race}=f;
    const raw = stored(a).position;
    if (game==="hangman") assert.equal(raw.phase,"setting");
    if (game==="quiz" || game==="angle") assert(Number.isInteger(raw.seed));
    if (game==="lines") assert.equal(raw.deal.length,3);
    assert.equal((await post(command(b,...turn(b.position)),409)).error,"not_your_turn");
    assert.equal((await post(command(a,"move",-2),409)).error,"invalid_move");
    if (game!=="ladders") assert.equal((await post(command(a,"roll"),409)).error,"invalid_move");
    const first = command(a,...turn(a.position));
    race();
    const two = await Promise.all([post(first,null),post(first,null)]);
    assert.equal(two.filter(x=>x.error==="stale").length,1);
    let room = await post(command(a));
    assert.equal(room.version,a.version+1);
    assert.equal(room.position.moves.length,game==="hangman"?0:1);
    assert.equal((await post(first,409)).error,"stale");
    let attempts = 0;
    while (room.status==="playing") {
      assert(++attempts<4000,"Game did not finish");
      const player=room.position.turn===1?a:b;
      room=await post(act(room,player,...turn(room.position)));
    }
    if (game==="ladders") assert.equal(room.position.squares[room.position.winner-1],100);
    if (game==="hangman") assert.equal(room.position.answer,"BALLOON");
    if (game==="angle" || game==="quiz") assert.equal(room.position.moves.length,19);
    await replay(f,room);
  });
}

function batch(run,step,max=32) {
  let current = run;
  let digits = "";
  while (!current.over && digits.length<max) {
    const digit = step===rallyTick ? 1 : [0,1,2,3].find(d=>mergeTick(current,d));
    current = step(current,digit);
    assert.ok(current);
    digits += digit;
  }
  return run.ticks+":"+digits;
}

for (const game of ["rally","merge"]) {
  test(game+" · independent, replayable runs tolerate concurrent uploads, reject impossible moves and record one draw",async t=>{
    const f=await start(t,game);
    const {a,b,post,race}=f;
    const step=game==="rally" ? rallyTick : mergeTick;
    assert.deepEqual(a.position.runs[0],b.position.runs[1]);
    for (const move of ["0:","1:0","0:7","0:"+"1".repeat(65),{score:1000}])
      assert.equal((await post(command(a,"move",move),409)).error,"invalid_move");
    const one=batch(a.position.runs[0],step,1);
    const requests=[a,b].map(player=>command(player,"move",one));
    race();
    await Promise.all(requests.map(r=>post(r)));
    assert.equal((await post(requests[0],409)).error,"invalid_move");
    let room=await post(command(b));
    assert.deepEqual(room.position.runs.map(r=>r.ticks),[1,1]);
    let uploads=0;
    while (room.status==="playing") {
      assert(++uploads<80);
      const digits=batch(room.position.runs[0],step);
      race();
      await Promise.all([a,b].map(player=>post(act(room,player,"move",digits))));
      room=await post(command(a));
      assert.deepEqual(room.position.runs[0],room.position.runs[1]);
    }
    assert.equal(room.position.draw,true);
    await replay(f,room);
  });
}

test("Four friends can roll and keep their original seats in Snakes & Ladders",async t=>{
  const {race,post}=checked(t);
  const a = await post({...create("ladders"),count:4});
  const b = await post(joining(a.code));
  race();
  const last = await Promise.all([post(joining(a.code)),post(joining(a.code))]);
  const people=[a,b,...last].sort((x,y)=>x.seat-y.seat);
  let room=await post(command(a));
  assert.equal(room.joined,4);
  assert.deepEqual(room.botSeats,[]);
  for (const who of people) {
    assert.equal(who.seat,room.position.turn);
    room=await post(act(room,who,"roll"));
    assert.equal(room.position.last.seat,who.seat);
  }
  assert.equal(room.position.turn,1);
});

test("Ladders can fill an open seat with a bot and concurrent syncs roll only once",async t=>{
  const {post,sqlite,race,stored}=checked(t);
  const a = await post({...create("ladders"),count:4,bots:1});
  const b = await post(joining(a.code));
  assert.equal((await post(command(b,"fill"),409)).error,"invalid_fill");
  let room = await post(act(b,a,"fill"));
  assert.deepEqual(room.botSeats,[3,4]);
  assert.equal((await post(joining(a.code),409)).error,"full");
  for (const player of [a,b]) room=await post(act(room,player,"roll"));
  assert.equal(room.position.turn,3);
  assert.equal((await post(command(a))).position.turn,3);
  assert.equal((await post(act(room,b,"roll"),409)).error,"not_your_turn");
  for (let i=3;i<=4;i++) {
    const now={...stored(a),botAt:Date.now()-5};
    sqlite.prepare("UPDATE rooms SET match_json=? WHERE code=?").run(JSON.stringify(now),a.code);
    race();
    const [one,two]=await Promise.all([post(command(a)),post(command(b))]);
    assert.deepEqual(one.position,two.position);
    assert.equal(one.position.moves.length,i);
    assert.equal(one.position.last.seat,i);
    room=one;
  }
  assert.equal(room.position.turn,1);
});
