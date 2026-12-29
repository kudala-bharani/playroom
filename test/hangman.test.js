import assert from "node:assert/strict";
import test from "node:test";
import { createHangman, hangmanView, restoreHangman, stepHangman } from "../lib/hangman.js";
import { HANGMAN_TOPICS } from "../lib/hangmanWords.js";

const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const copy=x=>JSON.parse(JSON.stringify(x));
const wrong=state=>[...alphabet].filter(c=>!state.answer.includes(c)).slice(0,6);

test("Hangman has 720 unique, reachable words with balanced topic and difficulty banks",()=>{
  const seen=new Set();
  const topics=Object.entries(HANGMAN_TOPICS);
  assert.equal(topics.length,20);
  for(const [category,wordList] of topics){
    const words=wordList.split(" ");
    assert.equal(words.length,36);
    for(const word of words){
      assert.match(word,/^[A-Z]{4,10}$/);
      assert.ok(!seen.has(word),category+" repeats "+word);
      seen.add(word);
    }
    assert.equal(words.filter(w=>w.length<6).length,12);
    assert.equal(words.filter(w=>w.length>=6&&w.length<8).length,12);
    assert.equal(words.filter(w=>w.length>=8).length,12);
  }
  for(const level of ["easy","medium","hard"])for(let i=0;i<240;i++){
    const random=()=>(i+.5)/240;
    const state=createHangman(level,1,true,null,random);
    assert.ok(seen.delete(state.answer),state.answer);
    assert.notEqual(createHangman(level,1,true,state,random).answer,state.answer);
    assert.equal(hangmanView(state).answer,"");
    assert.equal(hangmanView(state).letters,"_".repeat(state.answer.length));
    const letters=[...new Set(state.answer)];
    let next=state;
    for(const c of letters){
      assert.equal(hangmanView(next).answer,"");
      assert.equal(next.turn,1);
      next=stepHangman(next,c);
      assert.deepEqual(restoreHangman(copy(next)),next);
    }
    assert.equal(hangmanView(next).answer,state.answer);
    assert.equal(next.letters,state.answer);
    assert.equal(next.winner,1);
    assert.equal(next.misses,0);
    assert.deepEqual(next.points,[state.answer.length+3,0]);
    assert.equal(stepHangman(next,wrong(state)[0]),null);
  }
  assert.equal(seen.size,0);
});

test("Hangman gives one point per occurrence, switches on every guess and awards the finish bonus",()=>{
  const state=createHangman("easy",2,false,null,()=>5.5/240);
  assert.equal(state.answer,"MOOSE");
  const pair=stepHangman(state,"O");
  assert.equal(pair.letters,"_OO__");
  assert.deepEqual(pair.points,[0,2]);
  assert.equal(pair.turn,1);
  assert.equal(stepHangman(pair,"O"),null);
  assert.equal(stepHangman(pair,"o"),null);
  const miss=stepHangman(pair,"Q");
  assert.equal(miss.turn,2);
  assert.equal(miss.misses,1);
  const end=[..."MSE"].reduce(stepHangman,miss);
  assert.equal(end.winner,2);
  assert.deepEqual(end.points,[1,7]);
  assert.equal(state.letters,"_____");
  assert.ok(Object.isFrozen(end.points)&&Object.isFrozen(end.moves));
});

test("Hangman reveals on the sixth miss, including tied and point-winning duels",()=>{
  for(const [solo,hit] of [[true,false],[true,true],[false,false],[false,true]]){
    const state=createHangman("medium",1,solo);
    let next=hit ? stepHangman(state,state.answer[0]) : state;
    for(const [i,c] of wrong(state).entries()){
      assert.equal(hangmanView(next).answer,"");
      next=stepHangman(next,c);
      assert.equal(next.misses,i+1);
    }
    assert.equal(next.winner,!solo&&hit?1:0);
    assert.equal(next.draw,solo||!hit);
    assert.equal(hangmanView(next).answer,state.answer);
    assert.equal(stepHangman(next,"A"),null);
    assert.deepEqual(restoreHangman(copy(next)),next);
  }
});

test("Hangman rejects invalid input, guessed answers, replay edits and out-of-bank saves",()=>{
  assert.throws(()=>createHangman("medium",2,true));
  const state=createHangman("medium",1,true);
  for (const raw of ["", "AB", "a", "é", "  ", "A\n", "!", {}, null, 1, true]) assert.equal(stepHangman(state,raw),null);
  assert.equal(stepHangman(hangmanView(state),"A"),null);
  for(const raw of [null,0,{},[],state.moves,hangmanView(state),{...state,answer:"RANDOM"},
    {...state,level:"hard"},{...state,category:"unknown"},{...state,letters:state.answer},{...state,misses:1},
    {...state,points:[4,0]},{...state,points:[0,0,0]},{...state,turn:2},{...state,winner:1},{...state,draw:true},
    {...state,moves:["A","A"]},{...state,moves:Array(20).fill("Z")}])assert.equal(restoreHangman(raw),null);
});
