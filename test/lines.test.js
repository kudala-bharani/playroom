import assert from 'node:assert/strict';
import test from 'node:test';
import { createLines, linesMove, legalLines, stepLines, chooseLines, restoreLines, linesView,
  LINE_CARDS, LINE_SIDE, WILD_OFFSET } from '../lib/lines.js';

const copy = value => JSON.parse(JSON.stringify(value));
const first = () => 0;
const ordered = () => createLines(1,null,()=>.9999);
function replay(moves) {
  return moves.reduce((p,move) => stepLines(p,move,first), ordered());
}

test('each suit occurs once per row and column, even after a repeated shuffle', () => {
  const board = ordered();
  const next = createLines(2,board,()=>.9999);
  assert.notDeepEqual(board.tiles, next.tiles);
  assert.equal(next.turn,2);
  const suits = LINE_CARDS.map((_,i)=>i);
  for (const p of [board,next]) {
    for (let k=0;k<LINE_SIDE;k++) {
      assert.deepEqual(suits.map(i=>p.tiles[k*LINE_SIDE+i]).sort(), suits);
      assert.deepEqual(suits.map(i=>p.tiles[i*LINE_SIDE+k]).sort(), suits);
    }
    assert.deepEqual(p.cards,[0,1,2]);
    assert.equal(legalLines(p).length,WILD_OFFSET);
    assert.deepEqual(restoreLines(copy(p)),p);
  }
  for (const seat of [0,1.5,'1',3,null]) assert.throws(()=>createLines(seat), RangeError);
  for (const draw of [-1,1,Infinity,NaN]) assert.throws(()=>createLines(1,null,()=>draw), RangeError);
});

test('only public tiles, cards and played moves are sent to the other player', () => {
  const p = replay([1,63]);
  const visible = linesView(p);
  const {deal,draws,...publicFields} = p;
  assert.deepEqual(visible,publicFields);
  assert.equal(deal.length,3);
  assert.equal(draws.length,2);
  assert.equal('deal' in visible,false);
  assert.equal('draws' in visible,false);
  assert.equal('deck' in visible,false);
  assert.deepEqual(legalLines(visible),legalLines(p));
  for (const field of ['owners','tiles','cards','wild','line','moves']) {
    assert.notEqual(visible[field],p[field]);
    assert.throws(()=>visible[field].push(4));
  }
});

test('cards replace in place, taken tiles and implicit Wild spending are rejected', () => {
  const p = ordered();
  assert.equal(linesMove(p,0),0);
  assert.equal(linesMove(p,0,true),null);
  assert.equal(linesMove(p,3),null);
  assert.equal(linesMove(p,3,true),39);
  const normal = stepLines(p,0,first);
  assert.deepEqual(p.cards,[0,1,2]);
  assert.deepEqual(normal.cards,[3,1,2]);
  assert.equal(normal.turn,2);
  assert.equal(normal.owners[0],1);
  assert.equal(stepLines(normal,0),null);
  assert.equal(stepLines(normal,36),null);
  assert.equal(stepLines(p,3),null);
  const special = stepLines(p,39,()=>assert.fail('Wild must not draw a new card'));
  assert.deepEqual(special.cards,p.cards);
  assert.deepEqual(special.wild,[false,true]);
  assert.equal(special.last,3);
  assert.equal(special.owners[3],1);
  const both = stepLines(special,40);
  assert.deepEqual(both.wild,[false,false]);
  assert.equal(stepLines(both,41),null);
  for (const invalid of [-1,1.5,NaN,'0',true,72,84,Infinity,null,{},[]]) assert.equal(stepLines(p,invalid),null);
});

const wins = [
  [[1,63,2,0,3,6,40],[1,2,3,4]],
  [[49,21,18,0,1,2,3,40,6,7,8],[3,8,13,18]],
  [[39,54,1,0,2,6,7,8,11,12],[0,6,12,18]],
  [[21,45,50,1,0,2,3,6,7],[0,7,14,21]],
];

test('four directions win, including a Wild finish', () => {
  for (const [moves,line] of wins) {
    const p = replay(moves);
    assert.deepEqual(p.line,line);
    assert.equal(p.winner,moves.length%2 ? 1 : 2);
    assert.equal(p.draw,false);
    assert.ok(line.every(cell=>p.owners[cell]===p.winner));
    assert.equal(stepLines(p,25),null);
    assert.equal(chooseLines(p,'hard'),null);
    assert.deepEqual(legalLines(p),[]);
    assert.deepEqual(restoreLines(copy(p)),p);
  }
});

test('stronger opponents spot immediate wins and legal blocks', () => {
  for (const level of ['medium','hard']) {
    for (const [moves] of wins) {
      const before = replay(moves.slice(0,-1));
      const winning = moves.at(-1);
      assert.equal(chooseLines(linesView(before),level,first),winning);
      const earlier = replay(moves.slice(0,-2));
      if (winning < WILD_OFFSET) assert.equal(chooseLines(earlier,level,first),winning);
    }
  }
});

test('a full board with no line is a draw and empty suits retire as needed', () => {
  const path = [50,33,18,0,1,2,3,40,6,7,8,11,12,13,16,17,21,22,23,26,27,28,29,9,31,19,
    5,24,10,32,15,20,25,30,34,35];
  let board = ordered();
  for (const move of path) {
    assert.ok(legalLines(board).includes(move));
    assert.equal(board.draw,false);
    assert.equal(board.winner,0);
    const open = board.tiles.filter((_,i)=>!board.owners[i]);
    assert.ok(board.cards.every(card=>open.includes(card)));
    assert.equal(board.cards.length,Math.min(3,new Set(open).size));
    board = stepLines(board,move,first);
  }
  assert.equal(board.draw,true);
  assert.equal(board.winner,0);
  assert.deepEqual(board.cards,[]);
  assert.deepEqual(board.line,[]);
  assert.deepEqual(restoreLines(copy(board)),board);
  assert.equal(chooseLines(board),null);
});

test('saved boards must be possible, including each past draw', () => {
  const p = replay([1,63,2]);
  const corrupt = copy(p);
  corrupt.owners[12]=2;
  for (const invalid of [null,0,{},[],corrupt,{...p,starter:3},{...p,draw:true},{...p,winner:1},
    {...p,last:0},{...p,turn:1},{...p,tiles:Array(36).fill(2)},{...p,tiles:p.tiles.slice(1)},
    {...p,deal:[3,3,3]},{...p,deal:[0,1,6]},{...p,wild:[true,true]},{...p,line:[1,2,3]},
    {...p,moves:[1,1,2]},{...p,draws:[0,-1,1]},{...p,draws:[]},{...p,cards:[0,2]},
    {...p,game:'chess'},linesView(p)]) assert.equal(restoreLines(invalid),null);
});

test('bots at every level always return playable moves and finish legal games', () => {
  let seed = 8871;
  const random = () => ((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for (const level of ['easy','medium','hard']) {
    for (let game=0;game<8;game++) {
      let p = createLines(game%2 ? 1 : 2,null,random);
      while (!p.winner && !p.draw) {
        const move = chooseLines(linesView(p),level,random);
        assert.ok(legalLines(p).includes(move));
        p = stepLines(p,move,random);
        assert.ok(p.moves.length<=36);
        assert.equal(new Set(p.cards).size,p.cards.length);
      }
      assert.deepEqual(restoreLines(copy(p)),p);
    }
  }
});
