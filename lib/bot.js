import { legalMoves, playMove } from './rules.js';

/** @typedef {'easy' | 'medium' | 'hard'} Difficulty */
/** @typedef {import('./rules.js').Position} Position */

/** @param {number[]} list @param {() => number} random */
function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

/** @param {Position} position @param {number} move */
function after(position, move) {
  const next = playMove(position, move);
  if (!next) throw new Error('Expected a legal move');
  return next;
}

/** @param {Position} position @param {number[]} moves */
function wins(position, moves) {
  return moves.filter(move => after(position, move).winner);
}

/**
 * Choose a square or column, returning null if the round has ended.
 * @param {Position} position
 * @param {Difficulty} [difficulty]
 * @param {() => number} [random] Generates a number in [0, 1).
 * @returns {number | null}
 */
export function chooseMove(position, difficulty = 'medium', random = Math.random) {
  const moves = legalMoves(position);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];

  // Easy occasionally notices a win or block. Otherwise it plays freely.
  if (difficulty === 'easy' && random() < 0.65) return pick(moves, random);
  const finish = wins(position, moves);
  if (finish.length) return pick(finish, random);
  const blocks = wins({ ...position, turn: position.turn === 1 ? 2 : 1 }, moves);
  if (blocks.length) return pick(blocks, random);
  if (difficulty === 'easy') return pick(moves, random);

  if (position.game === 'tic') {
    if (difficulty === 'hard') return solveTic(position, moves, random);
    if (moves.includes(4) && random() < 0.75) return 4;
    const corners = moves.filter(move => move % 2 === 0 && move !== 4);
    return pick(corners.length && random() < 0.75 ? corners : moves, random);
  }

  // Avoid supporting an opponent's winning drop whenever possible.
  const safe = moves.filter(move => {
    const next = after(position, move);
    return !wins(next, legalMoves(next)).length;
  });
  if (!safe.length) return pick(moves, random);
  if (safe.length === 1) return safe[0];
  if (difficulty === 'hard') return searchFour(position, safe);

  // Medium looks one turn ahead and favors the middle, but varies its play.
  if (random() < 0.3) return pick(safe, random);
  const attacks = safe.filter(move => {
    const next = { ...after(position, move), turn: position.turn };
    return wins(next, legalMoves(next)).length;
  });
  const candidates = attacks.length ? attacks : safe;
  const weighted = candidates.flatMap(col => Array(4 - Math.abs(3 - col)).fill(col));
  return pick(weighted, random);
}

// Tic-Tac-Toe is small enough to solve all the way to the end. Score from
// the current player's perspective, preferring faster wins and slower losses.
/** @param {Position} position @param {number[]} moves @param {() => number} random */
function solveTic(position, moves, random) {
  /** @type {Map<string, number>} */
  const cache = new Map();
  /** @param {Position} state @param {number} left @returns {number} */
  function score(state, left) {
    if (state.winner) return -1 - left;
    if (state.draw) return 0;
    const key = state.board.join('');
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    let best = -Infinity;
    for (const move of legalMoves(state)) {
      best = Math.max(best, -score(after(state, move), left - 1));
    }
    cache.set(key, best);
    return best;
  }
  const scores = moves.map(move => -score(after(position, move), moves.length - 1));
  const best = Math.max(...scores);
  return pick(moves.filter((_, index) => scores[index] === best), random);
}

// For the deeper Four in a Row search only, store each player's pieces in a
// bitboard. Each column has 6 playable bits (bottom up) and an empty seventh
// bit, so a sequence can never wrap around the top edge to another column.
const BOTTOMS = Array.from({ length: 7 }, (_, col) => 1n << BigInt(7 * col));
const FLOOR = BOTTOMS.reduce((a, b) => a | b);
const COLUMNS = BOTTOMS.map(bit => bit * 63n);
const BOARD = FLOOR * 63n;
const ODD_ROWS = FLOOR * 0b010101n;
const CENTER_FIRST = [3, 2, 4, 1, 5, 0, 6];
const WIN = 10_000;

// Squares that would complete a line, including those still in midair.
/** @param {bigint} pieces @param {bigint} empty */
function threats(pieces, empty) {
  let result = (pieces << 1n) & (pieces << 2n) & (pieces << 3n);
  for (const step of [6n, 7n, 8n]) {
    const left = pieces << step;
    const right = pieces >> step;
    const left2 = left << step;
    const right2 = right >> step;
    result |= (left & left2 & (left2 << step)) | (right & right2 & (right2 >> step));
    result |= left & right & (left2 | right2);
  }
  return result & empty;
}

/** @param {bigint} bits */
function count(bits) {
  let result = 0;
  for (; bits; bits &= bits - 1n) result++;
  return result;
}

/** @param {bigint} pieces @param {bigint} threats @param {bigint} preferredRows */
function strength(pieces, threats, preferredRows) {
  // Stacked threats are especially strong. If the first is blocked, the
  // other becomes playable directly above it. Favor control of the center.
  return 50 * count(threats & (threats >> 1n)) + 14 * count(threats) +
    6 * count(threats & preferredRows) + 4 * count(pieces & COLUMNS[3]) +
    count(pieces & ((pieces << 6n) | (pieces << 7n) | (pieces << 8n)));
}

/** @param {Position} position @param {number[]} safe */
function searchFour(position, safe) {
  let ours = 0n;
  let theirs = 0n;
  let remaining = 42;
  position.board.forEach((owner, index) => {
    if (!owner) return;
    const bit = BOTTOMS[index % 7] << BigInt(5 - Math.floor(index / 7));
    if (owner === position.turn) ours |= bit;
    else theirs |= bit;
    remaining--;
  });
  if (remaining === 42) return 3;

  /** @type {Map<bigint, {move: number, score: number, depth: number, bound: 'upper' | 'lower' | 'exact'}>} */
  const cache = new Map();
  const deadline = performance.now() + 140;
  let nodes = 0;
  let stopped = false;

  /**
   * @param {bigint} player
   * @param {bigint} opponent
   * @param {number} left
   * @param {number} depth
   * @param {number} alpha
   * @param {number} beta
   * @returns {number}
   */
  function search(player, opponent, left, depth, alpha, beta) {
    if (++nodes % 256 === 0 && (nodes >= 65_536 || performance.now() >= deadline)) {
      stopped = true;
      return 0;
    }
    if (!left) return 0;

    // In a column of height h, occupied is 2^h - 1. Adding the player's
    // bits encodes both the height and all owners, with no carry to neighbors.
    const occupied = player | opponent;
    const key = occupied + player;
    const cached = cache.get(key);
    if (cached && cached.depth === depth &&
        (cached.bound === 'exact' ||
         (cached.bound === 'lower' && cached.score >= beta) ||
         (cached.bound === 'upper' && cached.score <= alpha))) return cached.score;

    const empty = BOARD ^ occupied;
    // The carry from each bottom bit lands on the first open square.
    let playable = (occupied + FLOOR) & BOARD;
    const attack = threats(player, empty);
    if (attack & playable) return WIN + left;
    const danger = threats(opponent, empty);
    const forced = danger & playable;
    if (forced) {
      if (forced & (forced - 1n)) return -(WIN + left - 1);
      playable = forced;
    }
    playable &= ~(danger >> 1n);
    if (!playable) return -(WIN + left - 1);

    // Extend forced blocks beyond the horizon instead of evaluating a
    // position that's still in the middle of a tactical exchange.
    if (depth <= 0 && !forced) {
      const preferred = left % 2 ? BOARD ^ ODD_ROWS : ODD_ROWS;
      return strength(player, attack, preferred) -
        strength(opponent, danger, BOARD ^ preferred);
    }

    const start = alpha;
    let best = -Infinity;
    let move = -1;
    // Search the previous iteration's strongest move first for better pruning.
    const previous = cached?.move ?? -1;
    for (let i = -1; i < CENTER_FIRST.length; i++) {
      const col = i === -1 ? previous : CENTER_FIRST[i];
      if (col === -1 || (i >= 0 && col === previous)) continue;
      const bit = playable & COLUMNS[col];
      if (!bit) continue;
      const score = -search(opponent, player | bit, left - 1, depth - 1, -beta, -alpha);
      if (stopped) return 0;
      if (score > best) {
        best = score;
        move = col;
      }
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    const bound = best >= beta ? 'lower' : best <= start ? 'upper' : 'exact';
    cache.set(key, { move, score: best, depth, bound });
    return best;
  }

  // Only publish fully completed iterations. A slow device can still make
  // a safe choice even when a deeper iteration runs out of time.
  let choice = CENTER_FIRST.find(col => safe.includes(col)) ?? safe[0];
  for (let depth = 1; depth <= Math.min(remaining, 12); depth++) {
    const score = search(ours, theirs, remaining, depth, -Infinity, Infinity);
    if (stopped) break;
    const root = cache.get((ours | theirs) + ours);
    if (root && safe.includes(root.move)) choice = root.move;
    if (Math.abs(score) >= WIN) break;
  }
  return choice;
}
