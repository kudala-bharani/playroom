import { checkerOwner, checkerMoves, isJump, legalCheckers, stepCheckers } from "./checkers.js";
import { legalReversi, reversiMoves, stepReversi } from "./reversi.js";

/**
 * @typedef {import('./checkers.js').CheckersPosition|import('./reversi.js').ReversiPosition} Position
 * @typedef {"easy"|"medium"|"hard"} Level
 */

const WIN=100000;
const STOP=Symbol("search limit");
const corners=[0,7,56,63];
const neighbors=Array.from({length:64},(_,i)=>{
  const list=[];
  for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
    const x=(i&7)+dx,y=(i>>3)+dy;
    if ((dx||dy)&&x>=0&&x<8&&y>=0&&y<8) list.push(8*y+x);
  }
  return list;
});
const edge=(i)=>i<8 || i>=56 || (i&7)===0 || (i&7)===7;
const nextCorner=(i)=>corners.find(c=>neighbors[c].includes(i));

/** @param {import('./reversi.js').ReversiPosition} p @param {number} n */
function valueReversi(p,n) {
  const {board:b,turn}=p;
  let open=0,material=0,frontier=0,positional=0;
  for (let i=0;i<64;i++) {
    if (!b[i]) { open++; continue; }
    const side=b[i]===turn?1:-1;
    material+=side;
    if (neighbors[i].some(j=>!b[j])) frontier+=side;
    if (edge(i)) positional+=side*6;
  }
  // A corner anchors a permanent run along both edges. Until it's occupied,
  // each neighboring square is a potential entry point for the other side.
  for (const c of corners) {
    if (!b[c]) {
      for (const i of neighbors[c]) {
        if (b[i]) positional-=(b[i]===turn?1:-1)*(edge(i)?34:72);
      }
    } else {
      const sign=b[c]===turn?1:-1;
      positional+=165*sign;
      for (const delta of [c&7?-1:1,c>=56?-8:8]) {
        for (let j=1;j<7 && b[c+delta*j]===b[c];j++) positional+=sign*13;
      }
    }
  }
  const mobility=n-reversiMoves(b,turn===1?2:1).length;
  return positional+mobility*(open<10?6:11)-frontier*4+material*(open<10?9:open<21?2:-1);
}

/** @param {import('./checkers.js').CheckersPosition} p @param {number} n */
function valueCheckers(p,n) {
  const {board:b,turn}=p;
  const total=b.reduce((s,v)=>s+Number(!!v),0);
  const end=total<=8;
  let score=0, material=0;
  const mine=[],theirs=[];
  for (let i=0;i<64;i++) {
    if (!b[i]) continue;
    const owner=checkerOwner(b[i]),king=b[i]>2;
    const sign=owner===turn ? 1 : -1;
    const x=i&7,y=i>>3;
    const forward=owner===1?7-y:y;
    const central=7-Math.abs(3.5-x)-Math.abs(3.5-y);
    const wall=x===0||x===7;
    const power=king?(end?192:168):100;
    material+=power*sign;
    (sign===1 ? mine : theirs).push(i);
    let bonus=central*(king?4:1);
    if (!king) {
      bonus+=forward*(end?6:3);
      if (forward===6) bonus+=10;
      if (!forward && !end) bonus+=10;
      if (wall) bonus+=3;
      if (forward>0) {
        const behind=i+(owner===1?8:-8);
        if (x>0 && checkerOwner(b[behind-1])===owner) bonus+=3;
        if (x<7 && checkerOwner(b[behind+1])===owner) bonus+=3;
      }
    }
    score+=bonus*sign;
  }
  if (end && material!==0 && mine.length && theirs.length) {
    // Chase when ahead and make the stronger side work when behind.
    let distance=0;
    for (const x of mine) for (const y of theirs)
      distance+=Math.abs((x&7)-(y&7))+Math.abs((x>>3)-(y>>3));
    score-=Math.sign(material)*Math.round(6*distance/(mine.length*theirs.length));
  }
  const mobility=n-checkerMoves(b,turn===1?2:1).length;
  return material+score+mobility*3;
}

/** @param {Position} p */
export function discMoves(p) {
  return p.game==="checkers" ? legalCheckers(p) : legalReversi(p).map(m=>m.cell);
}

/** @param {Position} p @param {number} m */
function priority(p,m) {
  if (p.game==="checkers") {
    const target=m&63;
    return (isJump(m)?15:0)+(p.board[m>>6]<=2 && (target<8 || target>55)?30:0)
      -Math.abs((target&7)-3.5);
  }
  if (corners.includes(m)) return 200;
  const near=nextCorner(m);
  return near!==undefined && !p.board[near] ? -60 : edge(m) ? 8 : 0;
}

/**
 * The score is always from the side to move. A checkers continuation or an
 * automatic Reversi pass can give the same player the next decision.
 * Keep the last complete iteration if a slower device runs out of time.
 * @param {Position} position @param {Level} difficulty @param {()=>number} random
 * @param {number} milliseconds @returns {number|null}
 */
export function chooseDisc(position,difficulty="medium",random=Math.random,milliseconds=640) {
  const root=discMoves(position);
  if (!root.length) return null;
  if (root.length===1) return root[0];
  const sample=()=>Math.min(.999999,Math.max(0,random()||0));
  if (difficulty==="easy") return root[Math.floor(sample()*root.length)];
  // Vary equivalent openings. Stable sorting still searches captures and
  // corners first, and the evaluation always decides between unequal moves.
  for (let i=root.length-1;i>0;i--) {
    const j=Math.floor(sample()*(i+1));
    [root[i],root[j]]=[root[j],root[i]];
  }
  const checkers=position.game==="checkers";
  const left=checkers ? position.board.filter(Boolean).length : 60-position.moves.length;
  const hard=difficulty==="hard";
  const depth=hard ? (checkers ? left<=7?11:8 : left<=10?left:6) : (checkers?3:2);
  const nodeCap=hard ? 48000 : 2400;
  const until=performance.now()+milliseconds;
  let nodes=0;
  const presort=(p,moves)=>moves.sort((a,b)=>priority(p,b)-priority(p,a));
  presort(position,root);
  let best=root[0];

  /** @param {Position} p @param {number} move */
  function after(p,move) {
    return p.game==="checkers" ? stepCheckers(p,move) : stepReversi(p,move);
  }
  /** @param {Position} p @param {number} remaining @param {number} alpha @param {number} beta @param {number} ply */
  function search(p,remaining,alpha,beta,ply) {
    if (++nodes>nodeCap || ((nodes&127)===0 && performance.now()>until)) throw STOP;
    if (p.winner) {
      const margin=p.game==="reversi"?Math.abs(p.board.reduce((sum,v)=>sum+(v===1?1:v===2?-1:0),0)):0;
      return (p.winner===p.turn?1:-1)*(WIN-ply+margin*100);
    }
    if (p.draw) return 0;
    const moves=discMoves(p);
    const extend=p.game==="checkers" && isJump(moves[0]) && (p.chain!==-1 || remaining>-4);
    if (remaining<=0 && !extend)
      return p.game==="checkers"?valueCheckers(p,moves.length):valueReversi(p,moves.length);
    let value=-Infinity;
    for (const m of presort(p,moves)) {
      const q=after(p,m);
      if (!q) continue;
      const d=remaining-Number(q.game==="reversi" || q.chain===-1);
      const result=p.turn===q.turn ? search(q,d,alpha,beta,ply+1) : -search(q,d,-beta,-alpha,ply+1);
      if (result>value) value=result;
      if (value>alpha) alpha=value;
      if (alpha>=beta) break;
    }
    return value;
  }

  try {
    for (let d=1;d<=depth;d++) {
      let high=-Infinity;
      let candidate=best;
      for (const m of root) {
        const q=after(position,m);
        if (!q) continue;
        const remaining=d-Number(q.game==="reversi" || q.chain===-1);
        const score=q.turn===position.turn ? search(q,remaining,high,Infinity,1) : -search(q,remaining,-Infinity,-high,1);
        if (score>high) { high=score; candidate=m; }
      }
      best=candidate;
      root.splice(root.indexOf(best),1);
      root.unshift(best);
      if (high>=WIN-40 && checkers) break;
    }
  } catch (error) {
    if (error!==STOP) throw error;
  }
  return best;
}
