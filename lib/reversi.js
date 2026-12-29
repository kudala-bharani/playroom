// Reversi uses the same seat numbers throughout a match. The dark side
// opens and swaps seats with light on a rematch.
/**
 * @typedef {1|2} Seat
 * @typedef {{cell:number,flips:number[],seat:Seat}} Placement
 * @typedef {Readonly<{
 *   game:'reversi', starter:Seat, turn:Seat, winner:0|Seat, draw:boolean, reason:''|'full'|'stuck',
 *   board:number[], moves:number[], passed:0|Seat, last:Placement|null
 * }>} ReversiPosition
 */

const DELTAS=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
// The rays stop at the edge. Each needs room for another disc and a closer.
const RAYS=Array.from({length:64},(_,i)=>DELTAS.map(([dx,dy])=>{
  const ray=[];
  for (let x=(i&7)+dx,y=(i>>3)+dy;x>=0&&x<8&&y>=0&&y<8;x+=dx,y+=dy) ray.push(y*8+x);
  return ray;
}).filter(ray=>ray.length>=2));

/** @param {number[]} board @param {Seat} seat @param {number} cell */
export function reversiFlips(board,seat,cell) {
  /** @type {number[]} */
  const flips=[];
  if (!Number.isInteger(cell) || cell<0 || cell>=64 || board[cell]) return flips;
  const other=3-seat;
  for (const ray of RAYS[cell]) {
    if (board[ray[0]]!==other) continue;
    let end=1;
    while (end<ray.length && board[ray[end]]===other) end++;
    if (end<ray.length && board[ray[end]]===seat) {
      for (let j=0;j<end;j++) flips.push(ray[j]);
    }
  }
  return flips;
}

/** @param {number[]} board @param {Seat} seat */
export function reversiMoves(board,seat) {
  const choices=[];
  for (let cell=0;cell<64;cell++) {
    if (board[cell]) continue;
    const flips=reversiFlips(board,seat,cell);
    if (flips.length) choices.push({cell,flips});
  }
  return choices;
}

/** @param {number[]} board @param {Seat} seat @param {number} cell @param {number[]} flips */
export function placeDisc(board,seat,cell,flips) {
  const next=board.slice();
  next[cell]=seat;
  for (const i of flips) next[i]=seat;
  return next;
}

/** @param {number[]} board */
export function discCounts(board) {
  let one=0,two=0;
  for (const value of board) {
    if (value===1) one++;
    else if (value===2) two++;
  }
  return [one,two];
}

/** @param {ReversiPosition} p */
function seal(p) {
  Object.freeze(p.moves); Object.freeze(p.board);
  if (p.last) { Object.freeze(p.last.flips); Object.freeze(p.last); }
  return Object.freeze(p);
}

/** @param {Seat} starter */
export function createReversi(starter=1) {
  if (starter!==1 && starter!==2) throw new RangeError("Choose a starting player");
  const board=Array(64).fill(0);
  board[27]=board[36]=3-starter;
  board[28]=board[35]=starter;
  return seal({
    game:"reversi",starter,turn:starter,winner:0,draw:false,reason:"",
    board,passed:0,moves:[],last:null,
  });
}

/** @param {ReversiPosition} p */
export function legalReversi(p) {
  return p.winner || p.draw ? [] : reversiMoves(p.board,p.turn);
}

/** @param {ReversiPosition} p @param {unknown} cell @returns {ReversiPosition|null} */
export function stepReversi(p,cell) {
  if (p?.game!=="reversi" || p.winner || p.draw || typeof cell!=="number") return null;
  const flips=reversiFlips(p.board,p.turn,cell);
  if (!flips.length) return null;
  const board=placeDisc(p.board,p.turn,cell,flips);
  const last={seat:p.turn,cell,flips};
  const moves=[...p.moves,cell];
  const other=p.turn===1 ? 2 : 1;
  const pass=!reversiMoves(board,other).length;
  if (pass && !reversiMoves(board,p.turn).length) {
    const [a,b]=discCounts(board);
    return seal({ game:"reversi",starter:p.starter,turn:other,board,moves,last,passed:0,
      reason:a+b===64 ? "full" : "stuck",winner:a===b?0:a>b?1:2,draw:a===b });
  }
  return seal({game:"reversi",starter:p.starter,board,last,moves,turn:pass?p.turn:other,
    winner:0,draw:false,reason:"",passed:pass?other:0});
}
