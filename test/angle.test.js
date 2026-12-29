import assert from "node:assert/strict";
import test from "node:test";
import { anglePoints, angleSheet, angleView, createAngle, restoreAngle, stepAngle } from "../lib/angle.js";

const levels=["easy","medium","hard"];
const copy=x=>JSON.parse(JSON.stringify(x));
const zero=()=>0;

test("Angle Quest draws five different bands per seat and accurately renders even reflex angles",()=>{
  for(const [d,level] of levels.entries()){
    const targets=new Set();
    const rotations=new Set();
    for(let n=0;n<256;n++){
      const state=createAngle(level,1,false,null,()=>n/256);
      const sheet=angleSheet(state);
      assert.equal(sheet.length,10);
      assert.equal(new Set(sheet.map(q=>q.actual)).size,10);
      const bands=[new Set(),new Set()];
      let position=state;
      for(const [i,{actual,rotation}] of sheet.entries()){
        targets.add(actual);
        rotations.add(rotation);
        const count=[18,171,341][d], step=d?1:10;
        const index=(actual-10)/step;
        assert.ok(Number.isInteger(index)&&index>=0&&index<count);
        bands[i%2].add(Math.ceil((index+1)*5/count)-1);
        const view=angleView(position);
        assert.equal(view.total,10);
        assert.equal(view.index,i);
        assert.equal(view.turn,1+i%2);
        assert.equal(view.reflex,actual>180);
        assert.equal(view.rotation,rotation);
        assert.equal(view.feedback,null);
        assert.equal(view.history.length,i);
        assert.ok(!("seed" in view)&&!("actual" in view));
        const [x,y]=copy(view.end);
        const read=Math.round(Math.atan2(-y,x)*180/Math.PI);
        assert.equal((360+read)%360,actual);
        if(!d) {
          const guestGuess=(360+read)%360-10;
          assert.ok(guestGuess>=0&&guestGuess<=170);
          assert.equal(anglePoints(guestGuess,actual),80);
        }
        position=stepAngle(position,actual);
        assert.deepEqual(angleView(position).feedback,{actual,guess:actual,earned:100});
        if (i<9)position=stepAngle(position,"next");
      }
      assert.ok(bands.every(s=>s.size===5));
      assert.deepEqual(position.points,[500,500]);
      assert.ok(position.draw);
    }
    assert.equal(rotations.size,d===2?24:1);
    assert.ok(targets.size>=[18,168,332][d]);
  }
});

test("Estimates are locked until the next player advances and score two points per degree off",()=>{
  assert.equal(anglePoints(84,84),100);
  assert.equal(anglePoints(88,84),92);
  assert.equal(anglePoints(76,84),84);
  assert.equal(anglePoints(131,80),0);
  let state=createAngle("medium",2,false,null,zero);
  const sheet=angleSheet(state);
  for(const [i,{actual}] of sheet.entries()){
    const turn=2-i%2;
    assert.equal(state.turn,turn);
    assert.equal(stepAngle(state,"next"),null);
    const out=stepAngle(state,actual-(turn===2?0:4));
    assert.equal(out.turn,3-turn);
    assert.equal(stepAngle(out,actual),null);
    assert.deepEqual(restoreAngle(copy(out)),out);
    state=i===9 ? out : stepAngle(out,"next");
    assert.equal(state.turn,3-turn);
    assert.deepEqual(restoreAngle(copy(state)),state);
  }
  assert.equal(state.winner,2);
  assert.deepEqual(state.points,[460,500]);
  assert.equal(stepAngle(state,"next"),null);
  assert.equal(stepAngle(state,0),null);
  assert.equal(state.moves.length,19);
});

test("A solo sheet ends on its fifth reveal and a no-points round can restart",()=>{
  for (const exact of [false,true]) {
    let state=createAngle("hard",1,true,null,zero);
    for(const [i,{actual}] of angleSheet(state).entries()){
      state=stepAngle(state,exact?actual:actual>180?0:360);
      assert.equal(state.turn,1);
      if (i<4)state=stepAngle(state,"next");
    }
    assert.equal(angleView(state).history.length,5);
    assert.equal(state.winner,Number(exact));
    assert.equal(state.draw,!exact);
    assert.equal(state.points[0],exact?500:0);
    assert.deepEqual(restoreAngle(copy(state)),state);
    const next=createAngle("hard",1,true,state,zero);
    assert.notEqual(next.seed,state.seed);
    assert.deepEqual(next.moves,[]);
  }
});

test("Angle Quest rejects forged saves, out-of-range values and malformed inputs",()=>{
  const state=createAngle();
  assert.equal(stepAngle(angleView(state),10),null);
  for(const value of [null,{},true,"50",NaN,Infinity,-1,12.5,181,360,"next"])assert.equal(stepAngle(state,value),null);
  assert.ok(stepAngle(state,0));
  assert.ok(stepAngle(state,180));
  assert.ok(stepAngle(createAngle("hard"),360));
  assert.equal(stepAngle(createAngle("hard"),361),null);
  for(const wrong of [null,0,{},[],angleView(state),{...state,game:"quiz"},{...state,seed:-1},{...state,seed:2**32},
    {...state,seed:1.2},{...state,points:[3,0]},{...state,moves:[0,1]},{...state,moves:["next"]},
    {...state,turn:2},{...state,winner:1},{...state,draw:true},{...state,moves:Array(20).fill("next")}])
    assert.equal(restoreAngle(wrong),null);
});
