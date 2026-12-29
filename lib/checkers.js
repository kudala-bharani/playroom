// English draughts, with one request per jump so players can choose a fork
// mid-turn. The first seat always moves up in canonical board coordinates.
/**
 * @typedef {1|2} Seat
 * @typedef {{seat:Seat, from:number, to:number, captured:number, crowned:boolean}} Jump
 * @typedef {''|'captured'|'blocked'|'repetition'|'quiet'} CheckersEnding
 * @typedef {Readonly<{
 *   game:'checkers', starter:Seat, turn:Seat, winner:0|Seat, draw:boolean, reason:CheckersEnding,
 *   board:number[], moves:number[], chain:number, recent:string[], last:Jump|null
 * }>} CheckersPosition
 */

// Light squares are permanently empty. The first two pieces are men and
// adding two promotes a man to a king without changing its seat.
/** @param {number} piece */
export function checkerOwner(piece) {
  return piece > 2 ? piece - 2 : piece;
}

/** @param {number} row @param {number} col */
function cell(row,col) {
  return row<0 || row>7 || col<0 || col>7 ? -1 : row*8+col;
}

const SQUARES=Array.from({length:64},(_,i)=>i).filter(i=>((i>>3)+(i&7))%2===1);
const DIAGONALS=Array.from({length:64},(_,i)=>{
  const x=i%8,y=i>>3;
  return [[-1,-1],[1,-1],[-1,1],[1,1]].map(([dx,dy])=>
    [cell(y+dy,x+dx),cell(y+2*dy,x+2*dx)]);
});

/** @param {number[]} board @param {Seat} seat @param {number} [chain] */
export function checkerMoves(board,seat,chain=-1) {
  /** @type {number[]} */
  const jumps=[];
  /** @type {number[]} */
  const simple=[];
  for (const i of chain>=0 ? [chain] : SQUARES) {
    const piece=board[i];
    if (checkerOwner(piece)!==seat) continue;
    const first=piece===2 ? 2 : 0;
    const stop=piece===1 ? 2 : 4;
    for (let d=first;d<stop;d++) {
      const [adjacent,far]=DIAGONALS[i][d];
      if (adjacent===-1) continue;
      if (board[adjacent]===0) {
        if (!jumps.length && chain<0) simple.push(i*64+adjacent);
      } else if (far!==-1 && !board[far] && checkerOwner(board[adjacent])!==seat) {
        jumps.push(i*64+far);
      }
    }
  }
  return jumps.length ? jumps : simple;
}

/** @param {number} move */
export function isJump(move) {
  return Math.abs((move>>6)-(move&63))>9;
}

/**
 * Apply an already generated move. Only stepCheckers accepts a raw user move.
 * @param {number[]} board @param {Seat} seat @param {number} move
 */
export function moveChecker(board,seat,move) {
  const from=move>>6,to=move&63;
  const captured=isJump(move)?(from+to)/2:-1;
  const next=board.slice();
  const crowned=board[from]<=2 && (seat===1 ? to<8 : to>=56);
  next[from]=0;
  if (captured>=0) next[captured]=0;
  next[to]=board[from]+(crowned?2:0);
  // Crowning ends the turn, even if the new king could jump backwards.
  const chain=captured>=0 && !crowned && checkerMoves(next,seat,to).length ? to : -1;
  return {board:next,chain,last:{seat,from,to,captured,crowned}};
}

/** @param {number[]} board @param {Seat} turn */
export function checkersKey(board,turn) {
  let key=String(turn);
  for (const i of SQUARES) key+=board[i];
  return key;
}

/** @param {CheckersPosition} p */
function seal(p) {
  Object.freeze(p.moves); Object.freeze(p.board); Object.freeze(p.recent);
  if (p.last) Object.freeze(p.last);
  return Object.freeze(p);
}

/** @param {Seat} starter */
export function createCheckers(starter=1) {
  if (starter!==1 && starter!==2) throw new RangeError("Choose a starting player");
  const board=Array(64).fill(0);
  for (const i of SQUARES) board[i]=i<24 ? 2 : i>=40 ? 1 : 0;
  return seal({
    game:"checkers",starter,turn:starter,winner:0,draw:false,reason:"",
    board,chain:-1,moves:[],recent:[checkersKey(board,starter)],last:null,
  });
}

/** @param {CheckersPosition} p */
export function legalCheckers(p) {
  return p.winner || p.draw ? [] : checkerMoves(p.board,p.turn,p.chain);
}

/** @param {CheckersPosition} p @param {unknown} move @returns {CheckersPosition|null} */
export function stepCheckers(p,move) {
  if (p?.game!=="checkers" || typeof move!=="number" || !legalCheckers(p).includes(move)) return null;
  const {board,chain,last}=moveChecker(p.board,p.turn,move);
  const turn=chain!==-1 ? p.turn : p.turn===1 ? 2 : 1;
  // Only reversible moves by kings can bring a position back. Keep at most
  // the history since the most recent jump or move by an uncrowned piece.
  const key=checkersKey(board,turn);
  const recent=last.captured!==-1 || p.board[last.from]<=2 ? [key] : [...p.recent,key];
  /** @type {CheckersEnding} */
  let reason="";
  if (chain===-1 && !checkerMoves(board,turn).length) {
    reason=board.some(piece=>checkerOwner(piece)===turn)?"blocked":"captured";
  } else if (recent.indexOf(key)<recent.lastIndexOf(key) && recent.filter(k=>k===key).length===3) {
    reason="repetition";
  } else if (recent.length>=81) reason="quiet";
  return seal({
    game:"checkers",starter:p.starter,board,turn,chain,last,moves:[...p.moves,move],recent,reason,
    winner:reason==="blocked" || reason==="captured" ? p.turn : 0,draw:reason==="repetition" || reason==="quiet",
  });
}
