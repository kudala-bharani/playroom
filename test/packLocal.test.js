import assert from "node:assert/strict";
import test from "node:test";
import { packAddress, parsePackAddress } from "../lib/launch.ts";
import { discMoves } from "../lib/discBot.js";
import { legalLines } from "../lib/lines.js";
import { advanceBot, loadRound, localBots, newRound, playRound, publicBoard } from "../lib/packLocal.ts";

const from = query => parsePackAddress(new URLSearchParams(query));
const modes = ["local","solo"];
const levels = ["easy","medium","hard"];
const setups = modes.flatMap(mode=>[
  ...levels.flatMap(level=>["quiz","angle"].map(game=>({mode,game,level}))),
  ...(mode==="solo" ? levels.map(level=>({mode,game:"hangman",level})) : [2,3,4].map(count=>({mode,game:"hangman",count}))),
  ...[2,3,4].flatMap(count=>(mode==="solo" ? [count-1] : Array.from({length:count-1},(_,i)=>i))
    .map(bots=>({mode,game:"ladders",count,bots}))),
  ...(mode==="solo" ? levels : ["medium"]).flatMap(difficulty=>(mode==="solo"?[1,2]:[1])
    .flatMap(first=>["lines","checkers","reversi"].map(game=>({mode,game,first,difficulty})))),
  ...[512,1024,2048].map(target=>({mode,game:"merge",target})),
  ...["chill","classic","turbo"].map(speed=>({mode,game:"rally",speed})),
]).map(settings=>({...settings,resume:true}));

test("Every supported local setup survives a refresh without exposing a puzzle or a move in its URL",()=>{
  for (const options of setups) {
    const url=packAddress(options);
    assert.doesNotMatch(url,/answer|move|solution|token|seed|score/);
    assert.deepEqual(from(url),options);
  }
  for (const url of [
    "game=ladders&mode=solo&bots=0", "game=ladders&mode=local&players=4&bots=3",
    "game=ladders&mode=solo&players=06", "game=lines&mode=solo&first=2.5",
    "game=lines&mode=local&first=3", "game=quiz&mode=online", "game=hangman&mode=solo&level=",
    "game=hangman&mode=local&players=1", "game=hangman&mode=local&players=5", "game=hangman&mode=local&players=3.3",
    "game=angle&mode=local&level=expert", "game=rally&mode=solo&speed=0",
    "game=merge&mode=solo&target=2e3", "game=merge&mode=solo&target=0512", "game=merge&mode=local&target=32",
    "game=something&mode=local", "game=lines", "game=&mode=solo", "",
  ]) assert.equal(from(url),null,url);
  assert.equal(from("game=rally&mode=solo").speed,"classic");
  assert.equal(from("game=merge&mode=solo").target,2048);
  assert.equal(from("game=ladders&mode=solo&players=4").bots,3);
  assert.equal(from("game=lines&mode=solo").first,1);
});

function humanMove(p) {
  switch(p.game) {
    case "ladders": return "roll";
    case "checkers":
    case "reversi": return discMoves(p)[0];
    case "lines": return legalLines(p)[0];
    case "hangman": return p.phase==="setting" ? {word:"BALLOON"} : [...(p.answer??"BALLOON")].find(x=>!p.moves.includes(x));
    case "angle": return p.moves.length%2===0?45:"next";
    case "quiz": return p.moves.length%2===0?2:"next";
  }
}

for (const game of ["angle","hangman","quiz","lines","ladders","checkers","reversi"]) {
  test(game+" · restore every lineup, level and score, rotate the starter and refuse wrong-seat moves",()=>{
    for (const o of setups.filter(s=>s.game===game)) {
      const first = newRound(o);
      const bots=localBots(o);
      const initialStarter=o.first??1;
      const keepsScore=game==="ladders" || "first" in o || o.mode==="local";
      assert.equal(first.position.turn,initialStarter);
      assert.equal(bots.length,o.bots??Number("first" in o && o.mode==="solo"));
      assert.deepEqual(loadRound(o,JSON.stringify(first)),first);
      assert.equal(playRound(first,-10),first);
      const reset=newRound(o,first);
      assert.notEqual(reset.id,first.id);
      assert.deepEqual(reset.scores,first.scores);
      assert.equal(reset.round,first.round);
      let match=reset;
      let steps=0;
      while (!match.position.winner && !match.position.draw) {
        assert(++steps<3000);
        const {position:p}=match;
        if (game==="hangman") assert.equal(publicBoard(p).answer,"");
        if (game==="quiz" || game==="angle") assert(!("seed" in publicBoard(p)));
        if (game==="lines") assert(!("deal" in publicBoard(p)));
        const auto=bots.includes(p.turn);
        const choice=humanMove(p);
        assert.equal(playRound(match,choice,!auto),match);
        if (!auto) assert.equal(advanceBot(match),match);
        const asyncBot=game==="checkers" || game==="reversi";
        const next=auto && !asyncBot ? advanceBot(match) : playRound(match,choice,auto);
        assert.notEqual(next,match);
        if (steps===1 || steps%20===0) assert.deepEqual(loadRound(o,JSON.stringify(next)),next);
        match=next;
      }
      const {position:p}=match;
      assert.equal(playRound(match,0),match);
      assert.equal(advanceBot(match),match);
      assert.equal(match.scores.reduce((a,b)=>a+b,0),game==="hangman" && o.mode==="local" ? o.count-1 : Number(keepsScore));
      if (keepsScore) assert.equal(match.scores[p.winner ? p.winner-1 : 2],1);
      assert.deepEqual(loadRound(o,JSON.stringify(match)),match);
      if (game==="hangman") assert.equal(publicBoard(p).answer,p.answer??"BALLOON");
      const second=newRound(o,match);
      assert.equal(second.round,2);
      assert.equal(second.position.starter,keepsScore ? initialStarter%(o.count??2)+1 : 1);
      assert.deepEqual(second.scores,match.scores);
      assert.equal(second.position.moves.length,0);
      assert.deepEqual(loadRound(o,JSON.stringify(second)),second);
    }
  });

  test(game+" · never resurrect a corrupt round or a puzzle from a different setup",()=>{
    const options=from("game="+game+"&mode=solo");
    const state=newRound(options);
    const raw=JSON.stringify(state);
    assert.equal(loadRound({...options,mode:"local"},raw),null);
    const changed = game==="ladders" ? {count:3,bots:2} : "difficulty" in options ? {difficulty:"easy"} : {level:"easy"};
    assert.equal(loadRound({...options,...changed},raw),null);
    const tweaks=[
      {id:"<b>!"}, {scores:[]}, {scores:state.scores.map(()=>1)}, {round:0},
      {round:2.6}, {options:{...options,...changed}}, {position:{...state.position,turn:2}},
      {position:{...state.position,moves:[-100]}}, {position:{...state.position,winner:2}},
      {position:{...state.position,game:"vault"}},
    ];
    for (const diff of tweaks) assert.equal(loadRound(options,JSON.stringify({...state,...diff})),null);
    for (const invalid of [null,"","null","[1]","{"]) assert.equal(loadRound(options,invalid),null);
  });
}
