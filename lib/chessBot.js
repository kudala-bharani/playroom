import {
  ChessBoard, chessFrom, chessTo, chessPromotion, chessUci, createChess,
} from './chess.js';

/** @typedef {import('./chess.js').ChessPosition} ChessPosition */
/** @typedef {'easy'|'medium'|'hard'} ChessLevel */

const START = createChess().board;
const MATE = 100_000;
const VALUE = [0, 100, 320, 335, 505, 940, 20_000];
const PHASE = [0, 0, 1, 1, 2, 4, 0];
const PASSED = [0, 0, 7, 16, 30, 55, 95, 0];
const DIAGONAL = [-17, -15, 15, 17];
const STRAIGHT = [-16, -1, 1, 16];

// A few center-control and development choices keep the first moves varied
// and fast. Start searching as soon as either player takes a different path.
const OPENINGS = new Map([
  ['', ['e2e4', 'd2d4', 'e2e4', 'c2c4', 'g1f3']],
  ['e2e4', ['e7e5', 'c7c5', 'e7e6', 'c7c6']],
  ['d2d4', ['d7d5', 'g8f6']],
  ['c2c4', ['e7e5', 'g8f6', 'c7c5']],
  ['g1f3', ['d7d5', 'g8f6']],
  ['e2e4 e7e5', ['g1f3', 'b1c3']],
  ['e2e4 c7c5', ['g1f3', 'b1c3', 'c2c3']],
  ['e2e4 e7e6', ['d2d4']],
  ['e2e4 c7c6', ['d2d4']],
  ['d2d4 d7d5', ['c2c4', 'g1f3']],
  ['d2d4 g8f6', ['c2c4', 'g1f3']],
  ['e2e4 e7e5 g1f3', ['b8c6', 'g8f6']],
  ['e2e4 c7c5 g1f3', ['b8c6', 'd7d6', 'e7e6']],
  ['d2d4 d7d5 c2c4', ['e7e6', 'c7c6', 'd5c4']],
]);

// Material plus square values from White's point of view. Reflect ranks
// for Black. The king wants shelter early and central activity late.
const MIDDLE = new Int16Array(7 * 128);
const END = new Int16Array(7 * 128);
for (let row = 0; row < 8; row++) {
  for (let file = 0; file < 8; file++) {
    const square = 16 * row + file;
    const forward = 7 - row;
    const center = 7 - Math.abs(3.5 - row) - Math.abs(3.5 - file);
    const centralFile = 3.5 - Math.abs(3.5 - file);
    const shelter = !forward && (file === 6 || file === 2 || file === 1);
    const mid = [
      0, centralFile * 4 + forward * 2 + (centralFile >= 2 && forward >= 3 ? 13 : 0),
      center * 12 - 44, center * 5 - 18, forward === 6 ? 16 : centralFile * 2,
      center * 2 - 7 - Math.max(0, forward - 2) * 3,
      shelter ? 35 : -7 * center - 10 * forward,
    ];
    const late = [
      0, forward * 8 + centralFile * 2, center * 8 - 30, center * 4 - 14,
      forward === 6 ? 21 : centralFile, center * 4 - 10, center * 12 - 35,
    ];
    for (let piece = 1; piece <= 6; piece++) {
      const material = piece === 6 ? 0 : VALUE[piece];
      MIDDLE[piece * 128 + square] = material + mid[piece];
      END[piece * 128 + square] = material + late[piece];
    }
  }
}

/**
 * @param {number[]} own @param {number[]} enemy
 * @param {number} files @param {number} side @param {number} phase
 */
function pawnStructure(own, enemy, files, side, phase) {
  let bonus = 0;
  for (const pawn of own) {
    const bit = 1 << (pawn & 7);
    if (!(files & ((bit << 1) | (bit >> 1)))) bonus -= 12;
    let passed = true;
    for (const rival of enemy) {
      if (Math.abs((rival & 7) - (pawn & 7)) <= 1 && (pawn - rival) * side > 1) {
        passed = false;
        break;
      }
    }
    if (passed) {
      const rank = side > 0 ? 7 - (pawn >> 4) : pawn >> 4;
      bonus += PASSED[rank] * (1 - phase / 40);
    }
  }
  return bonus;
}

/** @param {ChessBoard} board */
function evaluate(board) {
  const { cells, whiteKing, blackKing } = board;
  let middle = 0, end = 0, phase = 0, activity = 0;
  let whiteFiles = 0, blackFiles = 0, whiteBishops = 0, blackBishops = 0;
  let whiteCount = 0, blackCount = 0;
  const whitePawns = [], blackPawns = [], rooks = [];
  for (let square = 0; square < 120; square++) {
    const piece = cells[square];
    if (!piece) continue;
    const side = piece > 0 ? 1 : -1;
    const type = piece * side;
    const index = type * 128 + (side > 0 ? square : square ^ 112);
    middle += side * MIDDLE[index];
    end += side * END[index];
    phase += PHASE[type];
    if (type === 6) {
      if ((square & 7) < 3 || (square & 7) > 4) {
        const front = square - 16 * side;
        for (let file = -1; file <= 1; file++) if (cells[front + file] === side) middle += side * 8;
      }
      continue;
    }
    if (side > 0) whiteCount++;
    else blackCount++;
    if (type === 1) {
      const bit = 1 << (square & 7);
      if (side > 0) {
        if (whiteFiles & bit) activity -= 14;
        whiteFiles |= bit;
        whitePawns.push(square);
      } else {
        if (blackFiles & bit) activity += 14;
        blackFiles |= bit;
        blackPawns.push(square);
      }
    } else if (type === 3 || type === 4) {
      if (type === 4) rooks.push(square);
      else if (side > 0) whiteBishops++;
      else blackBishops++;
      let mobility = 0;
      for (const step of type === 3 ? DIAGONAL : STRAIGHT) {
        for (let to = square + step; !(to & 0x88); to += step) {
          if (cells[to] * side > 0) break;
          mobility++;
          if (cells[to]) break;
        }
      }
      activity += side * mobility * (type === 3 ? 3 : 2);
    }
  }
  phase = Math.min(24, phase);
  if (whiteBishops >= 2) activity += 28;
  if (blackBishops >= 2) activity -= 28;
  for (const rook of rooks) {
    const bit = 1 << (rook & 7);
    if (cells[rook] > 0 && !(whiteFiles & bit)) activity += blackFiles & bit ? 10 : 18;
    if (cells[rook] < 0 && !(blackFiles & bit)) activity -= whiteFiles & bit ? 10 : 18;
  }
  activity += pawnStructure(whitePawns, blackPawns, whiteFiles, 1, phase) -
    pawnStructure(blackPawns, whitePawns, blackFiles, -1, phase);

  // With a lone opposing king, push it to the edge and bring our king up.
  if (!whiteCount || !blackCount) {
    const target = whiteCount ? blackKing : whiteKing;
    const edge = Math.min(target >> 4, 7 - (target >> 4), target & 7, 7 - (target & 7));
    const distance = Math.max(Math.abs((whiteKing & 7) - (blackKing & 7)),
      Math.abs((whiteKing >> 4) - (blackKing >> 4)));
    end += (whiteCount ? 1 : -1) * ((3 - edge) * 30 + (7 - distance) * 15);
  }
  return Math.round(((middle * phase + end * (24 - phase)) / 24 + activity) * board.side) + 8;
}

/** @param {ChessBoard} board */
function hasMove(board) {
  for (const move of board.pseudo()) {
    if (board.push(move)) {
      board.pop();
      return true;
    }
  }
  return false;
}

/**
 * A short tactical pass supplies a safe fallback for slow devices. Easy
 * chooses from this pass with extra variation and no multi-move search.
 * @param {ChessBoard} board @param {number[]} legal @param {() => number} random
 * @param {boolean} easy
 */
function quickChoice(board, legal, random, easy) {
  let score = -Infinity, choice = legal[0];
  for (const move of legal) {
    const to = chessTo(move);
    board.push(move);
    const check = board.inCheck();
    const any = hasMove(board);
    if (!any && check) {
      board.pop();
      return { choice: move, mate: true };
    }
    let value = !any || board.insufficient() || board.clock >= 100 ? 0 : -evaluate(board);
    if (check) value += 25;
    if (board.attacked(to, board.side)) value -= VALUE[Math.abs(board.cells[to])] * 0.35;
    if (easy) value += random() * 210;
    board.pop();
    if (value > score) {
      score = value;
      choice = move;
    }
  }
  return { choice, mate: false };
}

/** @typedef {{depth:number, bound:number, score:number, move:number}} Entry */

/**
 * Iterative deepening with alpha-beta bounds. Tactical leaf searches cover
 * exchanges, checks and promotions before relying on a static score.
 * @param {ChessPosition} position @param {ChessBoard} board
 * @param {number} fallback @param {boolean} hard @param {number} deadline
 */
function search(position, board, fallback, hard, deadline) {
  const budget = hard ? 230_000 : 18_000;
  const quietLimit = hard ? -8 : -3;
  const trail = position.history.slice(0, -1);
  const base = trail.length;
  /** @type {Map<string, Entry>} */
  const table = new Map();
  const killers = new Int32Array(32);
  const history = new Int32Array(16384);
  const weights = new Int32Array(256);
  let nodes = 0, stopped = false;

  // Order promising moves first. Reuse the scratch weights once each
  // node's ordering is complete, before recursing into its children.
  /** @param {number[]} moves @param {number} preferred @param {number} ply */
  function order(moves, preferred, ply) {
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const from = chessFrom(move), to = chessTo(move);
      const type = Math.abs(board.cells[from]);
      const victim = board.captured(move);
      const promotion = chessPromotion(move);
      const flip = board.side > 0 ? 0 : 112;
      let weight;
      if (move === preferred) weight = 1_000_000;
      else if (promotion || victim) {
        weight = 50_000 + 16 * (VALUE[victim] + VALUE[promotion]) - VALUE[type];
      } else if (move === killers[ply]) weight = 25_000;
      else {
        weight = Math.min(20_000, history[move]) + MIDDLE[type * 128 + (to ^ flip)] -
          MIDDLE[type * 128 + (from ^ flip)];
      }
      let index = i;
      while (index > 0 && weights[index - 1] < weight) {
        weights[index] = weights[index - 1];
        moves[index] = moves[index - 1];
        index--;
      }
      weights[index] = weight;
      moves[index] = move;
    }
  }

  /** @param {number} depth @param {number} ply @param {number} alpha @param {number} beta @returns {number} */
  function visit(depth, ply, alpha, beta) {
    if (++nodes % 128 === 0 && (nodes >= budget || performance.now() >= deadline)) {
      stopped = true;
      return 0;
    }
    const check = board.inCheck();
    const tactical = depth <= 0;
    if (board.clock >= 100 || board.insufficient()) return check && !hasMove(board) ? -MATE + ply : 0;
    const key = !tactical || board.clock >= 8 ? board.key() : '';
    trail[base + ply] = key;
    if (board.clock >= 8) {
      let matches = 1;
      const first = Math.max(0, base + ply - board.clock);
      for (let i = base + ply - 2; i >= first; i -= 2) {
        if (trail[i] === key && ++matches === 3) return 0;
      }
    }

    const lookup = key + '|' + board.clock;
    const cached = tactical ? undefined : table.get(lookup);
    if (cached && cached.depth >= depth && ply > 0) {
      // Convert mate distance from node-relative to root-relative.
      const value = cached.score > MATE - 100 ? cached.score - ply :
        cached.score < -MATE + 100 ? cached.score + ply : cached.score;
      if (!cached.bound || (cached.bound > 0 ? value >= beta : value <= alpha)) return value;
    }
    if (depth <= quietLimit) {
      if (!hasMove(board)) return check ? -MATE + ply : 0;
      return evaluate(board);
    }
    const start = alpha;
    let best = -Infinity, choice = 0, searched = 0;
    if (tactical && !check) {
      best = evaluate(board);
      // Standing pat is only meaningful when the side has a legal move.
      if (best >= beta) return hasMove(board) ? best : 0;
      alpha = Math.max(alpha, best);
    }
    const moves = board.pseudo(tactical && !check);
    order(moves, cached?.move ?? 0, ply);
    for (const move of moves) {
      const quiet = !board.captured(move) && !chessPromotion(move);
      if (!board.push(move)) continue;
      let value;
      if (!searched || tactical) {
        value = -visit(depth - 1, ply + 1, -beta, -alpha);
      } else {
        // Probe later moves through a narrow window. Every improvement is
        // checked again at full depth before it can become the new choice.
        const reduce = hard && depth >= 3 && searched >= 5 && quiet && !check && !board.inCheck();
        value = -visit(depth - (reduce ? 2 : 1), ply + 1, -alpha - 1, -alpha);
        if (!stopped && reduce && value > alpha) {
          value = -visit(depth - 1, ply + 1, -alpha - 1, -alpha);
        }
        if (!stopped && value > alpha && value < beta) {
          value = -visit(depth - 1, ply + 1, -beta, -alpha);
        }
      }
      board.pop();
      if (stopped) return 0;
      searched++;
      if (value > best) {
        best = value;
        choice = move;
      }
      alpha = Math.max(alpha, best);
      if (alpha >= beta) {
        if (quiet && !tactical) {
          killers[ply] = move;
          history[move] += depth * depth;
        }
        break;
      }
    }
    if (!searched && (!tactical || check || !hasMove(board))) return check ? -MATE + ply : 0;
    if (!tactical && (table.size < 32_768 || ply === 0)) {
      const bound = best >= beta ? 1 : best <= start ? -1 : 0;
      const score = best > MATE - 100 ? best + ply : best < -MATE + 100 ? best - ply : best;
      table.set(lookup, { depth, bound, score, move: choice });
    }
    return best;
  }

  const root = board.key() + '|' + board.clock;
  let choice = fallback;
  for (let depth = 1; depth <= (hard ? 9 : 3); depth++) {
    const score = visit(depth, 0, -Infinity, Infinity);
    if (stopped) break;
    choice = table.get(root)?.move || choice;
    if (Math.abs(score) >= MATE - 100) break;
  }
  return choice;
}

/**
 * @param {ChessPosition} position @param {ChessLevel} [level]
 * @param {() => number} [random] @returns {string|null}
 */
export function chooseChess(position, level = 'medium', random = Math.random) {
  if (position.winner || position.draw) return null;
  const hard = level === 'hard';
  const deadline = performance.now() + (hard ? 380 : 75);
  const board = new ChessBoard(position);
  const legal = board.legal();
  if (!legal.length || board.insufficient() || board.clock >= 100) return null;
  if (legal.length === 1) return chessUci(legal[0]);
  if (position.moves.length <= 3 && (position.moves.length || position.board === START)) {
    const line = OPENINGS.get(position.moves.join(' '));
    if (line) {
      const opening = line[Math.floor(random() * line.length)];
      if (legal.some(move => chessUci(move) === opening)) return opening;
    }
  }
  const quick = quickChoice(board, legal, random, level === 'easy');
  if (level === 'easy' || quick.mate) return chessUci(quick.choice);
  return chessUci(search(position, board, quick.choice, hard, deadline));
}
