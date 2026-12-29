import assert from 'node:assert/strict';
import test from 'node:test';
import { JUMPS, createLadders, restoreLadders, stepLadders } from '../lib/ladders.js';

const copy = value => JSON.parse(JSON.stringify(value));

test('Snakes & Ladders validates seats, starters and exact die values', () => {
  for (const bad of [0, 1, 2.5, 5, null, '3', NaN]) assert.throws(() => createLadders(bad), RangeError);
  for (const bad of [0, 1.5, '1', 4, null, NaN]) assert.throws(() => createLadders(3,bad), RangeError);
  const start = createLadders();
  assert.deepEqual(start.squares,[0,0]);
  assert.equal(start.turn,1);
  assert.equal(start.last,null);
  assert.deepEqual(restoreLadders(copy(start)), start);
  for (const die of [-1, 0, 1.5, '3', 7, NaN, Infinity, {}, 'roll', null]) assert.equal(stepLadders(start,die), null);
  assert.throws(() => start.squares.push(1));
});

test('the board has six disjoint ladders and six disjoint snakes', () => {
  const ends = new Set();
  let up = 0, down = 0;
  for (const [square, end] of Object.entries(JUMPS)) {
    const from = Number(square);
    for (const n of [from,end]) {
      assert.ok(Number.isInteger(n) && n > 1 && n < 100);
      assert.equal(ends.has(n),false);
      ends.add(n);
    }
    if (from < end) up++; else down++;
  }
  assert.equal(up,6);
  assert.equal(down,6);
});

test('all four players may occupy the same square, even after a six', () => {
  let board = createLadders(4,3);
  for (const turn of [3,4,1,2]) {
    assert.equal(board.turn, turn);
    board = stepLadders(board,6);
    assert.deepEqual(board.last,{seat:turn, die:6, from:0, landing:6, to:6, reason:'walk'});
  }
  assert.deepEqual(board.squares,[6,6,6,6]);
  assert.equal(board.turn,3);
  board = stepLadders(board,2);
  assert.deepEqual(board.squares,[6,6,31,6]);
  assert.equal(board.last.reason,'ladder');
});

test('a missed finish costs one turn, an exact finish locks the board', () => {
  let board = createLadders();
  for (const die of [2,3,5,6,6,1]) {
    board = stepLadders(board,die);
    board = stepLadders(board,1);
  }
  assert.equal(board.squares[0],99);
  const high = stepLadders(board,2);
  assert.equal(high.turn,2);
  assert.deepEqual(high.last,{seat:1,die:2,from:99,landing:99,to:99,reason:'overshoot'});
  assert.equal(high.winner,0);
  assert.equal(high.squares[0],99);
  const end = stepLadders(stepLadders(high,1),1);
  assert.equal(end.winner,1);
  assert.equal(end.turn,1);
  assert.equal(end.draw,false);
  assert.equal(end.last.reason,'finish');
  assert.equal(stepLadders(end,1),null);
  assert.equal(restoreLadders({...end,moves:[...end.moves,1]}),null);
  assert.deepEqual(restoreLadders(copy(end)),end);
  assert.throws(() => { end.last.to = 1; });
});

test('restored positions must agree with the complete roll history', () => {
  const valid = stepLadders(stepLadders(createLadders(),2),5);
  assert.deepEqual(restoreLadders(copy(valid)),valid);
  for (const bad of [null,0,{},'{}',[],{...valid,game:'ludo'},{...valid,starter:2},{...valid,turn:2},
    {...valid,count:1},{...valid,winner:2},{...valid,draw:true},{...valid,moves:[2,7]},
    {...valid,squares:[5,40]},{...valid,last:null},{...valid,last:{...valid.last,reason:'ladder'}},
    {...valid,last:{...valid.last,seat:1}}, {...valid,moves:Array(16385).fill(1)}]) {
    assert.equal(restoreLadders(bad),null);
  }
});

test('seeded 2–4 player rounds exercise every jump and every possible starter', () => {
  const jumps = new Set();
  let seed = 39343;
  for (let count=2;count<=4;count++) {
    for (let starter=1;starter<=count;starter++) {
      for (let r=0;r<20;r++) {
        let board = createLadders(count,starter);
        while (!board.winner) {
          assert.ok(board.moves.length < 2000);
          seed = (1664525 * seed + 1013904223) >>> 0;
          const die = (seed>>>16)%6+1;
          const before = board;
          const seat = board.turn;
          const start = board.squares[seat-1];
          const landing = start+die>100 ? start : start+die;
          const to = JUMPS[landing] ?? landing;
          if (to !== landing) jumps.add(landing);
          board = stepLadders(board,die);
          assert.equal(board.last.to,to);
          assert.equal(board.squares[seat-1],to);
          assert.equal(before.squares[seat-1],start);
          assert.equal(board.turn,to===100 ? seat : seat%count+1);
          assert.equal(board.moves.length,before.moves.length+1);
        }
        assert.equal(board.squares[board.winner-1],100);
        assert.deepEqual(restoreLadders(copy(board)),board);
      }
    }
  }
  assert.deepEqual(jumps,new Set(Object.keys(JUMPS).map(Number)));
});
