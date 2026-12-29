import assert from "node:assert/strict";
import test from "node:test";
import { checkerMoves, checkersKey, createCheckers, legalCheckers, stepCheckers } from "../lib/checkers.js";
import { createReversi, discCounts, legalReversi, reversiFlips, stepReversi } from "../lib/reversi.js";
import { advanceDisc, previousDiscTurn, restoreDisc, startDisc } from "../lib/discLocal.js";
import { chooseDisc, discMoves } from "../lib/discBot.js";

const move = (a,b) => 64*a+b;
const sorted = values => values.slice().sort((a,b)=>a-b);
const random = seed => () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function arrangement(pieces, turn=1) {
  const board = Array(64).fill(0);
  for (const [square,value] of Object.entries(pieces)) {
    assert.equal(((square>>3)+(square&7))%2,1);
    board[square]=value;
  }
  return {...createCheckers(turn),board,recent:[checkersKey(board,turn)]};
}

function leaves(board, depth) {
  if (!depth) return 1;
  let total=0;
  for (const move of discMoves(board)) {
    const next=advanceDisc(board,move);
    total+=leaves(next,next.chain>=0 ? depth : depth-1);
  }
  return total;
}
test("Opening move trees count complete turns, including every branch of a multiple jump",()=>{
  const depths=[1,2,3,4,5,6];
  assert.deepEqual(depths.map(d=>leaves(createCheckers(),d)),[7,49,302,1469,7361,36768]);
  assert.deepEqual(depths.map(d=>leaves(createReversi(),d)),[4,12,56,244,1396,8200]);
  assert.deepEqual(legalReversi(createReversi(2)).map(m=>m.cell),[19,26,37,44]);
  assert.equal(leaves(createCheckers(2),5),7361);
});

test("Checkers forces a capture across the board and locks the same piece while preserving both forks",()=>{
  const start=arrangement({40:1,46:1,33:2,17:2,19:2});
  assert.deepEqual(legalCheckers(start),[move(40,26)]);
  assert.equal(stepCheckers(start,move(46,37)),null);
  const fork=stepCheckers(start,move(40,26));
  assert.equal(fork.chain,26);
  assert.equal(fork.turn,1);
  assert.equal(fork.last.captured,33);
  assert.equal(fork.board[33],0);
  assert.equal(start.board[33],2);
  assert.deepEqual(sorted(legalCheckers(fork)),[move(26,8),move(26,12)]);
  assert.equal(stepCheckers(fork,move(46,37)),null);
  for (const target of [8,12]) {
    const end=stepCheckers(fork,move(26,target));
    assert.equal(end.turn,2);
    assert.equal(end.chain,-1);
    assert.equal(end.board[target],1);
    assert.equal(end.board[(26+target)/2],0);
  }
});

test("Crowns end a turn, kings can then jump in reverse, and a trapped player loses",()=>{
  const board=arrangement({17:1,10:2,12:2});
  const next=stepCheckers(board,move(17,3));
  assert.equal(next.chain,-1);
  assert.equal(next.turn,2);
  assert.ok(next.last.crowned);
  assert.equal(next.board[3],3);
  assert.deepEqual(checkerMoves(next.board,1),[move(3,21)]);
  const king=stepCheckers(arrangement({3:3,12:2}),move(3,21));
  assert.equal(king.reason,"captured");
  assert.equal(king.winner,1);
  assert.equal(king.last.crowned,false);
  assert.deepEqual(legalCheckers(king),[]);
  const stuck=stepCheckers(arrangement({62:1,55:2,44:1}),move(44,35));
  assert.equal(stuck.reason,"blocked");
  assert.equal(stuck.winner,1);
  const backwards=move(26,44);
  assert.equal(stepCheckers(arrangement({26:1,35:2}),backwards),null);
  assert.equal(stepCheckers(arrangement({26:3,35:2}),backwards).winner,1);
});

test("Checkers draws on the third occurrence or after 40 quiet king moves apiece",()=>{
  let p=arrangement({56:3,7:4});
  const cycle=[move(56,49),move(7,14),move(49,56),move(14,7)];
  for (const m of cycle) p=stepCheckers(p,m);
  assert.ok(!p.draw);
  for (const m of cycle) p=stepCheckers(p,m);
  assert.equal(p.reason,"repetition");
  assert.ok(p.draw);
  assert.equal(chooseDisc(p),null);
  const safe=arrangement({56:3,7:4,40:1});
  const almost={...safe,recent:Array.from({length:80},(_,i)=>"before"+i)};
  assert.equal(stepCheckers(almost,move(56,49)).reason,"quiet");
  const reset=stepCheckers(almost,move(40,33));
  assert.ok(!reset.draw);
  assert.equal(reset.recent.length,1);
});

test("Reversi captures along eight rays, stops at gaps and never wraps between edges",()=>{
  const board=Array(64).fill(0);
  const offsets=[-9,-8,-7,-1,1,7,8,9];
  for (const n of offsets) { board[27+n]=2; board[27+2*n]=1; }
  const p=stepReversi({...createReversi(),board},27);
  assert.deepEqual(sorted(p.last.flips),offsets.map(d=>27+d));
  assert.deepEqual(discCounts(p.board),[17,0]);
  assert.equal(p.winner,1);
  assert.equal(p.reason,"stuck");
  assert.equal(p.passed,0);
  assert.deepEqual(legalReversi(p),[]);
  assert.equal(stepReversi(p,0),null);
  const gap=Array(64).fill(0);
  gap[8]=gap[6]=2;
  gap[9]=gap[4]=1;
  assert.deepEqual(reversiFlips(gap,1,7),[]);
  assert.deepEqual(reversiFlips(gap,1,8),[]);
});

test("A full 32–32 Reversi board is a tie after counting the final placement and capture",()=>{
  const board=Array(64).fill(2);
  board[0]=0;
  for (let i=2;i<32;i++) board[i]=1;
  const end=stepReversi({...createReversi(),board},0);
  assert.deepEqual(discCounts(end.board),[32,32]);
  assert.equal(end.winner,0);
  assert.ok(end.draw);
  assert.equal(end.reason,"full");
  assert.deepEqual(end.last.flips,[1]);
});

// Independent slow oracles: enumerate destination pairs in Checkers, and
// look back from existing friendly endpoints in Reversi.
function pairs(p) {
  const quiet=[],captures=[];
  const owner=v=>v%2 ? 1 : 2;
  for (let from=0;from<64;from++) {
    const piece=p.board[from];
    if (!piece || owner(piece)!==p.turn || (p.chain>=0 && p.chain!==from)) continue;
    for (let to=0;to<64;to++) {
      if (p.board[to]) continue;
      const dy=(to>>3)-(from>>3);
      if (Math.abs((to%8)-(from%8))!==Math.abs(dy) || piece===1&&dy>0 || piece===2&&dy<0) continue;
      if (Math.abs(dy)===1 && p.chain<0) quiet.push(move(from,to));
      if (Math.abs(dy)===2) {
        const middle=p.board[(from+to)/2];
        if (middle && owner(middle)!==p.turn) captures.push(move(from,to));
      }
    }
  }
  return captures.length ? captures : quiet;
}
function brackets(board,seat) {
  const choices=new Map();
  for (let from=0;from<64;from++) {
    if (board[from]!==seat) continue;
    for (const delta of [-9,-8,-7,-1,1,7,8,9]) {
      const enemies=[];
      for (let to=from+delta;to>=0 && to<64;to+=delta) {
        if (Math.abs((to%8)-((to-delta)%8))>1 || board[to]===seat) break;
        if (!board[to]) {
          if (enemies.length) choices.set(to,[...(choices.get(to)??[]),...enemies]);
          break;
        }
        enemies.push(to);
      }
    }
  }
  return choices;
}

for (const game of ["checkers","reversi"]) {
  test(game+" · compare 60 complete legal games with independent move generation, verify saves and undo",()=>{
    const rng=random(55);
    let extra=0;
    for (let episode=0;episode<60;episode++) {
      let p=startDisc(game,1+episode%2);
      let lastTurn=null, humanTurn=null;
      while (!p.winner && !p.draw) {
        assert.ok(p.moves.length<1200);
        const options=discMoves(p);
        assert.ok(options.length);
        if (game==="checkers") assert.deepEqual(sorted(options),pairs(p));
        else {
          const expected=brackets(p.board,p.turn);
          assert.deepEqual(options,sorted([...expected.keys()]));
          for (const {cell,flips} of legalReversi(p)) assert.deepEqual(sorted(flips),sorted(expected.get(cell)));
        }
        if (!(p.chain>=0)) {
          lastTurn=p;
          if (p.turn===1) humanTurn=p;
        }
        const move=options[Math.floor(rng()*options.length)];
        const next=advanceDisc(p,move);
        assert.ok(Object.isFrozen(next.board) && Object.isFrozen(next.moves));
        if (next.chain>=0 || next.passed) {
          extra++;
          assert.equal(next.turn,p.turn);
          if (next.passed) assert.equal(brackets(next.board,next.passed).size,0);
          assert.deepEqual(previousDiscTurn(next,false),lastTurn);
          assert.deepEqual(previousDiscTurn(next,true),humanTurn);
          assert.deepEqual(restoreDisc(game,JSON.parse(JSON.stringify(next))),next);
        }
        if (p.chain>=0 && next.chain<0 && !next.winner) assert.deepEqual(previousDiscTurn(next,false),lastTurn);
        p=next;
      }
      assert.deepEqual(restoreDisc(game,JSON.parse(JSON.stringify(p))),p);
      assert.equal(previousDiscTurn(p,false),null);
      assert.equal(discMoves(p).length,0);
      assert.equal(chooseDisc(p,"hard"),null);
      if (game==="reversi") {
        assert.equal(brackets(p.board,1).size+brackets(p.board,2).size,0);
        const [a,b]=discCounts(p.board);
        assert.equal(p.winner,a===b ? 0 : a>b ? 1 : 2);
      } else if (!p.draw) assert.deepEqual(pairs(p),[]);
    }
    assert.ok(extra>0);
  });

  test(game+" · reject bad moves, forged boards, wrong games and invented results",()=>{
    const p=startDisc(game,2);
    const m=discMoves(p)[0];
    for (const invalid of [null,true,String(m),[],[m],-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER,{},undefined]) {
      assert.equal(advanceDisc(p,invalid),null);
    }
    const next=advanceDisc(p,m);
    assert.equal(advanceDisc(next,m),null);
    assert.equal(previousDiscTurn(next,true),null);
    for (const invalid of [
      {turn:p.turn},{winner:1},{last:null},{moves:[]},{moves:[-1]}, {draw:true},{board:p.board},
      game==="checkers"?{chain:m&63}:{passed:1},
    ]) assert.equal(restoreDisc(game,{...next,...invalid}),null);
    assert.equal(restoreDisc(game==="checkers"?"reversi":"checkers",next),null);
    assert.throws(()=>startDisc(game,3),RangeError);
    for (const level of ["easy","medium","hard"]) {
      assert.ok(discMoves(p).includes(chooseDisc(p,level,()=>.5,80)));
    }
  });
}

test("The Checkers bot avoids a losing fork and the Reversi bot chooses optimal final margins",()=>{
  const fork=arrangement({26:1,17:2,19:2,3:2});
  assert.equal(chooseDisc(fork,"hard"),move(26,8));
  const rng=random(13);
  function margin(p,seat) {
    if (p.winner || p.draw) {
      const [a,b]=discCounts(p.board);
      return seat===1 ? a-b : b-a;
    }
    const scores=discMoves(p).map(cell=>margin(stepReversi(p,cell),seat));
    return p.turn===seat ? Math.max(...scores) : Math.min(...scores);
  }
  for (let i=0;i<8;i++) {
    let p=createReversi();
    while (!p.winner && !p.draw && p.moves.length<55) p=stepReversi(p,chooseDisc(p,"easy",rng));
    if (p.winner || p.draw) continue;
    const best=chooseDisc(p,"hard",rng,3000);
    assert.equal(margin(stepReversi(p,best),p.turn),margin(p,p.turn));
  }
});
