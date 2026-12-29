import assert from "node:assert/strict";
import test from "node:test";
import { createQuiz, quizView, restoreQuiz, stepQuiz } from "../lib/quiz.js";
import { quizCard, TOPICS } from "../lib/quizCards.js";

const levels=["easy","medium","hard"];
const letters="ABCDE";
const copy=x=>JSON.parse(JSON.stringify(x));

// Solve from the values and instructions shown to a player, without using
// the generator's private answer, its explanation or the candidate choices.
function solve({kind,ask,data}) {
  const [n,a,b,c]=data;
  switch(kind) {
    case "math":
      return String(n===0?a+b:n===1?a*b+c:(a+b)*c);
    case "sequence": {
      const deltas=[a-n,b-a,c-b];
      const next=deltas[0]===deltas[2] ? deltas[1] : 2*deltas[2]-deltas[1];
      return String(c+next);
    }
    case "count":
      assert.equal(data.length,2+n*n);
      return String(data.slice(2).filter(shape=>shape===a).length);
    case "odd": {
      const cards=Array.from({length:4},(_,i)=>data.slice(1+i*n*n,1+(i+1)*n*n).join(""));
      const odd=cards.filter(x=>cards.indexOf(x)===cards.lastIndexOf(x));
      assert.equal(odd.length,1);
      assert.equal(new Set(cards).size,2);
      return letters[cards.indexOf(odd[0])];
    }
    case "clock": {
      const jump=Number(ask.match(/\d+/)?.[0]||0)*(ask.includes("ago")?-1:1);
      assert.equal(a,jump);
      const minutes=(n+jump+720)%720;
      return (Math.trunc(minutes/60)||12)+":"+String(minutes%60).padStart(2,"0");
    }
    case "balance": {
      if(n===0)return String(a/2);
      if(n===1)return String(2*b-a);
      for(let star=1;star<=12;star++)for(let heart=1;heart<=12;heart++)
        if(2*star+heart===a && star+2*heart===b)return String(star*heart);
      assert.fail("Shape algebra has no solution");
      break;
    }
    case "cipher":
      return data.slice(n+1).map(index=>data[index+1]).join("");
    case "path": {
      let row=Math.floor(a/n),col=a%n;
      for(const step of data.slice(2)) {
        if (step===0) row--;
        else if (step===1) col++;
        else if (step===2) row++;
        else if (step===3) col--;
        else assert.fail("Invalid step");
        assert.ok(row>=0&&row<n&&col>=0&&col<n);
      }
      return letters[col]+(row+1);
    }
    case "order": {
      const next=new Map();
      for(let i=1;i<data.length;i+=3){
        const [left,flip,right]=data.slice(i,i+3);
        next.set(flip?right:left,flip?left:right);
      }
      const order=[[0,1,2,3].find(i=>![...next.values()].includes(i))];
      while(order.length<4)order.push(next.get(order.at(-1)));
      assert.equal(new Set(order).size,4);
      assert.ok(!order.includes(undefined));
      return letters[order[n]];
    }
    case "dice": {
      const dice=data.slice(1).sort((x,y)=>y-x);
      assert.ok(dice.every(x=>x>=1&&x<=6));
      const total=dice.slice(0,3).reduce((x,y)=>x+y,0);
      return String(n===1 ? Number(ask.match(/\d+/)[0])-total : total);
    }
    default:assert.fail("Unknown puzzle "+kind);
  }
}

test("Brain Blitz presents solvable four-choice puzzles at every level with fair, distinct duels",()=>{
  for(const level of levels)for(const solo of [true,false])for(let i=0;i<180;i++) {
    const seed=(i*982451653)>>>0;
    const topics=[], unique=new Set();
    for (let k=0;k<10;k++) {
      const {question,correct,explanation}=quizCard(level,solo,seed,k);
      const {kind,choices,data}=question;
      assert.equal(choices.length,4);
      assert.equal(new Set(choices).size,4);
      assert.ok(choices.every(choice=>typeof choice==="string"&&choice.length>0));
      assert.equal(choices[correct],solve(question),JSON.stringify(question));
      assert.ok(explanation.length>5);
      assert.notEqual(kind,topics.at(-1));
      topics.push(kind);
      unique.add(kind+":"+data.join());
    }
    assert.equal(unique.size,10);
    if(solo)assert.deepEqual(new Set(topics),new Set(TOPICS));
    else {
      assert.equal(new Set(topics).size,5);
      assert.deepEqual(new Set(topics.filter((_,k)=>k%2===0)),new Set(topics.filter((_,k)=>k%2===1)));
    }
  }
});

test("Brain Blitz locks each answer, reveals feedback, rotates the seat once and preserves the last answer",()=>{
  for(const [solo,starter] of [[true,1],[false,1],[false,2]]){
    let position=createQuiz("hard",starter,solo,null,()=>0);
    for(let i=0;i<10;i++){
      const view=quizView(position);
      assert.equal(view.turn,solo||i%2===0?starter:3-starter);
      assert.equal(view.feedback,null);
      assert.ok(!("seed" in view)&&!("correct" in view.question)&&!("explanation" in view.question));
      assert.equal(view.index,i);
      assert.equal(stepQuiz(position,"next"),null);
      const answer=view.question.choices.indexOf(solve(view.question));
      const choice=view.turn===1 ? answer : (answer+1)%4;
      const result=stepQuiz(position,choice);
      const revealed=quizView(result);
      assert.equal(revealed.feedback.choice,choice);
      assert.equal(revealed.feedback.correct,answer);
      assert.equal(revealed.turn,solo?1:3-view.turn);
      assert.equal(stepQuiz(result,choice),null);
      assert.deepEqual(restoreQuiz(copy(result)),result);
      assert.deepEqual(revealed.question,view.question);
      assert.ok(Object.isFrozen(revealed.question.choices));
      position=i<9 ? stepQuiz(result,"next") : result;
      assert.equal(position.turn,revealed.turn);
      assert.deepEqual(restoreQuiz(copy(position)),position);
    }
    assert.equal(position.winner,1);
    assert.deepEqual(position.points,[solo?10:5,0]);
    assert.equal(stepQuiz(position,"next"),null);
    assert.equal(quizView(position).index,9);
    const next=createQuiz("hard",starter,solo,position,()=>0);
    assert.notEqual(next.seed,position.seed);
    assert.equal(quizView(next).index,0);
  }
});

test("Brain Blitz ties and solo zeroes end cleanly, with invalid inputs and forged saves rejected",()=>{
  for(const solo of [true,false]){
    let state=createQuiz("easy",1,solo);
    for(let i=0;i<10;i++){
      const {question}=quizView(state);
      const answer=question.choices.indexOf(solve(question));
      state=stepQuiz(state,solo?(answer+1)%4:answer);
      if(i<9)state=stepQuiz(state,"next");
    }
    assert.equal(state.draw,true);
    assert.equal(state.winner,0);
    assert.deepEqual(state.points,solo?[0,0]:[5,5]);
    assert.deepEqual(restoreQuiz(copy(state)),state);
  }
  assert.throws(()=>createQuiz("unknown"));
  const state=createQuiz();
  for(const wrong of [null,true,false,"next","1",[],{},-1,4,3.1,Infinity,NaN])assert.equal(stepQuiz(state,wrong),null);
  assert.equal(stepQuiz(quizView(state),2),null);
  for(const wrong of [null,{},[],quizView(state),{...state,game:"angle"},{...state,seed:-1},
    {...state,moves:["next"]},{...state,moves:[0,2]},{...state,moves:Array(20).fill(2)},
    {...state,turn:2},{...state,points:[1,0]},{...state,draw:true}]) assert.equal(restoreQuiz(wrong),null);
});
