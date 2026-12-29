import assert from 'node:assert/strict';
import test from 'node:test';
import {
  candidates, createSudoku, restoreSudoku, stepSudoku, sudokuHint, sudokuView,
} from '../lib/sudoku.js';

const wire = value => JSON.parse(JSON.stringify(value));
const levels = ['easy', 'medium', 'hard'];
const digits = [1,2,3,4,5,6,7,8,9];
const cells = Array.from({ length: 81 }, (_, i) => i);
const publicKeys = [
  'game','starter','turn','solo','level','board','givens','owners','points','mistakes',
  'winner','draw','wrong','last','attempts','bonus',
].sort();

const groups = [];
for (let n = 0; n < 9; n++) {
  const corner = 27 * Math.floor(n/3) + 3*(n%3);
  const steps = digits.map(d => d-1);
  groups.push(steps.map(i => n*9+i), steps.map(i => i*9+n),
    steps.map(i => corner + 9*Math.floor(i/3) + i%3));
}
const neighbors = cells.map(i => [...new Set(groups.filter(group => group.includes(i)).flat())]);

function choices(board, index) {
  if (board[index]) return [];
  const used = new Set(neighbors[index].map(i => board[i]));
  return digits.filter(d => !used.has(d));
}

// Independent backtracking solver. Search for a second completion even once
// the engine's solution has been found.
function completions(givens) {
  const board = givens.slice(), found = [];
  function search() {
    let best, index;
    for (const i of cells) {
      if (board[i]) continue;
      const options = choices(board,i);
      if (!options.length) return;
      if (!best || options.length < best.length) {
        best = options;
        index = i;
        if (options.length === 1) break;
      }
    }
    if (!best) {
      for (const group of groups) assert.equal(new Set(group.map(i=>board[i])).size,9);
      found.push(board.slice());
      return;
    }
    for (const d of best) {
      board[index] = d;
      search();
      board[index] = 0;
      if (found.length > 1) return;
    }
  }
  search();
  return found;
}

// Deduce the easy moves independently, then try hidden singles. Hard puzzles
// must still have unresolved squares after both techniques are exhausted.
function grade(givens) {
  const board = givens.slice();
  let hiddenNeeded = false;
  while (board.includes(0)) {
    const choicesByCell = cells.map(i => choices(board,i));
    const single = choicesByCell.findIndex(list => list.length === 1);
    if (single >= 0) {
      board[single] = choicesByCell[single][0];
      continue;
    }
    hiddenNeeded = true;
    let moved = false;
    find: for (const group of groups) {
      for (const d of digits) {
        const available = group.filter(i => choicesByCell[i].includes(d));
        if (available.length !== 1) continue;
        board[available[0]] = d;
        moved = true;
        break find;
      }
    }
    if (!moved) return 'hard';
  }
  return hiddenNeeded ? 'medium' : 'easy';
}

function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function frozen(state) {
  assert.ok(Object.isFrozen(state));
  for (const value of Object.values(state)) {
    if (!Array.isArray(value)) continue;
    assert.ok(Object.isFrozen(value));
    assert.throws(() => { value[0] = -1; }, TypeError);
  }
}

function verifyView(state, bonus = 0) {
  const view = sudokuView(state);
  assert.deepEqual(Object.keys(view).sort(), publicKeys);
  const { moves, solution, ...fields } = state;
  assert.equal(solution.length, 81);
  assert.deepEqual(view, { ...fields, attempts: moves.length, bonus });
}

test('Sudoku options, defaults, candidate boundaries and invalid random samples', () => {
  const p = createSudoku();
  assert.equal(p.game, 'sudoku');
  assert.equal(p.solo, true);
  assert.equal(p.level, 'easy');
  assert.equal(p.turn, 1);
  assert.equal(p.last, -1);
  assert.deepEqual(p.moves, []);
  assert.deepEqual(p.board, p.givens);
  assert.deepEqual(p.owners, Array(81).fill(0));
  assert.deepEqual(p.points, [0,0]);
  assert.deepEqual(p.mistakes, [0,0]);
  frozen(p);
  for (const level of [null, 'expert', 'constructor', 1]) assert.throws(() => createSudoku(level), RangeError);
  for (const n of [null, '1', 0, 2, 1.5, 3]) assert.throws(() => createSudoku('easy',n), RangeError);
  for (const solo of [null, 1, 0, 'true']) assert.throws(() => createSudoku('medium',1,solo), RangeError);
  assert.throws(() => createSudoku('hard',1,false,null), RangeError);
  for (const sample of [1,-1,NaN,Infinity,'0.65']) {
    assert.throws(() => createSudoku('hard',2,false,()=>sample), RangeError);
  }
  for (const i of [null,-1,81,2.5,'1']) assert.deepEqual(candidates(p.board,i),[]);
  assert.deepEqual(candidates([],0),[]);
  assert.deepEqual(candidates(Array(81).fill(0),0),digits);
});

test('all 48 Sudoku templates are unique, graded, rotationally balanced and solvable by hints alone', () => {
  const seen = new Set();
  for (const level of levels) for (let n = 0; n < 16; n++) {
    let p = createSudoku(level,1,true,() => (n+.5)/16);
    const clues = p.givens.filter(Boolean).length;
    assert.equal(clues, ({easy:42,medium:32,hard:26})[level] + n%5);
    seen.add(p.givens.join(''));
    assert.ok(groups.every(group => group.some(i=>p.givens[i]) && group.some(i=>!p.givens[i])));
    for (const i of cells) {
      assert.equal(!p.givens[i], !p.givens[80-i]);
      assert.deepEqual(candidates(p.board,i),choices(p.board,i));
    }
    assert.deepEqual(completions(p.givens), [p.solution]);
    assert.equal(grade(p.givens), level);
    while (!p.winner) {
      const h = sudokuHint(p);
      assert.ok(h && h.reason.length > 0 && h.reason.length <= 100);
      assert.equal(p.board[h.index],0);
      assert.equal(p.solution[h.index],h.digit);
      p = stepSudoku(p,h.index*10+h.digit);
      assert.equal(p.turn,1);
      assert.equal(p.points[0],p.moves.length);
    }
    assert.equal(p.winner,1);
    assert.equal(p.moves.length,81-clues);
    assert.deepEqual(p.board,p.solution);
    assert.equal(sudokuHint(p),null);
    verifyView(p);
    assert.deepEqual(restoreSudoku(wire(p)),p);
  }
  assert.equal(seen.size,48);
});

test('Sudoku generates varied, reproducible games without changing the grade', () => {
  for (const level of levels) {
    const random = randomSource(4567);
    const replay = randomSource(4567);
    const seen = new Set();
    for (let n = 0; n < 200; n++) {
      const p = createSudoku(level,2,false,random);
      assert.deepEqual(p, createSudoku(level,2,false,replay));
      seen.add(p.givens.join(''));
      if (n < 12) assert.equal(grade(p.givens),level);
    }
    assert.equal(seen.size,200);
  }
});

test('hard hints explain linked eliminations and adapt to moves made out of order', () => {
  const random = randomSource(123);
  for (let n = 0; n < 16; n++) {
    let p = createSudoku('hard',1,true,() => (n+.5)/16);
    // Puzzles 5 and 9 have two-step deductions on the normal hint path.
    const follow = n === 5 ? 8 : n === 9 ? 26 : 0;
    for (let k = 0; k < follow; k++) {
      const h = sudokuHint(p);
      p = stepSudoku(p,h.index*10+h.digit);
    }
    if (n === 5) assert.match(sudokuHint(p).reason, /row 1.*2 and 4.*box 2.*3/);
    if (n === 9) assert.match(sudokuHint(p).reason, /box 3.*5.*column 8.*row 7.*5.*box 7.*7/);
    while (!p.winner) {
      const h = sudokuHint(p);
      assert.equal(p.board[h.index],0);
      assert.equal(h.digit,p.solution[h.index]);
      const others = cells.filter(i => i !== h.index && !p.board[i]);
      const i = others.length ? others[Math.floor(random()*others.length)] : h.index;
      p = stepSudoku(p,10*i+p.solution[i]);
    }
  }
});

test('wrong Sudoku guesses leave the cell open, immutable saves and public views hide answers', () => {
  const p = createSudoku('medium',1,true);
  const i = p.board.indexOf(0);
  const given = p.board.findIndex(Boolean);
  const move = i*10+p.solution[i];
  for (const illegal of [null,true,undefined,-1,0,NaN,Infinity,i*10,810,i+.2,String(move),[move],{},1n,Symbol('a'),given*10+1]) {
    assert.equal(stepSudoku(p,illegal),null);
  }
  const wrong = stepSudoku(p, i*10+p.solution[i]%9+1);
  assert.equal(wrong.wrong,true);
  assert.equal(wrong.turn,1);
  assert.equal(wrong.last,i);
  assert.deepEqual(wrong.mistakes,[1,0]);
  assert.deepEqual(wrong.board,p.board);
  assert.deepEqual(restoreSudoku(wire(wrong)),wrong);
  const right = stepSudoku(wrong,move);
  assert.equal(right.wrong,false);
  assert.equal(right.owners[i],1);
  assert.equal(stepSudoku(right,move),null);
  assert.equal(stepSudoku(right, i*10+1),null);
  assert.equal(p.board[i],0);
  assert.deepEqual(p.moves,[]);
  for (const state of [p,wrong,right]) {
    frozen(state);
    frozen(sudokuView(state));
    verifyView(state);
    const source = { ...wire(state), privateField: 'private' };
    const published = sudokuView(source);
    assert.equal('privateField' in published,false);
    source.board.fill(8);
    assert.deepEqual(published.board,state.board);
  }
});

test('Sudoku duels score each completed row, column and box once, including wins and ties', () => {
  const endings = new Set(), awards = new Set();
  for (const level of levels) for (const first of [1,2]) for (let n=0;n<16;n++) {
    let p = createSudoku(level,first,false,()=>(n+.5)/16);
    let seat = first;
    const totals = [0,0], mistakes = [0,0];
    const empty = cells.filter(i=>!p.board[i]);
    assert.equal(sudokuHint(p),null);
    for (const [k,index] of empty.entries()) {
      const answer = p.solution[index];
      if (n%3 === 0 && k%5 === 0) {
        p = stepSudoku(p,index*10+answer%9+1);
        mistakes[seat-1]++;
        assert.equal(p.wrong,true);
        assert.deepEqual(p.mistakes,mistakes);
        assert.deepEqual(p.points,totals);
        assert.equal(p.owners[index],0);
        verifyView(p);
        seat = 3-seat;
      }
      assert.equal(p.turn,seat);
      const completed = groups.filter(group=>group.includes(index) && group.every(i=>i===index || p.board[i])).length;
      awards.add(completed);
      totals[seat-1] += 1+completed;
      p = stepSudoku(p,index*10+answer);
      assert.equal(p.owners[index],seat);
      assert.deepEqual(p.points,totals);
      verifyView(p,completed);
      if (k%12===0) assert.deepEqual(restoreSudoku(wire(p)),p);
      seat = 3-seat;
    }
    assert.equal(totals[0]+totals[1],empty.length+27);
    assert.equal(p.draw,totals[0]===totals[1]);
    assert.equal(p.winner,p.draw?0:totals[0]>totals[1]?1:2);
    endings.add(p.winner);
    assert.equal(stepSudoku(p,1),null);
    assert.deepEqual(restoreSudoku(wire(p)),p);
  }
  assert.deepEqual(endings,new Set([0,1,2]));
  assert.deepEqual(awards,new Set([0,1,2,3]));
});

test('Sudoku rejects malformed saves, contradictions, tampered answers and impossible histories', () => {
  const p = createSudoku('medium',2,false);
  const index = p.board.indexOf(0);
  const next = stepSudoku(p,10*index+p.solution[index]);
  const given = p.board.findIndex(Boolean);
  for (const invalid of [null,0,'abc',{},[],sudokuView(next)]) assert.equal(restoreSudoku(invalid),null);
  for (const alter of [
    s=>s.game='snake', s=>s.level='easy', s=>s.level='impossible', s=>s.starter=1, s=>s.turn=2,
    s=>s.solo=true, s=>s.moves='moves', s=>s.moves.push(s.moves[0]), s=>s.moves.push(null),
    s=>s.givens.pop(), s=>s.givens=Array(81).fill(0), s=>s.givens=Array(81).fill(2),
    s=>s.givens=s.solution.slice(), s=>s.givens[given]=10, s=>s.givens[given]='5',
    s=>s.solution[index]=s.solution[index]%9+1, s=>s.solution=null, s=>s.solution.length--,
    s=>s.points[1]++, s=>s.board[index]=0, s=>s.owners[index]=1, s=>s.wrong=true,
    s=>s.draw=true, s=>s.mistakes[0]++, s=>s.winner=2, s=>s.last=given,
  ]) {
    const record = wire(next);
    alter(record);
    assert.equal(restoreSudoku(record),null,String(alter));
  }
  assert.deepEqual(restoreSudoku({ ...next, extra:42 }),next);
});
