import test from 'node:test';
import assert from 'node:assert/strict';
import { cards } from '../lib/triviaCards.js';
import { createTrivia, stepTrivia, tickTrivia, triviaView } from '../lib/trivia.js';
import { fixture } from './roomFixture.js';

const setup = {
  mode:'online', count:4, starter:1, rounds:5, level:'medium', seconds:15, botSeats:[],
};
const play = (state,seat,choice,now=100) => stepTrivia(state,seat,
  {kind:'answer',choice,stage:state.stage,phase:state.phase},now);
const next = (state,seat=1,kind='next',now=100) => stepTrivia(state,seat,
  {kind,stage:state.stage,phase:state.phase},now);

test('all trivia decks contain distinct questions, four different answers and an explanation',()=>{
  const seen=new Set();
  for (const level of ['easy','medium','hard']) {
    assert.ok(cards[level].length>=60);
    for (const card of cards[level]) {
      assert.equal(card.length,7);
      assert.equal(new Set(card.slice(2,6)).size,4);
      assert.ok(card.every(s=>typeof s==='string' && s.trim().length));
      assert.ok(!seen.has(card[1]),card[1]);
      seen.add(card[1]);
    }
    let state=createTrivia({...setup,mode:'solo',level,rounds:15,count:1},0);
    for(let round=1;round<=15;round++){
      const view=triviaView(state,1);
      const card=cards[level].find(v=>v[1]===view.question);
      assert.equal(view.stage,round);
      assert.equal(view.correct,null);
      assert.equal(view.fact,'');
      assert.equal('order' in view,false);
      assert.equal('history' in view,false);
      assert.deepEqual(new Set(view.choices),new Set(card.slice(2,6)));
      state=play(state,1,view.choices.indexOf(card[2]));
      const result=triviaView(state,1);
      assert.equal(result.fact,card.at(-1));
      assert.equal(view.choices[result.correct],card[2]);
      assert.equal(result.points[0],round);
      if(round<15) state=next(state);
    }
    assert.equal(new Set(state.history).size,15);
    assert.equal(state.winner,1);
    assert.equal(next(state),null);
  }
});

test('the online clock is shared, partial answers are private and a late or duplicate choice never overwrites a pick',()=>{
  let board=createTrivia({...setup,botSeats:[3]},0);
  const correct=board.order.indexOf(0);
  for(const invalid of [-1,4,null,undefined,1.5,'0',{},[]]) assert.equal(play(board,1,invalid),null);
  assert.equal(play(board,0,1),null);
  assert.equal(play(board,3,2),null);
  assert.equal(play(board,5,1),null);
  assert.equal(next(board),null);
  board=play(board,4,correct,8000);
  assert.equal(board.until,15000);
  assert.equal(play(board,4,correct),null);
  for (const seat of [0,1,2]) assert.deepEqual(triviaView(board,seat).answers,[null,null,null,null]);
  assert.equal(triviaView(board,4).answers[3],correct);
  assert.equal(tickTrivia(board,14999),null);
  assert.equal(play(board,1,correct,15000),null);
  board=tickTrivia(board,15000);
  assert.equal(board.phase,'reveal');
  assert.deepEqual(board.answers.slice(0,2),[-1,-1]);
  assert.equal(board.points[3],1);
  assert.equal(tickTrivia(board,16000),null);
  assert.equal(next(board,0),null);
  board=next(board,4,'next',20000);
  assert.equal(board.stage,2);
  assert.equal(board.until,35000);
  assert.equal(stepTrivia(board,1,{kind:'answer',choice:1,stage:1,phase:'answer'},20100),null);
});

test('same-device handoffs conceal the question, pause the next timer and give each person a separate deadline',()=>{
  let board=createTrivia({...setup,mode:'local',count:3},0);
  assert.equal(board.covered,true);
  assert.equal(tickTrivia(board,100000),null);
  assert.equal(triviaView(board,1).question,'');
  assert.deepEqual(triviaView(board,1).choices,[]);
  assert.equal(play(board,1,3),null);
  assert.equal(next(board,2,'open'),null);
  board=next(board,1,'open',100000);
  assert.equal(board.until,115000);
  board=play(board,1,board.order.indexOf(0),100500);
  assert.equal(board.covered,true);
  assert.equal(board.until,0);
  assert.deepEqual(triviaView(board,2).answers,[null,null,null]);
  board=next(board,2,'open',300000);
  board=tickTrivia(board,315000);
  assert.equal(board.turn,3);
  assert.equal(board.covered,true);
  board=next(board,3,'open',500000);
  board=play(board,3,board.order.indexOf(1),500010);
  assert.deepEqual(board.points,[1,0,0]);
  assert.equal(next(board,0).turn,2);
});

test('four simultaneous replies through the room endpoint reveal once and record a single tied result',async t=>{
  const f=fixture(t);
  const host=await f.post({action:'create',game:'trivia',night:true,count:4,bots:0,rounds:5,seconds:0});
  const {code}=host;
  const players=[host];
  while(players.length<4) players.push(await f.post({action:'join',code}));
  const viewer=await f.post({action:'join',code,watch:true});
  const send=(p,board,move,status)=>f.post({action:move?'move':'sync',code,token:p.token,
    version:board.version,stage:board.night.stage,round:board.round,move},status);
  let board=viewer;
  for(let stage=1;stage<=5;stage++) {
    const pick={kind:'answer',phase:'answer',stage,choice:1};
    f.race();
    const results=await Promise.all(players.map(p=>send(p,board,pick)));
    assert.equal(results.filter(r=>r.position.phase==='reveal').length,1);
    board=await send(viewer,board);
    assert.equal(board.position.phase,'reveal');
    assert.ok(board.position.fact);
    assert.deepEqual(board.position.answers,[1,1,1,1]);
    assert.equal(board.night.completed,Number(stage===5));
    if(stage<5) board=await send(host,board,{kind:'next',phase:'reveal',stage});
  }
  assert.equal(board.position.draw,true);
  assert.equal(board.night.members[4].played,0);
  assert.deepEqual(board.night.members.map(p=>p.draws),[1,1,1,1,0]);
  assert.deepEqual(board.night.history[0].names,[]);
});
