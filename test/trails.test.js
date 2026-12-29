import assert from 'node:assert/strict';
import test from 'node:test';
import { TRAIL_WORDS } from '../lib/trailWords.js';
import { adjacent, createTrails, restoreTrails, stepTrails, trailHint, trailsView } from '../lib/trails.js';

const wire = state => JSON.parse(JSON.stringify(state));
const sizes = [4,5,6];
const themes = Object.keys(TRAIL_WORDS);
const publicKeys = [
  'game','size','starter','turn','solo','theme','board','words','moves','owners','points','winner','draw',
].sort();

function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function frozen(state) {
  assert.ok(Object.isFrozen(state));
  for (const value of Object.values(state)) if (Array.isArray(value)) {
    assert.ok(Object.isFrozen(value));
    assert.throws(() => { value[0] = -1; }, TypeError);
  }
}

function verifyPath({ board, size }, word, path) {
  assert.equal(path.length, word.length);
  assert.equal(new Set(path).size, path.length);
  for (const [i, cell] of path.entries()) {
    assert.ok(Number.isInteger(cell) && cell >= 0 && cell < board.length);
    assert.equal(board[cell], word[i]);
    if (!i) continue;
    const dx = cell%size - path[i-1]%size;
    const dy = Math.floor(cell/size) - Math.floor(path[i-1]/size);
    assert.ok([1,2].includes(dx*dx + dy*dy));
  }
}

function verifyBoard(position) {
  const { board, size, theme, words, routes } = position;
  assert.equal(board.length, size*size);
  assert.ok(board.every(letter => /^[A-Z]$/.test(letter)));
  assert.equal(words.length, 2*size-4);
  assert.equal(new Set(words).size, words.length);
  assert.ok(new Set(words.map(word => word.length)).size >= 2);
  const cells = new Set(), midpoints = new Set();
  for (const [i, word] of words.entries()) {
    assert.ok(TRAIL_WORDS[theme].split(' ').includes(word));
    const path = routes[i].split('.').map(Number);
    verifyPath(position, word, path);
    for (const [k, cell] of path.entries()) {
      assert.ok(!cells.has(cell));
      cells.add(cell);
      if (!k) continue;
      // Crossing diagonals have the same midpoint.
      const point = [cell%size + path[k-1]%size, Math.floor(cell/size) + Math.floor(path[k-1]/size)].join(',');
      assert.ok(!midpoints.has(point));
      midpoints.add(point);
    }
  }
  assert.equal(cells.size, board.length);
}

test('Word Trails options, deterministic rematches and bounded constant random sources', () => {
  const p = createTrails();
  assert.equal(p.game,'trails');
  assert.equal(p.size,5);
  assert.equal(p.solo,true);
  assert.equal(p.turn,1);
  assert.equal(p.starter,1);
  assert.deepEqual(p.points,[0,0]);
  assert.deepEqual(p.owners,Array(6).fill(0));
  assert.deepEqual(p.moves,[]);
  assert.equal(p.winner,0);
  assert.equal(p.draw,false);
  for (const bad of [null,'4',3,7,4.5,NaN,Infinity]) assert.throws(() => createTrails(bad), RangeError);
  for (const bad of [null,'1',0,2,1.5,3]) assert.throws(() => createTrails(4,bad), RangeError);
  for (const bad of [null,1,0,'true']) assert.throws(() => createTrails(6,1,bad), RangeError);
  assert.throws(() => createTrails(4,1,false,null), RangeError);
  assert.throws(() => createTrails(4,1,false,Math.random,1), RangeError);
  for (const invalid of [1,-1,NaN,Infinity,'0.65']) {
    assert.throws(() => createTrails(5,2,false,() => invalid), RangeError);
  }
  for (const size of sizes) for (const sample of [0,0.5,1-Number.EPSILON]) {
    let calls = 0;
    const constant = () => { assert.ok(++calls < 250); return sample; };
    const first = createTrails(size,1,true,constant);
    assert.deepEqual(first,createTrails(size,1,true,() => sample));
    const second = createTrails(size,1,true,() => sample,first.theme);
    assert.notEqual(first.theme,second.theme);
    verifyBoard(first);
    verifyBoard(second);
  }
});

test('adjacency covers all eight directions and never wraps between rows', () => {
  for (const size of sizes) {
    for (let a=0; a<size*size; a++) for (let b=0; b<size*size; b++) {
      const dx = a%size - b%size, dy = Math.floor(a/size) - Math.floor(b/size);
      assert.equal(adjacent(size,a,b),[1,2].includes(dx*dx+dy*dy));
    }
    for (const bad of [-1,0.5,'0',null,NaN,Infinity,size*size]) {
      assert.equal(adjacent(size,bad,0),false);
      assert.equal(adjacent(size,size*size-1,bad),false);
    }
  }
  for (const size of [null,'4',3,5.5,7]) assert.equal(adjacent(size,0,1),false);
});

test('every bank supports immediate claims from either direction without ambiguous prefixes', () => {
  for (const [theme, list] of Object.entries(TRAIL_WORDS)) {
    const pool = list.split(' ');
    assert.equal(pool.length,new Set(pool).size);
    assert.ok(theme.length <= 14);
    for (const word of pool) {
      assert.match(word,/^[A-Z]{3,6}$/);
      for (const other of pool) if (word !== other) {
        for (const spelling of [word,[...word].reverse().join('')]) {
          assert.ok(!other.startsWith(spelling) && !other.endsWith(spelling),theme + ' ' + word + ' vs ' + other);
        }
      }
    }
  }
});

test('every theme and length mix generates a full, noncrossing solution with playable solo hints', () => {
  const random = randomSource(82419);
  for (const size of sizes) for (const [t, theme] of themes.entries()) {
    const mixes = new Set();
    for (const mix of [0.1,0.3,0.6,0.9]) {
      const samples = [(t+0.5)/themes.length, mix];
      let p = createTrails(size,1,true,() => samples.shift() ?? random());
      assert.equal(p.theme,theme);
      mixes.add(p.words.map(word => word.length).sort().join(''));
      verifyBoard(p);
      let score = 0;
      for (const [i,word] of p.words.entries()) {
        const hint = trailHint(p,i);
        verifyPath(p,word,hint);
        const move = hint.join('.');
        assert.equal(move,p.routes[i]);
        p = stepTrails(p,move);
        assert.equal(p.turn,1);
        assert.equal(p.owners[i],1);
        score += word.length;
        assert.deepEqual(p.points,[score,0]);
        assert.equal(trailHint(p,i),null);
        assert.equal(stepTrails(p,move),null);
      }
      assert.equal(p.winner,1);
      assert.equal(p.draw,false);
      assert.equal(score,size*size);
      assert.deepEqual(restoreTrails(wire(p)),p);
    }
    assert.equal(mixes.size,size === 5 ? 4 : 3);
  }
});

test('public letters alone suffice for complete duels, with both starters, winners and ties', () => {
  const random = randomSource(51378), replay = randomSource(51378);
  const endings = new Set(), boards = new Set();
  let alternatives = 0;
  for (const size of sizes) for (const starter of [1,2]) for (let t=0; t<90; t++) {
    let p = createTrails(size,starter,false,random);
    assert.deepEqual(p,createTrails(size,starter,false,replay));
    const board = p.board.join('');
    assert.ok(!boards.has(board));
    boards.add(board);
    const totals = [0,0], owners = p.words.map(() => 0);
    let seat = starter;
    for (let i=p.words.length-1; i>=0; i--) {
      assert.equal(p.turn,seat);
      assert.ok(!p.winner && !p.draw);
      const view = trailsView(p);
      assert.deepEqual(Object.keys(view).sort(),publicKeys);
      const hint = trailHint(view,i);
      verifyPath(view,view.words[i],hint);
      const move = hint.join('.');
      if (move !== p.routes[i]) alternatives++;
      const previous = p.words[i+1];
      const chains = previous && p.words[i].includes(previous.at(-1));
      totals[seat-1] += p.words[i].length + (chains ? 3 : 0);
      owners[i] = seat;
      p = stepTrails(p,move);
      assert.deepEqual(p.points,totals);
      assert.deepEqual(p.owners,owners);
      assert.equal(p.moves[p.moves.length-1],move);
      assert.equal(trailHint(trailsView(p),i),null);
      if (t < 3) assert.deepEqual(restoreTrails(wire(p)),p);
      seat = 3-seat;
    }
    assert.equal(p.draw,totals[0]===totals[1]);
    assert.equal(p.winner,p.draw ? 0 : totals[0]>totals[1] ? 1 : 2);
    assert.equal(stepTrails(p,p.moves[0]),null);
    assert.deepEqual(restoreTrails(wire(p)),p);
    endings.add(p.winner);
  }
  assert.deepEqual(endings,new Set([0,1,2]));
  assert.ok(alternatives > 0);
});

// B E E A
// E L T N
// A F F L
// R E W O
const garden = {
  game:'trails', size:4, starter:2, turn:2, solo:false, theme:'Garden path',
  board:[...'BEEAELTNAFFLREWO'], words:['BEE','ANT','LEAF','FLOWER'],
  routes:['0.1.2','3.7.6','5.4.8.9','10.11.15.14.13.12'],
  points:[0,0], owners:[0,0,0,0], moves:[], winner:0, draw:false,
};

test('a word can follow any matching path and share tiles with other words, but only score once', () => {
  const p = restoreTrails(garden);
  const bee = stepTrails(p,'0.1.4');
  assert.deepEqual(bee.points,[0,3]);
  assert.equal(stepTrails(bee,'0.1.2'),null);
  const leaf = stepTrails(bee,'5.4.8.9');
  // LEAF uses the last E in BEE, so it earns three more points.
  assert.deepEqual(leaf.points,[7,3]);
  assert.equal(leaf.turn,2);
  assert.deepEqual(restoreTrails(wire(leaf)),leaf);
  for (const state of [p,bee,leaf]) {
    frozen(state);
    const source = { ...wire(state), privateField:'future' };
    const view = trailsView(source);
    frozen(view);
    assert.deepEqual(Object.keys(view).sort(),publicKeys);
    for (const key of ['words','board','owners','points','moves']) {
      source[key].fill(-1);
      assert.deepEqual(view[key],state[key]);
    }
  }
  assert.deepEqual(p,garden);
});

test('invalid moves do not consume turns, even if the letters would spell a target', () => {
  const p = restoreTrails(garden);
  for (const bad of [
    undefined,null,1,true,NaN,{},['0.1.2'],Symbol('x'),1n,'','.','0.1','0.1.1','0.2.1','0.1.13',
    '0.1.5','2.1.0','0.1.2.3','0.1.16','0.1.-1','0.1.2.','0.1.02','0..1.2','.1.2','00.1.2',
    ' 0.1.2','0.1.2\n','0.1.+2','0.1.2e0','0.1.0x2','0.1.NaN','0.1.2.3.7.6.5','0.'.repeat(1000),
  ]) assert.equal(stepTrails(p,bad),null);
  for (const index of [-1,4,0.5,'1',null,NaN]) assert.equal(trailHint(p,index),null);
  assert.deepEqual(p,garden);
});

test('restoring checks the solution, theme, replay, turn, score and result', () => {
  const p = stepTrails(restoreTrails(garden),'0.1.4');
  for (const bad of [null,0,'game',{},[],trailsView(p)]) assert.equal(restoreTrails(bad),null);
  for (const alter of [
    s=>s.game='vault', s=>s.size=5, s=>s.size='4', s=>s.starter=1, s=>s.solo=true, s=>s.turn=2,
    s=>s.theme='constructor', s=>s.theme='Colors', s=>s.words[1]='BEE', s=>s.words[1]='APE',
    s=>s.words.pop(), s=>s.words=null, s=>s.board.pop(), s=>s.board[0]='b', s=>s.board[2]='EE',
    s=>s.board[2]=null, s=>s.board[2]=['E'], s=>s.routes[0]='0.1.4', s=>s.routes[0]='0.2.1',
    s=>s.routes.pop(), s=>s.moves[0]=null, s=>s.moves.push('0.1.2'), s=>s.moves=Array(9).fill('0.1.4'),
    s=>s.moves.pop(), s=>s.points[1]++, s=>s.points.push(0), s=>s.owners[0]=1, s=>s.owners=[],
    s=>s.winner=2, s=>s.draw=true,
  ]) {
    const record = wire(p);
    alter(record);
    assert.equal(restoreTrails(record),null,String(alter));
  }
  assert.deepEqual(restoreTrails({ ...p, unknown:1 }),p);
});
