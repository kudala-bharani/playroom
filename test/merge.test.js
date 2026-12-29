import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceMerge, canMerge, createMerge, mergeBonus, mergeTick, mergeTilt,
  MERGE_CHAIN, MERGE_CHARGE, MERGE_LIMIT,
} from '../lib/merge.js';
import {
  anotherRace, loadRace, playRace, predictedRace, raceOver, saveRace, startRace,
} from '../lib/rallyLocal.ts';

const directions = [0,1,2,3];

function practice(run) {
  const rate = r => r.won ? Infinity : (r.over ? -500 : 0) + r.tiles.filter(x=>!x).length * 30 +
    r.chain * 70 + Math.max(...r.tiles) * 1.3 + r.score / 40;
  let path = '';
  while (!run.over) {
    const moves = directions.map(d=>mergeTick(run,d));
    const best = moves.filter(Boolean).sort((a,b)=>rate(b)-rate(a))[0];
    assert.ok(best);
    path += moves.indexOf(best);
    run = best;
  }
  return { run, path };
}

test('Merge 2048 starts both players on the same playable board across seeds and goals', () => {
  for (const target of [512,1024,2048]) for (let seed=0; seed<256; seed++) {
    const first = 1 + (seed%2);
    const position = createMerge(seed,target,first);
    const [one,two] = position.runs;
    assert.deepEqual(one,two);
    assert.notEqual(one.tiles,two.tiles);
    assert.ok(Object.isFrozen(position) && Object.isFrozen(position.runs) && Object.isFrozen(one) && Object.isFrozen(one.tiles));
    assert.equal(position.turn,first);
    assert.equal(one.target,target);
    assert.deepEqual(one.tiles.filter(Boolean).sort(),[2,2,4,4]);
    assert.equal(one.chain+one.charge+one.score+one.ticks,0);
    const options = directions.map(d=>mergeTilt(one.tiles,d));
    assert.ok(options.every(Boolean) && options.some(t=>t.fused>0));
  }
  for (const seed of [null,{},[],true,1.5,-1,'1',2**32]) assert.throws(()=>createMerge(seed),RangeError);
  for (const target of [0,2,256,'512',2049,null]) assert.throws(()=>createMerge(1,target),RangeError);
  assert.throws(()=>createMerge(1,512,2,true),RangeError);
  assert.throws(()=>createMerge(1,512,3),RangeError);
});

test('each possible short row of small values merges in order once per tile in every direction', () => {
  const lines = [[1,5,9,13],[7,6,5,4],[13,9,5,1],[4,5,6,7]];
  for (let code=0; code<256; code++) {
    const input = directions.map(i=>[0,2,4,8][(code>>(i*2))&3]);
    const expected = [];
    let fused=0, pending=0;
    for (const value of input.filter(Boolean)) {
      if (pending===value) {
        expected.push(2*value);
        fused+=2*value;
        pending=0;
      } else {
        if (pending) expected.push(pending);
        pending=value;
      }
    }
    if (pending) expected.push(pending);
    while (expected.length<4) expected.push(0);
    for (const dir of directions) {
      const indexes = lines[dir];
      const board = Array(16).fill(0);
      indexes.forEach((cell,i)=>{ board[cell]=input[i]; });
      const tilt=mergeTilt(Object.freeze(board),dir);
      if (input.every((n,i)=>n===expected[i])) {
        assert.equal(tilt,null);
        continue;
      }
      assert.deepEqual(indexes.map(i=>tilt.board[i]),expected);
      assert.equal(tilt.fused,fused);
      const rebuilt = Array(16).fill(0);
      for (const {from,to,value,joined} of tilt.slides) {
        assert.equal(value,board[from]);
        assert.equal(tilt.board[to],value*(joined ? 2 : 1));
        rebuilt[to]+=value;
      }
      assert.deepEqual(tilt.board,rebuilt);
    }
  }
});

test('charged chains cap at five, dry slides preserve energy, and boosting doubles every future drop', () => {
  assert.equal(MERGE_CHAIN,5);
  assert.equal(MERGE_CHARGE,5);
  const base = createMerge(11).runs[0];
  const tiles = [2,2,4,4, 4,8,16,0, 2,2,2,2, 0,0,0,0];
  const before = { ...base, tiles, score:100, chain:5, charge:4 };
  const boosted = mergeTick(before,3);
  assert.equal(boosted.score,100 + 5*(4+8+4+4));
  assert.equal(boosted.charge,0);
  assert.equal(boosted.chain,5);
  assert.equal(boosted.next,4);
  assert.equal(boosted.tiles.reduce((a,b)=>a+b,0),2*(2+tiles.reduce((a,b)=>a+b,0)));
  assert.deepEqual(boosted.tiles.slice(0,2),[8,16]);
  const after = mergeTick({...before,tiles:[2,4,...Array(14).fill(0)]},2);
  assert.equal(after.charge,4);
  assert.equal(after.chain,0);
  assert.equal(after.next,2);
  assert.equal(after.score,100);
  assert.equal(mergeTick({...before,tiles:[2,4,...Array(14).fill(0)]},3),null);
  for (const [start,direct] of [[512,false],[1024,true]]) {
    const won = mergeTick({...before,tiles:[start,start,...Array(14).fill(0)]},3);
    assert.equal(won.tiles[0],2048);
    assert.equal(won.next,direct ? 2 : 4);
    assert.equal(won.won,true);
    assert.equal(won.over,true);
    assert.equal(won.score,100+start*2*5+mergeBonus(2048,1));
    assert.equal(mergeTick(won,1),null);
  }
});

test('full boards distinguish available pairs from deadlocks and ignore wraparound neighbors', () => {
  const stuck = [2,4,2,4, 4,2,4,2, 2,4,2,4, 4,2,4,2];
  assert.equal(canMerge(stuck),false);
  assert.ok(directions.every(d=>mergeTilt(stuck,d)===null));
  for (let i=0; i<stuck.length; i++) {
    const live = stuck.slice();
    live[i]=live[i]===2 ? 4 : 2;
    assert.equal(canMerge(live),true);
    assert.ok(directions.some(d=>mergeTilt(live,d)));
  }
  const before = {...createMerge(4,512,1,true).runs[0],tiles:[0,2,4,2,...stuck.slice(4)],next:4};
  const final=mergeTick(before,3);
  assert.deepEqual(final.tiles,stuck);
  assert.ok(final.over && !final.won);
});

test('independent seeded runs end at the target or 48 moves, replay fairly and compare points', () => {
  assert.equal(MERGE_LIMIT,48);
  const reached=new Set();
  let expired=0;
  for (let n=0; n<160; n++) {
    const target = [512,1024,2048][n%3];
    const position = createMerge(n,target,n%2 + 1);
    const { path,run } = practice(position.runs[0]);
    assert.ok(run.ticks<=MERGE_LIMIT);
    if (run.won) {
      reached.add(target);
      assert.equal(Math.max(...run.tiles),target);
    } else if (run.ticks===MERGE_LIMIT) expired++;
    const guest=advanceMerge(position,2,'0:'+path);
    assert.deepEqual(guest.runs[1],run);
    assert.equal(guest.winner,0);
    assert.ok(!guest.draw);
    assert.equal(advanceMerge(guest,2,run.ticks+':1'),null);
    const tie=advanceMerge(guest,1,'0:'+path);
    assert.ok(tie.draw && !tie.winner);
    assert.equal(advanceMerge(tie,1,'0:0'),null);
    let second=position.runs[0], other='';
    while (!second.over) {
      const dir=directions.find(d=>mergeTilt(second.tiles,d));
      other+=dir;
      second=mergeTick(second,dir);
    }
    const result=advanceMerge(guest,1,'0:'+other);
    assert.equal(result.winner,run.score===second.score ? 0 : run.score>second.score ? 2 : 1);
    assert.deepEqual(result,advanceMerge(advanceMerge(position,1,'0:'+other),2,'0:'+path));
  }
  assert.equal(reached.size,3);
  assert.ok(expired>0);
});

test('invalid or stale batches never spend moves or attach an unacknowledged suffix to another path', () => {
  const position = JSON.parse(JSON.stringify(createMerge(15)));
  const saved = structuredClone(position);
  for (const bad of [null,{},['0:0'],1,'','0:','00:0','0:4','0:0x','0:'+'3'.repeat(65),'1:12','0:0\n']) {
    assert.equal(advanceMerge(position,1,bad),null);
  }
  for (const bad of [null,{},'0',false,-1,3.2,4,NaN]) assert.equal(mergeTick(position.runs[0],bad),null);
  const { path,run }=practice(position.runs[0]);
  assert.equal(advanceMerge(position,1,'0:'+path+'1'),null);
  for (let n=0; n<path.length; n++) {
    const ack = n ? advanceMerge(position,1,'0:'+path.slice(0,n)).runs[0] : position.runs[0];
    assert.deepEqual(predictedRace(ack,{start:0,digits:path}),{run,digits:path.slice(n)});
  }
  const other = mergeTick(position.runs[0],(+path[0]+1)%4);
  assert.deepEqual(predictedRace(other,{start:0,digits:path}),{run:other,digits:''});
  assert.deepEqual(position,saved);
});

test('solo can continue past 48 moves, and local handoff and reload cannot skip ahead', () => {
  const options = { game:'merge',target:2048 };
  let solo = startRace(options,'solo',1,[0,0,0],1);
  while (!solo.position.runs[0].over) {
    const run=solo.position.runs[0];
    const dir=directions.find(d=>mergeTilt(run.tiles,d));
    solo=playRace(solo,1,run.ticks,dir);
  }
  assert.ok(solo.position.runs[0].ticks>MERGE_LIMIT && raceOver(solo.position));
  assert.deepEqual(loadRace(saveRace(solo),options,'solo'),solo);
  assert.equal(loadRace(saveRace(solo),options,'local'),null);
  let match=startRace(options,'local',1,[0,0,0],35);
  const { path }=practice(match.position.runs[0]);
  for (const seat of [1,2]) {
    assert.equal(match.position.turn,seat);
    for (let i=0; i<path.length; i++) {
      assert.equal(playRace(match,seat,i+1,+path[i]),match);
      match=playRace(match,seat,i,+path[i]);
    }
    assert.deepEqual(loadRace(saveRace(match),options,'local'),match);
  }
  assert.deepEqual(match.scores,[0,0,1]);
  const again=anotherRace(match);
  assert.equal(again.position.turn,2);
  assert.equal(again.round,2);
  assert.equal(loadRace(saveRace(match),{game:'merge',target:512},'local'),null);
});
