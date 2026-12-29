import test from 'node:test';
import assert from 'node:assert/strict';
import { sprintRacks, sprintFamiliar, sprintLexicon } from '../lib/sprintWords.js';
import { createSprint, sprintError, sprintPoints, sprintView, stepSprint, tickSprint } from '../lib/sprint.js';
import { fixture } from './roomFixture.js';

const setup = {mode:'online', count:2, starter:1, rounds:1, level:'medium', seconds:60, botSeats:[]};
const board = options => createSprint({...setup,...options},0);
const act = (state,seat,kind,now=100,word) => stepSprint(state,seat,{kind,word,stage:state.stage,phase:state.phase},now);
const add = (state,seat,word,now=100) => act(state,seat,'word',now,word);
const options = state => sprintFamiliar.filter(w=>!sprintError(state,w));

test('the compact dictionary supplies every wheel with distinct letters and a playable gold letter',()=>{
  assert.ok(sprintRacks.length>=180);
  assert.ok(sprintLexicon.size>5000);
  assert.equal(new Set(sprintRacks.map(r=>[...r].sort().join(''))).size,sprintRacks.length);
  assert.equal(sprintFamiliar.length,new Set(sprintFamiliar).size);
  assert.ok(sprintFamiliar.every(w=>sprintLexicon.has(w)));
  for (const word of sprintLexicon) {
    assert.match(word,/^[A-Z]{3,6}$/);
    assert.equal(new Set(word).size,word.length);
  }
  for (const rack of sprintRacks) {
    const words = options({rack,level:'medium'});
    assert.ok(words.includes(rack));
    assert.equal(rack.length,6);
    assert.ok([...rack].some(c=>words.filter(w=>w.includes(c)).length>=8),rack);
    assert.ok([...sprintLexicon].some(w=>w.length===3 && [...w].every(c=>rack.includes(c))));
  }
});

test('levels, dictionary membership, gold letter and duplicate words are enforced on the server',()=>{
  const easy = {level:'easy',rack:'ACTION',gold:''};
  assert.equal(sprintError(easy,'CAT'),'');
  assert.equal(sprintError({...easy,level:'medium'},'CAT'),'Use at least 4 letters.');
  assert.equal(sprintError({...easy,level:'hard',gold:'I'},'COAT'),'Include the gold I.');
  assert.equal(sprintError(easy,'COAT',['COAT']),'Already found!');
  assert.equal(sprintError(easy,'TAT'),'Use each tile once.');
  assert.equal(sprintError(easy,'AONCTI'),'Not in the word list.');
  assert.deepEqual(['CAT','COAT','TONIC','ACTION'].map(sprintPoints),[1,2,3,5]);
  const state = board({level:'hard',count:4,botSeats:[2]});
  const word = options(state)[0];
  const original = structuredClone(state);
  for(const invalid of [null,[],{},6,undefined,'',word.toLowerCase(),word+'!',word+word,word.replace(state.gold,'')]) {
    assert.equal(add(state,1,invalid),null);
  }
  for(const seat of [0,-1,2,1.5,5,'1',null]) assert.equal(add(state,seat,word),null);
  assert.equal(stepSprint(state,1,{kind:'word',phase:'find',stage:2,word},100),null);
  assert.equal(stepSprint(state,1,{kind:'word',phase:'reveal',stage:1,word},100),null);
  const next = add(state,1,word);
  assert.deepEqual(state,original);
  assert.equal(add(next,1,word),null);
  assert.equal(add(next,1,word,next.until),null);
  assert.deepEqual(next.lists[1],original.lists[1]);
});

test('invalid saved turns, letter sets and scoring data are rejected before a match resumes',()=>{
  const state=board({mode:'local',level:'hard'});
  const word=options(state)[0];
  for (const bad of [{history:[]},{history:[999]},{rack:'AAAAAA'},{gold:''},{until:-1},
    {turn:0},{ready:[true,true]},{lists:[[word,word],[]]},{lists:[[],['INVALID']]}]) {
    assert.throws(()=>sprintView({...state,...bad},1),/Invalid Word Sprint save/);
  }
});

test('eight people can find the same words, see only their own lists and earn one unique bonus',()=>{
  let state = board({count:8});
  const [a,b] = options(state);
  for(let seat=8;seat>=1;seat--) state = add(state,seat,a);
  state = add(state,4,b);
  state = act(state,4,'finish',50000);
  assert.equal(state.until,60000);
  assert.equal(add(state,4,options(state)[2]),null);
  for (let seat=0;seat<=8;seat++) {
    const view = sprintView(state,seat);
    assert.deepEqual(view.lists,state.lists.map((row,i)=>i+1===seat ? row : []));
    assert.deepEqual(view.examples,[]);
    assert.deepEqual(view.points,Array(8).fill(0));
    assert.equal('history' in view,false);
    assert.equal('seed' in view,false);
  }
  assert.equal(tickSprint(state,59999),null);
  state = tickSprint(state,60000);
  assert.equal(state.phase,'reveal');
  assert.equal(state.winner,4);
  assert.deepEqual(state.points,Array.from({length:8},(_,i)=>sprintPoints(a)+(i===3 ? 1+sprintPoints(b) : 0)));
  assert.deepEqual(sprintView(state,0).lists,state.lists);
  assert.equal(tickSprint(state,70000),null);
  assert.equal(act(state,1,'next'),null);
});

test('shared device covers protect previous lists, including on reload, and pause between turns',()=>{
  let state = board({mode:'local',count:4,starter:4,level:'hard',seconds:30,rounds:3});
  const word = options(state)[0];
  assert.equal(tickSprint(state,50000),null);
  assert.equal(sprintView(state,4).rack,'');
  assert.equal(sprintView(state,4).gold,'');
  assert.equal(add(state,4,word),null);
  assert.equal(act(state,1,'open'),null);
  state = act(state,4,'open',50000);
  state = add(state,4,word,60000);
  state = JSON.parse(JSON.stringify({...state,covered:true}));
  assert.deepEqual(sprintView(state,4).lists,[[],[],[],[]]);
  state = act(state,4,'open',70000);
  assert.equal(state.until,80000);
  assert.deepEqual(sprintView(state,4).lists[3],[word]);
  for(const seat of [1,2,3]) {
    state = tickSprint(state,state.until);
    assert.equal(state.turn,seat);
    assert.equal(state.covered,true);
    assert.equal(state.until,0);
    state = act(state,seat,'open',80000+seat*50000);
    assert.equal(state.until,110000+seat*50000);
    assert.deepEqual(sprintView(state,seat).counts,[0,0,0,0]);
    assert.deepEqual(sprintView(state,4).lists,[[],[],[],[]]);
  }
  state = act(state,3,'finish',250000);
  assert.equal(state.gains[3],sprintPoints(word)+1);
  assert.equal(act(state,0,'next',260000).turn,1);
});

test('solo and nonconsecutive bot seats work across five untimed rounds without repeating a wheel',()=>{
  for (const botSeats of [[],[1],[1,3],[1,3,4]]) {
    let state = board({mode:'solo',count:botSeats.length+1,botSeats,level:'hard',rounds:5,seconds:0});
    const human = botSeats.length ? 2 : 1;
    let score = 0;
    for (let stage=1;stage<=5;stage++) {
      const choices = options(state);
      assert.equal(state.stage,stage);
      assert.equal(state.until,0);
      assert.equal(tickSprint(state,9999999),null);
      assert.equal(state.turn,human);
      assert.ok(choices.length>=8);
      for (const seat of botSeats) {
        const words = state.lists[seat-1];
        assert.ok(words.length>0 && words.every(w=>choices.includes(w)));
        assert.equal(words.length,new Set(words).size);
        assert.deepEqual(sprintView(state,human).lists[seat-1],[]);
      }
      const word = choices.find(w=>w.length===6);
      score += 5+Number(botSeats.length>0 && !state.lists.some(row=>row.includes(word)));
      state = act(add(state,human,word),human,'finish');
      assert.equal(state.points[human-1],score);
      assert.equal(state.phase,'reveal');
      const [solution,...extras] = sprintView(state,0).examples;
      assert.equal(solution.length,6);
      assert.ok(choices.includes(solution));
      assert.ok(extras.every(w=>choices.includes(w) && !state.lists.flat().includes(w)));
      if (stage<5) state = act(state,0,'next');
    }
    assert.equal(new Set(state.history).size,5);
    assert.ok(state.winner || state.draw);
  }
});

test('simultaneous room submissions, duplicate retries and tied finishes commit exactly once',async t=>{
  const f=fixture(t);
  const host=await f.post({action:'create',game:'sprint',night:true,count:2,bots:0,rounds:1,seconds:0});
  const {code}=host;
  const guest=await f.post({action:'join',code});
  const watcher=await f.post({action:'join',code,watch:true});
  const send=(p,move,status)=>f.post({action:move?'move':'sync',code,token:p.token,
    version:watcher.version,stage:watcher.night.stage,round:watcher.round,move},status);
  const word=options(watcher.position)[0];
  const move={kind:'word',phase:'find',stage:1,word};
  f.race();
  await Promise.all([send(host,move),send(guest,move)]);
  await send(host,move,409);
  const publicView=await send(watcher);
  assert.deepEqual(publicView.position.counts,[1,1]);
  assert.deepEqual(publicView.position.lists,[[],[]]);
  assert.deepEqual((await send(guest)).position.lists,[[],[word]]);
  f.race();
  const final=await Promise.all([host,guest].map(p=>send(p,{kind:'finish',phase:'find',stage:1})));
  assert.equal(final.filter(r=>r.position.phase==='reveal').length,1);
  const done=await send(watcher);
  assert.equal(done.position.draw,true);
  assert.deepEqual(done.position.points,[sprintPoints(word),sprintPoints(word)]);
  assert.deepEqual(done.position.lists,[[word],[word]]);
  assert.equal(done.night.completed,1);
  assert.deepEqual(done.night.members.map(member=>member.draws),[1,1,0]);
});
