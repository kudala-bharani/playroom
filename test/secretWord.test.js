import assert from "node:assert/strict";
import test from "node:test";
import { createHangman } from "../lib/hangman.js";
import { loadRound, newRound, playRound } from "../lib/packLocal.ts";
import { createSecretWord, stepSecretWord, secretView, secretWinners, restoreSecretWord, wordProblem } from "../lib/secretWord.js";
import { command, fixture } from "./roomFixture.js";

const submission = {word:"  BaLLooN  ",clue:" Party decoration "};
const masks = ["_______","____OO_","____OO_","__LLOO_","B_LLOO_","BALLOO_","BALLOON"];
const call = (room, player, move) => ({...command(room,"move",move),token:player.token});
function hidden(result) {
  const {position:p} = result.room ?? result;
  assert.equal(p.answer,"");
  assert.doesNotMatch(JSON.stringify(result),/balloon|"(spots|word|secret|solution)":/i);
  assert.ok(p.moves.every(letter => typeof letter==="string" && /^[A-Z]$/.test(letter)));
}

test("Only a valid private submission may start the guessing phase",()=>{
  for (const seats of [[1],[5],[2,0],[3,4],[3,1.5],[2.1,1]]) assert.throws(()=>createSecretWord(...seats));
  const p = createSecretWord();
  for (const invalid of [undefined,1,null,"","S",[],{}, {word:null}, {word:4},{word:"  "},
    {word:"UP DOWN"}, {word:"café"}, {word:"1"}, {word:"A".repeat(21)}, {word:"<img>"},
    {word:"HEY",clue:null},{word:"HEY",clue:12}, {word:"HEY",clue:"X".repeat(29)},
    {word:"HEY",clue:"line\nbreak"}, {word:"hey",clue:"H e y!"}, {word:"hey",clue:"guess Hey"}])
    assert.equal(stepSecretWord(p,invalid),null);
  assert.equal(wordProblem(" dog ","Animal"),"");
  const q = stepSecretWord(p,submission);
  assert.equal(q.phase,"guessing");
  assert.equal(q.category,"Party decoration");
  assert.equal(q.letters,masks[0]);
  assert.deepEqual(q.moves,[]);
  assert.doesNotMatch(JSON.stringify(q),/balloon/i);
  assert.equal(stepSecretWord(q,submission),null);
  for (const invalid of [1,null,"o","🐱","OO","",[],{guess:"O"}]) assert.equal(stepSecretWord(q,invalid),null);
  assert.deepEqual(restoreSecretWord(JSON.parse(JSON.stringify(q))),q);
  const hit = stepSecretWord(q,"O");
  assert.equal(stepSecretWord(hit,"O"),null);
  assert.equal(hit.turn,2);
  assert.equal(hit.letters,masks[1]);
  const long=stepSecretWord(p,{word:"A"+"B".repeat(18)+"Z",clue:"C".repeat(28)});
  const tail=stepSecretWord(long,"Z");
  assert.equal(tail.letters,"_".repeat(19)+"Z");
  assert.deepEqual(restoreSecretWord(tail),tail);
  assert.equal(secretView(stepSecretWord(stepSecretWord(p,{word:"Q"}),"Q")).answer,"Q");
});

test("A refresh replays the locked word and guesses, rejecting inconsistent saves",()=>{
  const p=stepSecretWord(stepSecretWord(createSecretWord(4,3),submission),"L");
  for (const change of [
    {turn:3},{starter:4},{phase:"setting"},{phase:"finished"},{letters:"BALLOON"},{misses:1},
    {moves:["L","L"]},{moves:["L",submission]},{spots:[]},{spots:p.spots.map(()=>0)},
    {spots:p.spots.map((v,i)=>i===0?1<<20:v)},{spots:p.spots.map((v,i)=>i===0?7:v)},
    {category:"balloon"},{winner:1},{draw:true},{count:6},{count:2},
  ]) assert.equal(restoreSecretWord({...p,...change}),null);
  assert.equal(restoreSecretWord(secretView(p)),null);
  assert.equal(restoreSecretWord(null),null);
});

for (const count of [2,3,4]) {
  test(count+" local players · rotate every seat, replay all guesses and count team wins only once",()=>{
    const options={game:"hangman",mode:"local",resume:true,count};
    let state = newRound(options);
    const scores = Array(count).fill(0);
    for(let r=0;r<3*count;r++) {
      const setter = r%count+1;
      assert.equal(state.position.phase,"setting");
      assert.equal(state.position.turn,setter);
      assert.equal(state.position.starter,setter);
      assert.equal(playRound(state,"A"),state);
      assert.deepEqual(loadRound(options,JSON.stringify(state)),state);
      state = playRound(state,submission);
      assert.equal(loadRound({...options,count:count===2?3:2},JSON.stringify(state)),null);
      assert.equal(playRound(state,{word:"change"}),state);
      const win = r%3!==1;
      let guesser = setter%count+1;
      for(const [index,letter] of [...(win?"OZLBAN":"CXDFGY")].entries()) {
        const p=state.position;
        assert.equal(p.turn,guesser);
        assert.notEqual(p.turn,setter);
        assert.deepEqual(secretWinners(p),[]);
        assert.deepEqual(state.scores,scores);
        hidden({position:secretView(p)});
        state = playRound(state,letter);
        assert.equal(playRound(state,letter),state);
        assert.deepEqual(loadRound(options,JSON.stringify(state)),state);
        if (win) assert.equal(state.position.letters,masks[index+1]);
        guesser=guesser%count+1;
        if(guesser===setter)guesser=guesser%count+1;
      }
      assert.equal(secretView(state.position).answer,"BALLOON");
      assert.equal(state.position.phase,"finished");
      assert.equal(state.position.misses,win?1:6);
      const winners = scores.map((_,i)=>i+1).filter(s=>win?s!==setter:s===setter);
      assert.deepEqual(secretWinners(state.position),winners);
      winners.forEach(s=>scores[s-1]++);
      assert.deepEqual(state.scores,scores);
      assert.equal(playRound(state,"J"),state);
      assert.equal(loadRound(options,JSON.stringify({...state,scores:Array(count).fill(0)})),null);
      state=newRound(options,state);
      assert.equal(state.round,r+2);
      assert.deepEqual(state.scores,scores);
      assert.deepEqual(state.position.spots,[]);
      assert.equal(state.position.category,"");
    }
  });

  test(count+" online players · private choices, role enforcement, failed guesses, simultaneous moves and rematches",async t=>{
    const {post,race}=fixture(t);
    const create={action:"create",game:"hangman",count,requestId:crypto.randomUUID()};
    const host=await post(create);
    const seats=[host];
    assert.equal(host.status,"waiting");
    assert.equal((await post(command(host,"move",submission),409)).error,"waiting");
    for(let i=1;i<count;i++){
      const current=await post(command(host));
      assert.equal((await post(command(current,"fill"),409)).error,"invalid_fill");
      seats.push(await post({action:"join",code:host.code,requestId:crypto.randomUUID()}));
    }
    let room=await post(command(host));
    assert.equal(room.status,"playing");
    assert.deepEqual(room.botSeats,[]);
    const scores=seats.map(()=>0);
    for(let r=0;r<=count;r++){
      const starter=r%count;
      const setter=seats[starter];
      const first=seats[(starter+1)%count];
      assert.equal(room.position.starter,setter.seat);
      assert.equal(room.position.phase,"setting");
      assert.equal(room.position.category,"");
      assert.equal(room.position.letters,"");
      assert.equal(room.round,r+1);
      hidden(room);
      assert.equal((await post(call(room,first,submission),409)).error,"not_your_turn");
      assert.equal((await post(call(room,setter,"A"),409)).error,"invalid_move");
      assert.equal((await post(call(room,setter,{word:"cat",clue:"Cat"}),409)).error,"invalid_move");
      const lock=call(room,setter,submission);
      room=await post(lock);
      hidden(room);
      hidden(await post(create));
      hidden(await post(lock,409));
      assert.equal(room.position.turn,first.seat);
      assert.equal(room.position.category,"Party decoration");
      assert.equal(room.position.letters,masks[0]);
      assert.equal((await post(call(room,first,submission),409)).error,"invalid_move");
      const refused=await post(call(room,setter,"O"),409);
      hidden(refused);
      assert.equal(refused.error,"not_your_turn");
      let i=0;
      const solved=r%2===0;
      for (const letter of solved?"OZLBAN":"CXDFGY") {
        const guesser=seats[room.position.turn-1];
        assert.notEqual(guesser.seat,setter.seat);
        for(const seat of seats) {
          const sync=await post(command(seat));
          hidden(sync);
          assert.equal(sync.version,room.version);
          assert.deepEqual(sync.position,room.position);
        }
        const move=call(room,guesser,letter);
        race();
        const reports=await Promise.all([post(move,null),post(move,null)]);
        const duplicate=reports.find(x=>x.error);
        assert.equal(duplicate.error,"stale");
        room=reports.find(x=>!x.error);
        assert.deepEqual(duplicate.room.position,room.position);
        assert.equal(room.position.moves.length,++i);
        if(solved)assert.equal(room.position.letters,masks[i]);
        if(i<6) {
          hidden(duplicate);
          const again=call(room,seats[room.position.turn-1],letter);
          assert.equal((await post(again,409)).error,"invalid_move");
        }
      }
      assert.equal(room.status,"ended");
      assert.equal(room.position.answer,"BALLOON");
      scores.forEach((_,idx)=>{if(solved?idx!==starter:idx===starter)scores[idx]++;});
      assert.deepEqual(room.scores,scores);
      const votes=seats.map(s=>({...command(room,"rematch"),token:s.token}));
      for(const vote of votes)room=await post(vote);
      assert.equal(room.status,"playing");
      assert.deepEqual(room.scores,scores);
      assert.equal((await post(votes[0])).round,room.round);
      hidden(await post(lock,409));
    }
  });
}

test("New Hangman rooms require two to four human seats and let waiting guests be replaced",async t=>{
  const {post,join}=fixture(t);
  for(const opts of [{count:1},{count:5},{count:2.5},{count:"2"},{count:4,bots:1},{count:3,bots:null}])
    await post({action:"create",game:"hangman",...opts},400);
  const host=await post({action:"create",game:"hangman",count:3});
  const guest=await join(host.code);
  await post(command(guest,"leave"));
  assert.equal((await post(command(host))).joined,1);
  assert.equal((await join(host.code)).seat,2);
  assert.equal((await join(host.code)).seat,3);
  const restored=await post(command(host));
  assert.equal(restored.status,"playing");
  const locked=await post(command(restored,"move",submission));
  const closed=await post({...command(locked,"leave"),token:host.token});
  hidden(closed);
  assert.equal(closed.status,"closed");
});

test("An existing computer-picked duel can finish, then switches to secret words on replay",async t=>{
  const {post,create,join,sqlite}=fixture(t);
  const host=await create("hangman");
  const guest=await join(host.code);
  const original=createHangman("easy",1,false);
  const legacy={position:original,round:1,scores:[0,0,0],rematch:[false,false],left:0};
  sqlite.prepare("UPDATE rooms SET match_json=? WHERE code=?").run(JSON.stringify(legacy),host.code);
  let room=await post(command(host));
  assert.equal(room.position.answer,"");
  for (const c of new Set(original.answer)) room=await post(call(room,room.position.turn===1?host:guest,c));
  assert.equal(room.position.answer,original.answer);
  room=await post({...command(room,"rematch"),token:host.token});
  room=await post({...command(room,"rematch"),token:guest.token});
  assert.equal(room.position.phase,"setting");
  assert.equal(room.position.starter,2);
  assert.equal(room.scores.length,2);
  hidden(await post(call(room,guest,submission)));
});
