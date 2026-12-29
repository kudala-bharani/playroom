import assert from 'node:assert/strict';
import test from 'node:test';
import { newWords, playWords, loadWords } from '../lib/wordLocal.ts';
import { extendTrail, readTrail, readTrailDraft, spelling, traceTrail } from '../lib/trailInput.ts';
import { createTrails, stepTrails, trailsView } from '../lib/trails.js';
import { VAULT_LIMIT } from '../lib/vault.js';
import { vaultWords } from '../lib/vaultWords.js';

const sizes = [4,5,6];
const games = ['vault','trails'];
const modes = ['solo','local'];

function reload(match) {
  const saved = JSON.stringify(match);
  const result = loadWords(saved,match.position,match.mode);
  assert.deepEqual(result,match);
  return result;
}

function reject(match, ...alterations) {
  for (const alter of alterations) {
    const saved = JSON.parse(JSON.stringify(match));
    alter(saved);
    assert.equal(loadWords(JSON.stringify(saved),match.position,match.mode),null,String(alter));
  }
}

function replay(match) {
  const { mode, position } = match;
  const puzzle = position.game === 'trails' ? 'theme' : 'answer';
  const next = reload(newWords(position,mode,match));
  assert.notEqual(next.position[puzzle],position[puzzle]);
  assert.deepEqual(next.position.moves,[]);
  assert.deepEqual(next.position.points,[0,0]);
  assert.deepEqual(next.scores,match.scores);
  return next;
}

// Choose words without any correctly placed letters to create an even score.
function misses(position) {
  const { size, answer } = position;
  const words = Object.keys(vaultWords).filter(word =>
    word.length === size && [...word].every((letter, i) => letter !== answer[i]));
  assert.ok(words.length >= VAULT_LIMIT);
  return words.slice(0,VAULT_LIMIT);
}

function finishWithStarter(match) {
  const { position } = match;
  if (position.game === 'vault') return reload(playWords(match,position.answer));
  // Give the starter the longest remaining word and the other player the shortest.
  const order = position.routes.slice().sort((a,b) => a.split('.').length-b.split('.').length);
  while (order.length) {
    const move = order.length%2 ? order.shift() : order.pop();
    const next = reload(playWords(match,move));
    if (order.length) assert.deepEqual(next.scores,match.scores);
    assert.equal(playWords(next,move),next);
    match = next;
  }
  return match;
}

test('solo and same-device words reload, restart unfinished puzzles and alternate completed rounds at every size', t => {
  // Immediate repeats must be avoided even if the generator keeps choosing index zero.
  t.mock.method(Math,'random',() => 0);
  for (const game of games) for (const size of sizes) for (const mode of modes) {
    let match = reload(newWords({ game, size },mode));
    const totals = [0,0,0];
    for (let round=1; round<=3; round++) {
      const { position } = match;
      const starter = mode === 'local' && round%2 === 0 ? 2 : 1;
      assert.equal(match.round,round);
      assert.equal(match.mode,mode);
      assert.equal(position.game,game);
      assert.equal(position.size,size);
      assert.equal(position.solo,mode === 'solo');
      assert.equal(position.starter,starter);
      assert.equal(position.turn,starter);
      assert.deepEqual(match.scores,totals);
      for (const bad of [null,undefined,{},[],1,'','-','0.0.0','ABC']) assert.equal(playWords(match,bad),match);
      const move = game === 'vault' ? misses(position)[0] : position.routes[0];
      const partial = reload(playWords(match,move));
      assert.equal(partial.position.turn,mode === 'solo' ? 1 : 3-starter);
      assert.deepEqual(partial.position.moves,[move]);
      assert.deepEqual(position.moves,[]);
      assert.equal(playWords(partial,move),partial);
      const restart = replay(partial);
      assert.equal(restart.round,round);
      assert.equal(restart.position.turn,starter);
      const ended = finishWithStarter(restart);
      assert.equal(ended.round,round);
      assert.equal(ended.position.winner,starter);
      assert.equal(ended.position.draw,false);
      if (mode === 'local') totals[starter-1]++;
      assert.deepEqual(ended.scores,totals);
      assert.equal(playWords(ended,move),ended);
      if (mode === 'local') {
        reject(ended,s => { s.scores = [0,0,round]; });
      }
      match = replay(ended);
      assert.equal(match.round,round+1);
    }
  }
});

test('exhausted Vault guesses and tied Trails duels count once, while solo results leave the tally alone', t => {
  t.mock.method(Math,'random',() => 0.5);
  for (const game of games) for (const mode of modes) {
    if (game === 'trails' && mode === 'solo') continue;
    let match = newWords({ game, size:4 },mode);
    for (const round of [1,2]) {
      const { position } = match;
      // This layout has two three-letter and two five-letter words.
      const moves = game === 'vault' ? misses(position) :
        position.routes.slice().sort((a,b) => a.split('.').length-b.split('.').length);
      for (const [i,move] of moves.entries()) {
        match = reload(playWords(match,move));
        assert.equal(match.position.draw,i === moves.length-1);
        assert.equal(match.position.winner,0);
        assert.deepEqual(match.scores,[0,0,mode === 'solo' ? 0 : round-1+Number(match.position.draw)]);
      }
      if (mode === 'local') reject(match,s => { s.scores = [round,0,0]; });
      assert.equal(playWords(match,position.answer ?? moves[0]),match);
      match = replay(match);
      assert.equal(match.round,round+1);
      assert.equal(match.position.starter,mode === 'local' && round === 1 ? 2 : 1);
    }
  }
});

test('local word saves reject mismatched setups, forged progress and impossible scores', () => {
  for (const game of games) for (const mode of modes) {
    const options = { game, size:5 };
    const start = newWords(options,mode);
    const match = playWords(start,game === 'vault' ? misses(start.position)[0] : start.position.routes[0]);
    const saved = JSON.stringify(match);
    for (const raw of [null,'','null','[','[]','{}','{"position":{}}']) assert.equal(loadWords(raw,options,mode),null);
    assert.equal(loadWords(saved,{ ...options, size:4 },mode),null);
    assert.equal(loadWords(saved,{ game:game === 'vault' ? 'trails' : 'vault', size:5 },mode),null);
    assert.equal(loadWords(saved,options,mode === 'solo' ? 'local' : 'solo'),null);
    reject(match,
      s=>s.mode='online', s=>s.round=0, s=>s.round=1.5, s=>s.round='1', s=>s.round=2**53,
      s=>s.scores=null, s=>s.scores.pop(), s=>s.scores[2]++, s=>s.scores[1]=0.2,
      s=>s.scores[0]=-1, s=>s.scores[0]='0', s=>s.position=null, s=>s.position.size=6,
      s=>s.position.solo=!s.position.solo, s=>s.position.game='other', s=>s.position.starter=2,
      s=>s.position.moves.push(s.position.moves[0]), s=>s.position.points[0]++, s=>s.position.winner=1);
    if (mode === 'local') reject(match,s=>s.round++,s=>{ s.round++; s.scores[0]++; });
    if (game === 'vault') reject(match,s=>s.position.answer='',s=>s.position.marks[0][0]=2);
    else reject(match,s=>s.position.routes=[],s=>s.position.owners.fill(0));
    assert.deepEqual(loadWords(JSON.stringify({ ...match, extra:1 }),options,mode),match);
  }
});

test('tracing in either direction gives live prefix feedback and submits the forward spelling once', () => {
  for (const size of sizes) {
    let position = createTrails(size,1,true,() => 0.31);
    for (const [index,word] of position.words.entries()) {
      const view = trailsView(position);
      const forward = position.routes[index].split('.').map(Number);
      const reversed = forward.slice().reverse();
      for (const path of [forward,reversed]) {
        const typed = path === forward ? word : [...word].reverse().join('');
        const before = path.slice();
        for (let end=1; end<path.length; end++) {
          const partial = readTrail(view,path.slice(0,end));
          assert.equal(partial.index,-1);
          assert.equal(partial.word,typed.slice(0,end));
          assert.equal(partial.move,'');
          assert.ok(partial.next >= 0);
          const candidate = view.words[partial.next];
          assert.ok(candidate.startsWith(partial.word) || candidate.endsWith([...partial.word].reverse().join('')));
        }
        const result = readTrail(view,path);
        assert.equal(result.word,typed);
        assert.equal(result.taken,false);
        assert.equal(result.index,index);
        assert.equal(result.next,index);
        assert.equal(spelling(view,result.move.split('.').map(Number)),word);
        assert.deepEqual(path,before);
      }
      position = stepTrails(position,readTrail(view,reversed).move);
      assert.equal(position.owners[index],1);
      for (const path of [forward,reversed]) {
        for (let j=1; j<path.length; j++) assert.equal(readTrail(trailsView(position),path.slice(0,j)).wrong,false);
        const found = readTrail(trailsView(position),path);
        assert.equal(found.index,index);
        assert.equal(found.taken,true);
        assert.equal(found.next,-1);
        assert.equal(found.move,'');
      }
    }
  }
});

test('taps restart after jumps, drags wait for neighbors and either can retrace to a previous letter', () => {
  const path = [0,1,7,13];
  for (const drag of [false,true]) {
    assert.deepEqual(extendTrail(5,[],0,drag),[0]);
    assert.equal(extendTrail(5,path,13,drag),path);
    assert.deepEqual(extendTrail(5,path,7,drag),[0,1,7]);
    assert.deepEqual(extendTrail(5,path,0,drag),[0]);
    assert.deepEqual(extendTrail(5,path,19,drag),[0,1,7,13,19]);
    for (const cell of [null,undefined,'0',NaN,0.5,-1,25]) assert.equal(extendTrail(5,path,cell,drag),path);
    assert.deepEqual(extendTrail(5,path,20,drag),drag ? path : [20]);
    assert.deepEqual(extendTrail(5,[4],5,drag),drag ? [4] : [5]);
    const full = [0,1,2,3,4,5];
    assert.deepEqual(extendTrail(6,full,11,drag),drag ? full : [11]);
    assert.deepEqual(extendTrail(6,full,2,drag),[0,1,2]);
  }
  assert.deepEqual(path,[0,1,7,13]);
});

test('fast swipes sample all horizontal, vertical and diagonal cells and backtrack without side hits', () => {
  for (const size of sizes) for (const dx of [-1,0,1]) for (const dy of [-1,0,1]) {
    if (!dx && !dy) continue;
    const x = dx < 0 ? size-1 : 0;
    const y = dy < 0 ? size-1 : 0;
    const expected = Array.from({ length:size },(_, i) => x+i*dx+(y+i*dy)*size);
    const start = [expected[0]];
    const x0 = x+0.5, y0 = y+0.5, x1 = x0+(size-1)*dx, y1 = y0+(size-1)*dy;
    const result = traceTrail(size,start,x0,y0,x1,y1);
    assert.deepEqual(result,expected);
    assert.deepEqual(traceTrail(size,result,x1,y1,x0,y0),start);
    assert.deepEqual(traceTrail(size,start,x0,y0,x1+3*dx,y1+3*dy),expected);
    // A captured pointer can leave and reenter the board between events.
    for (const jump of [70,90,10000]) {
      const farX = x0+jump*dx, farY = y0+jump*dy;
      assert.deepEqual(traceTrail(size,start,x0,y0,farX,farY),expected);
      assert.deepEqual(traceTrail(size,start,x0-jump*dx,y0-jump*dy,farX,farY),expected);
      assert.deepEqual(traceTrail(size,result,farX,farY,x0,y0),start);
    }
    assert.deepEqual(start,[expected[0]]);
  }
});

test('tiny pointer motion counts only inside a tile disk and skips corner grazes or outside events', () => {
  const path = [0];
  assert.equal(traceTrail(5,path,0.5,0.5,0.5,0.5),path);
  assert.equal(traceTrail(5,path,0.5,0.5,0.501,0.501),path);
  assert.equal(traceTrail(5,path,0.5,0.5,1.099,0.5),path);
  assert.deepEqual(traceTrail(5,path,1.099,0.5,1.101,0.5),[0,1]);
  assert.equal(traceTrail(5,path,0.5,0.5,1.2,1.2),path);
  assert.deepEqual(traceTrail(5,path,1.2,1.2,1.25,1.25),[0,6]);
  assert.equal(traceTrail(5,path,-1,-1,-2,7),path);
  assert.equal(traceTrail(5,path,-1,-100,-1,100),path);
  assert.equal(traceTrail(5,path,-100,5,100,5),path);
  assert.equal(traceTrail(5,path,0.5,0.5,-5,-5),path);
});

test('trail drafts restore only an unfinished path in its own puzzle, turn and seat', () => {
  const p = createTrails(5,1,true,()=>0.2);
  const view = trailsView(p);
  const cells=p.routes[0].split('.').map(Number);
  const data={id:'solo',at:0,seconds:38,paused:true,path:cells.slice(0,2),hintIndex:0,steps:1};
  const read=patch=>readTrailDraft(JSON.stringify({...data,...patch}),'solo',view);
  const resumed=read({});
  assert.deepEqual(resumed.path,data.path);
  assert.equal(resumed.seconds,38);
  assert.equal(resumed.paused,true);
  assert.equal(resumed.hint.index,0);
  assert.equal(resumed.hint.cells.length,1);
  for (const path of [cells,[0,0],[1,2,0],[1,3],[25],[.3],['1'],null,{}]) assert.deepEqual(read({path}).path,[]);
  for (const patch of [{id:'other'},{at:2}]) assert.deepEqual(read(patch),readTrailDraft(null,'solo',view));
  for (const steps of [-1,0,cells.length,1.5])assert.equal(read({steps}).hint.index,-1);
  assert.equal(read({hintIndex:'0'}).hint.index,-1);
  const room=readTrailDraft(JSON.stringify(data),'solo',{...view,solo:false});
  assert.deepEqual(room.path,data.path);
  assert.equal(room.paused,false);
  assert.equal(room.seconds,0);
  assert.equal(room.hint.index,-1);
  assert.deepEqual(readTrailDraft('bad','solo',view),readTrailDraft(null,'solo',view));
});
