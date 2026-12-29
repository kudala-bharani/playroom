import assert from "node:assert/strict";
import test from "node:test";
import { createSketch, sketchView, stepSketch, tickSketch } from "../lib/sketch.js";
import { MAX_INK, MAX_STROKES, RUBBER, inkPatch, inkPoint, patchInk, readInk, validInk } from "../lib/sketchPad.js";
import { traceScore, sketches } from "../lib/sketchTrace.js";

const make = (options={})=>createSketch({
  mode:"online", count:3, botSeats:[], starter:1, level:"medium", seconds:60, rounds:1, ...options,
},1000);
const play = (p,seat,kind,options={},now=2000)=>stepSketch(p,seat,{
  page:p.page,rev:p.rev,attempt:p.attempts[seat-1],kind,...options,
},now);
const dot = inkPoint(120,356,0);
const draw = p=>play(p,p.artist,"ink",{from:0,data:dot});

test("Sketch Relay reveals only the current artist's card until the sheet ends",()=>{
  let p = make({count:4,starter:3});
  for (let i=0;i<=4;i++) {
    const v=sketchView(p,i);
    assert.equal(v.prompt,"");
    assert.equal(v.hint,"");
    assert.equal(v.category,"");
    assert.ok(!("deck" in v));
  }
  assert.equal(play(p,1,"start"),null);
  p=play(p,3,"start");
  const word=sketchView(p,3).prompt;
  assert.ok(word);
  assert.equal(play(p,1,"guess",{word}),null);
  assert.equal(play(p,2,"ink",{from:0,data:dot}),null);
  p=draw(p);
  for (const seat of [0,1,2,4]) {
    const v=sketchView({...p, secret:"bad"},seat);
    assert.equal(v.prompt,"");
    assert.equal(v.ink,dot);
    assert.equal(v.figure,-1);
    assert.ok(!("secret" in v || "deck" in v));
    assert.equal(v.hint,word.replace(/[a-z]/g,"_"));
    assert.match(v.category,/^[A-Z]/);
  }
  assert.equal(play(p,0,"guess",{word}),null);
  assert.equal(play(p,3,"guess",{word}),null);
  p=play(p,4,"guess",{word:word.toUpperCase()});
  assert.deepEqual(p.points,[0,0,2,3]);
  assert.equal(p.phase,"reveal");
  assert.equal(sketchView(p,0).prompt,word);
  assert.equal(play(p,3,"next"),null);
  p=play(p,4,"next");
  assert.equal(p.page,2);
  assert.equal(p.ink,"");
  assert.equal(p.artist,4);
  assert.equal(play(p,4,"start",{page:1}),null);
  p=play(p,4,"start");
  assert.notEqual(sketchView(p,4).prompt,word);
  assert.equal(play(p,4,"ink",{from:0,data:dot,page:1}),null);
});

test("Drawing and guessing use independent revisions and don't repeat on retry",()=>{
  let p=draw(play(make(),1,"start"));
  const first=JSON.stringify(p);
  const word=sketchView(p,1).prompt;
  const q=play(p,2,"guess",{word:"zzzzz"});
  assert.equal(play(q,2,"guess",{attempt:0,word}),null);
  assert.equal(play(q,3,"guess",{word:" "}),null);
  assert.equal(play(q,3,"guess",{word:"a".repeat(37)}),null);
  const edit=play(q,1,"ink",{rev:p.rev,from:dot.length,data:inkPoint(200,10)});
  assert.equal(edit.ink.length,dot.length+3);
  assert.equal(play(edit,1,"ink",{rev:p.rev,from:0,data:""}),null);
  assert.equal(play(edit,1,"done",{rev:p.rev}),null);
  assert.equal(play(edit,1,"swap"),null);
  const won=play(edit,2,"guess",{word});
  assert.deepEqual(won.points,[2,2,0]);
  assert.equal(play(won,2,"guess",{word}),null);
  assert.equal(JSON.stringify(p),first);
});

test("Private pass-and-play handoffs pause the clock and rotate bounded guesses",()=>{
  let p=play(make({mode:"local",count:3,starter:2,seconds:30}),2,"start");
  assert.equal(p.deadline,32000);
  assert.equal(tickSketch(p,31999),null);
  assert.equal(play(p,2,"done",{},32000),null);
  const word=sketchView(p,2).prompt;
  p=tickSketch(draw(p),32000);
  assert.equal(p.phase,"pass");
  assert.equal(p.deadline,0);
  assert.equal(tickSketch(p,1e9),null);
  assert.equal(sketchView(p,2).prompt,"");
  for (let i=0;i<6;i++) {
    const seat=i%2===0?3:1;
    assert.equal(p.turn,seat);
    assert.equal(play(p,seat,"guess",{word}),null);
    assert.equal(play(p,2,"ready"),null);
    p=play(p,seat,"ready",{},40000+i*50000);
    assert.equal(p.phase,"guess");
    assert.equal(p.deadline,70000+i*50000);
    assert.equal(play(p,4-seat,"guess",{word},p.deadline-1),null);
    if (i%3===0) p=tickSketch(p,p.deadline);
    else if (i%3===1) p=play(p,seat,"skip",{},p.deadline-1);
    else p=play(p,seat,"guess",{word:"zzzzz"},p.deadline-1);
  }
  assert.equal(p.phase,"reveal");
  assert.equal(sketchView(p,0).prompt,word);
  assert.deepEqual(p.attempts,[3,0,3]);
  assert.deepEqual(p.points,[0,0,0]);
});

test("An untimed game across three full rotations finishes cleanly and awards one winner",()=>{
  for (const level of ["easy","medium","hard"]) {
    let p=make({level,count:4,starter:4,seconds:0,rounds:3});
    const seen=new Set();
    for (let page=1;page<=12;page++) {
      p=play(p,p.turn,"start");
      assert.equal(p.deadline,0);
      assert.equal(tickSketch(p,1e14),null);
      seen.add(sketchView(p,p.artist).prompt);
      p=play(p,p.artist,"swap");
      assert.equal(play(p,p.artist,"swap"),null);
      const answer=sketchView(p,p.artist).prompt, v=sketchView(p,0);
      assert.equal(!!v.category,level!=="hard");
      assert.equal(v.hint.includes(answer[0]),level==="easy");
      seen.add(answer);
      p=draw(p);
      p=play(p,p.artist===2?3:2,"guess",{word:answer});
      if (page<12) p=play(p,p.turn,"next");
    }
    assert.equal(seen.size,24);
    assert.deepEqual(p.points,[6,33,15,6]);
    assert.equal(p.winner,2);
    assert.equal(play(p,1,"next"),null);
    assert.equal(tickSketch(p,1e14),null);
  }
});

test("Eight online players can swap every prompt through three cycles at every difficulty",()=>{
  assert.throws(()=>make({count:8,mode:"local"}),RangeError);
  for (const level of ["easy","medium","hard"]) {
    let p=make({count:8,starter:8,rounds:3,level,seconds:90});
    const seen=new Set();
    const turns=Array(8).fill(0);
    assert.equal(p.total,24);
    for (let page=1;page<=p.total;page++) {
      const artist=p.artist;
      turns[artist-1]++;
      assert.equal(p.page,page);
      assert.equal(p.turn,artist);
      p=play(p,artist,"start");
      for (const swap of [false,true]) {
        if (swap) p=play(p,artist,"swap");
        const word=sketchView(p,artist).prompt;
        assert.ok(word && !seen.has(word));
        seen.add(word);
        for (let seat=0;seat<=8;seat++) {
          if (seat===artist) continue;
          const v=sketchView(p,seat);
          assert.equal(v.prompt,"");
          assert.equal(v.category==="",level==="hard");
          assert.ok(!("deck" in v));
        }
      }
      assert.equal(play(p,artist,"swap"),null);
      p=draw(p);
      const solver=artist===8?1:8;
      for(let seat=1;seat<=8;seat++) {
        if (seat===artist) continue;
        p=play(p,seat,"guess",{word:"zzzzz"});
        assert.equal(p.phase,"draw");
      }
      const answer=sketchView(p,artist).prompt;
      p=play(p,solver,"guess",{word:answer});
      assert.equal(p.solvedBy,solver);
      assert.equal(sketchView(p,0).prompt,answer);
      if (page<p.total) p=play(p,p.turn,"next");
    }
    assert.equal(seen.size,48);
    assert.deepEqual(turns,Array(8).fill(3));
    assert.deepEqual(p.points,[12,6,6,6,6,6,6,48]);
    assert.equal(p.winner,8);
    assert.equal(p.turn,0);
  }
});

test("A lone local guesser gets another attempt without passing the device back",()=>{
  let p=draw(play(make({mode:"local",count:2,seconds:30}),1,"start"));
  const word=sketchView(p,1).prompt;
  p=play(play(p,1,"done"),2,"ready");
  assert.equal(p.phase,"guess");
  p=play(p,2,"guess",{word:"zzzz"},10000);
  assert.equal(p.phase,"guess");
  assert.equal(p.deadline,40000);
  p=tickSketch(p,p.deadline);
  assert.equal(p.phase,"guess");
  assert.equal(p.attempts[1],2);
  p=play(p,2,"guess",{word},50000);
  assert.equal(p.phase,"reveal");
  assert.deepEqual(p.points,[2,2]);
});

test("Guesses accept regional names and natural plural forms",()=>{
  const p=draw(play(make({level:"easy"}),1,"start"));
  for (const [prompt,word] of [["mouse","Mice"],["leaf","leaves"],["rabbit","bunnies"],["apple","apples"]]) {
    let sheet;
    for (let i=0;i<50;i++) {
      const candidate={...p,deck:[i]};
      const answer=sketchView(candidate,1).prompt;
      if (answer===prompt) {
        sheet=candidate;
        break;
      }
    }
    assert.ok(sheet);
    assert.equal(play(sheet,2,"guess",{word:prompt+"es"}).solvedBy,0);
    assert.equal(play(sheet,2,"guess",{word}).solvedBy,2);
  }
});

test("Local restoration rejects a broken drawing or missing prompt before rendering",()=>{
  const p=draw(play(make({mode:"local"}),1,"start"));
  assert.equal(sketchView(JSON.parse(JSON.stringify(p)),1).ink,dot);
  for (const overrides of [{ink:".A"},{deck:[]},{deck:[-1,...p.deck.slice(1)]},{attempts:[]},{phase:"bogus"}])
    assert.throws(()=>sketchView({...p,...overrides},1),RangeError);
});

test("An online timer expires without a winner, no move can extend the deadline",()=>{
  let p=make({count:2});
  for (let i=1;i<=2;i++) {
    p=play(p,p.turn,"start");
    p=draw(p);
    assert.equal(play(p,3-p.artist,"guess",{word:sketchView(p,p.artist).prompt},p.deadline),null);
    p=tickSketch(p,p.deadline);
    assert.equal(p.phase,"reveal");
    if (i<2) p=play(p,p.turn,"next");
  }
  assert.equal(p.draw,true);
  assert.equal(p.winner,0);
});

test("Compact ink batches round-trip across stroke splits, erase and undo",()=>{
  let draft="";
  for (let i=0;i<1100;i++) draft+=inkPoint(i%640,i%400,i%77===0?i%(RUBBER+1):undefined);
  assert.ok(validInk(draft));
  let ack="";
  for (const next of [draft,draft.slice(0,draft.lastIndexOf("."))+dot,dot,""]) {
    for (let n=0;n<10 && ack!==next;n++) {
      const {from,data}=inkPatch(ack,next);
      assert.ok(JSON.stringify({kind:"ink",page:12,rev:10000,from,data}).length<750);
      ack=patchInk(ack,from,data);
      assert.ok(validInk(ack));
    }
    assert.equal(ack,next);
  }
  assert.deepEqual(readInk(inkPoint(-1,502,0)+inkPoint(777,0))[0].path,[[0,399],[639,0]]);
  for (const bad of ["aaa", ".AA", ".ZAAA", ".A___", ".@ABC", ".AAA.", ".ABC!", ".AAAA.", null, []])
    assert.equal(validInk(bad),false);
  assert.equal(validInk(dot.repeat(MAX_STROKES+1)),false);
  assert.equal(validInk(dot+"AAA".repeat(Math.ceil(MAX_INK/3))),false);
  assert.equal(patchInk(dot,1,""),null);
  assert.equal(patchInk(dot,0,"AAA".repeat(201)),null);
  assert.equal(patchInk(dot,0,{}),null);
  assert.equal(patchInk(dot,0,dot),null);
});

function trace(figure) {
  return sketches[figure].guide.map(path=>path.map(([x,y],i)=>inkPoint(x,y,i===0?0:undefined)).join("")).join("");
}
test("Solo tracing scores visible precision and coverage on every illustrated guide",()=>{
  for (let i=0;i<sketches.length;i++) {
    const mark=trace(i);
    assert.ok(validInk(mark));
    assert.equal(traceScore(i,mark,"hard").score,100);
    assert.equal(traceScore(i,"","easy").score,0);
    assert.equal(traceScore(i,mark.replace(/\.A/g,".Y"),"easy").score,0);
    const off=inkPoint(10,10,0)+inkPoint(610,10);
    assert.equal(traceScore(i,off,"easy").score,0);
    assert.ok(traceScore(i,mark+off,"hard").score<100);
  }
  let p=make({mode:"solo",count:1,rounds:3});
  for (let n=1;n<=3;n++) {
    p=play(p,1,"start");
    const sheet=trace(sketchView(p,1).figure);
    while (p.ink!==sheet) p=play(p,1,"ink",inkPatch(p.ink,sheet));
    p=play(p,1,"done");
    assert.equal(p.points[0],100*n);
    if (n<3) p=play(p,1,"next");
  }
  assert.equal(p.winner,1);
});
