import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceRally, createRally, rallyMs, rallyRow, rallyTick, RALLY_LIVES, RALLY_ROWS, RALLY_STEPS,
} from '../lib/rally.js';
import {
  anotherRace, loadPendingRace, loadRace, playRace, predictedRace, raceOver, saveRace, startRace,
} from '../lib/rallyLocal.ts';

function drive(run, takeStar = true) {
  let path = '';
  while (!run.over) {
    const row = rallyRow(run.seed, Math.floor(run.ticks / RALLY_STEPS));
    const goal = takeStar ? row.star : row.traffic[0];
    const lane = run.lane + Math.sign(goal - run.lane);
    run = rallyTick(run, lane);
    path += lane;
  }
  return { run, path };
}

function play(position, seat, digits, size = 64) {
  for (let i = 0; i < digits.length; i += size) {
    const start = position.runs[seat-1].ticks;
    position = advanceRally(position, seat, start + ':' + digits.slice(i,i + size));
    assert.ok(position);
  }
  return position;
}

test('Road Rally has distinct accelerating speeds and fair, reachable routes', () => {
  assert.equal(RALLY_ROWS, 40);
  assert.equal(RALLY_LIVES, 3);
  assert.equal(RALLY_STEPS, 16);
  let previous = [Infinity, Infinity, Infinity];
  for (let ticks = 0; ticks <= RALLY_ROWS * RALLY_STEPS; ticks++) {
    const pace = ['chill','classic','turbo'].map(speed=>rallyMs({ ticks,speed }));
    assert.ok(pace[0] > pace[1] && pace[1] > pace[2] && pace[2] >= 40);
    assert.ok(pace.every((duration,i)=>Number.isInteger(duration) && duration <= previous[i]));
    previous = pace;
  }
  for (let seed = 0; seed < 1000; seed++) {
    assert.equal(rallyRow(seed,0).star,1);
    assert.notEqual(rallyRow(seed,1).star,1);
    for (let n = 0; n < RALLY_ROWS; n++) {
      const { star, traffic } = rallyRow(seed,n);
      assert.ok(traffic.length === 1 || traffic.length === 2);
      assert.equal(new Set([...traffic,star]).size,traffic.length+1);
      assert.ok([...traffic,star].every(lane=>lane===0 || lane===1 || lane===2));
    }
  }
});

test('Road Rally rejects malformed starts and impossible lane jumps, including invalid batch tails', () => {
  for (const value of [NaN,null,'0',[],{},-1,2**32,1.5]) assert.throws(()=>createRally(value),RangeError);
  for (const value of [1,'Turbo','constructor',null]) assert.throws(()=>createRally(1,value),RangeError);
  for (const seat of [null,'1',0,1.1,3]) assert.throws(()=>createRally(1,'chill',seat),RangeError);
  assert.throws(()=>createRally(1,'chill',2,true),RangeError);
  const position = JSON.parse(JSON.stringify(createRally(0xffffffff,'turbo',2)));
  const saved = structuredClone(position);
  for (const move of ['0:','',0,null,{},['0:0'],'01:0','1:1','0:02','0:20','0:3','0:1,2','0:1\n','0:'+'1'.repeat(65)]) {
    assert.equal(advanceRally(position,1,move),null);
  }
  for (const seat of [null,'1',0,-1,1.1,3]) assert.equal(advanceRally(position,seat,'0:0'),null);
  for (const lane of [null,'1',true,{},-1,3,1.1,NaN]) assert.equal(rallyTick(position.runs[0],lane),null);
  const advanced = advanceRally(position,1,'0:01012');
  assert.ok(Object.isFrozen(advanced) && Object.isFrozen(advanced.runs) && advanced.runs.every(Object.isFrozen));
  assert.equal(advanced.runs[0].lane,2);
  assert.equal(advanceRally(advanced,1,'0:01012'),null);
  assert.deepEqual(position,saved);
});

test('Road Rally scores only on crossing, rewards streaks and stops on the third hit', () => {
  const position = createRally(7);
  const first = play(position,1,'1'.repeat(RALLY_STEPS-1));
  assert.equal(first.runs[0].score,0);
  const second = play(first,1,'1');
  assert.equal(second.runs[0].score,15);
  const star = rallyRow(position.seed,1).star;
  const third = play(second,1,String(star).repeat(RALLY_STEPS));
  assert.equal(third.runs[0].score,40);
  const { traffic,star:other } = rallyRow(position.seed,2);
  const safe = [0,1,2].find(n=>!traffic.includes(n) && n!==other);
  const missed = play(third,1,'1'+String(safe).repeat(RALLY_STEPS-1));
  assert.equal(missed.runs[0].score,45);
  assert.equal(missed.runs[0].streak,0);
  const { run,path } = drive(position.runs[1],false);
  assert.equal(run.ticks,48);
  assert.equal(run.score,0);
  assert.equal(run.lives,0);
  assert.equal(run.won,false);
  assert.equal(rallyTick(run,1),null);
  assert.equal(advanceRally(position,2,'0:'+path+'1'),null);
});

test('both drivers can finish in either order and match deterministic tick-by-tick scoring', () => {
  for (let seed = 0; seed < 80; seed++) {
    const position = createRally(seed,['chill','classic','turbo'][seed%3],1+seed%2);
    const champion = drive(position.runs[0]);
    const second = drive(position.runs[1],seed%3===0);
    assert.equal(champion.run.score,RALLY_ROWS*35-30);
    assert.equal(champion.run.stars,RALLY_ROWS);
    assert.equal(champion.run.lives,3);
    assert.equal(champion.run.recent,champion.path.slice(-64));
    assert.equal(champion.run.won,true);
    const half = play(position,2,second.path,13);
    assert.equal(half.winner,0);
    assert.equal(half.draw,false);
    assert.equal(half.turn,1);
    const end = play(half,1,champion.path);
    assert.deepEqual(end,play(play(position,1,champion.path,25),2,second.path));
    assert.deepEqual(end.runs,[champion.run,second.run]);
    assert.equal(end.draw,seed%3===0);
    assert.equal(end.winner,end.draw ? 0 : 1);
    assert.equal(advanceRally(end,1,champion.run.ticks+':1'),null);
  }
});

test('same-device handoff, reload, replay rotation and solo restoration keep only legal paths', () => {
  const options = { game:'rally',speed:'classic' };
  let match = startRace(options,'local',1,[0,0,0],99);
  const pair = drive(match.position.runs[0],false).path;
  for (const seat of [1,2]) {
    assert.equal(match.position.turn,seat);
    assert.equal(playRace(match,3-seat,0,0),match);
    for (let i = 0; i < pair.length; i++) match = playRace(match,seat,i,+pair[i]);
    assert.deepEqual(loadRace(saveRace(match),options,'local'),match);
    if (seat===1) assert.equal(raceOver(match.position),false);
  }
  assert.deepEqual(match.scores,[0,0,1]);
  const replay = anotherRace(match);
  assert.equal(replay.position.starter,2);
  assert.equal(replay.round,2);
  assert.notEqual(replay.position.seed,match.position.seed);
  assert.deepEqual(loadRace(saveRace(replay),options,'local'),replay);
  assert.deepEqual(anotherRace(replay).scores,replay.scores);
  const raw = JSON.parse(saveRace(match));
  for (const forged of [{paths:['',pair]}, {paths:['2'.repeat(641),'']}, {scores:[0,0,3]}, {round:0}, {solo:true}, {seed:-1}]) {
    assert.equal(loadRace(JSON.stringify({...raw,...forged}),options,'local'),null);
  }
  let solo = startRace(options,'solo');
  for (const [i,lane] of [...drive(solo.position.runs[0]).path].entries()) solo=playRace(solo,1,i,+lane);
  assert.ok(raceOver(solo.position));
  assert.equal(anotherRace(solo).position.starter,1);
  assert.equal(advanceRally(solo.position,2,'0:1'),null);
  assert.deepEqual(loadRace(saveRace(solo),options,'solo'),solo);
  assert.equal(loadRace(saveRace(solo),{...options,speed:'turbo'},'solo'),null);
});

test('pending online steering reconciles partial and lost acknowledgements without double counting', () => {
  const position = createRally(9);
  const digits = drive(position.runs[0]).path.slice(0,58);
  const queued = { start:0,digits };
  const id='rally.ABC123.1.1.9';
  const raw = JSON.stringify({ id, ...queued });
  assert.deepEqual(loadPendingRace(raw,id),queued);
  for (const bad of [null,'',raw+'1',JSON.stringify({id,start:0,digits:'2'.repeat(65)}),JSON.stringify({id,start:-1,digits:'1'})])
    assert.equal(loadPendingRace(bad,id),null);
  assert.equal(loadPendingRace(raw,id+'.1'),null);
  const expected = play(position,1,digits).runs[0];
  for (let n=0; n<=digits.length; n++) {
    const ack = play(position,1,digits.slice(0,n)).runs[0];
    assert.deepEqual(predictedRace(ack,queued),{run:expected,digits:digits.slice(n)});
  }
  const stale = play(position,1,'00').runs[0];
  assert.deepEqual(predictedRace(stale,queued),{run:stale,digits:''});
  assert.equal(predictedRace(position.runs[0],{ start:0,digits:'02' }).digits,'');
});
