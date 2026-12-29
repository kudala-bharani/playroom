/**
 * @typedef {1|2} MancalaSeat
 * @typedef {'easy'|'medium'|'hard'} MancalaLevel
 * @typedef {Readonly<{
 *   game:'mancala', starter:MancalaSeat, turn:MancalaSeat, winner:0|MancalaSeat,
 *   draw:boolean, board:number[], moves:number[], last:number, landing:number,
 *   captured:number, extra:boolean, swept:number
 * }>} MancalaPosition
 * @typedef {Pick<MancalaPosition,'board'|'turn'|'winner'|'draw'|'landing'|'captured'|'extra'|'swept'>} Result
 */

// The two rows run in opposite directions on screen. Counting forward in
// this array sows counterclockwise, and opposite pits always add up to 12.
const INITIAL = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
const ROUTES = INITIAL.map((_, pit) => {
  const skip = pit < 7 ? 13 : 6;
  const path = [];
  for (let step = 1; step <= 14; step++) {
    const index = (pit + step) % 14;
    if (index !== skip) path.push(index);
  }
  return path;
});

/** @param {MancalaPosition} state */
function freezePosition(state) {
  Object.freeze(state.board);
  Object.freeze(state.moves);
  return Object.freeze(state);
}

/** @param {MancalaSeat} [starter] @returns {MancalaPosition} */
export function createMancala(starter = 1) {
  if (starter !== 1 && starter !== 2) throw new RangeError('Invalid starting seat');
  return freezePosition({
    game: 'mancala', starter, turn: starter, winner: 0, draw: false,
    board: INITIAL.slice(), moves: [], last: -1, landing: -1, captured: 0, extra: false, swept: 0,
  });
}

/** @param {number[]} board @param {number} start */
function empty(board, start) {
  for (let i = start; i < start + 6; i++) if (board[i]) return false;
  return true;
}

/** @param {MancalaPosition} state @param {number} pit */
function playable(state, pit) {
  const start = state.turn === 1 ? 0 : 7;
  return !state.winner && !state.draw && Number.isInteger(pit) &&
    pit >= start && pit < start + 6 && state.board[pit] > 0 && !empty(state.board, 7 - start);
}

/** @param {MancalaPosition} state @returns {number[]} */
export function legalMancala(state) {
  if (state.winner || state.draw) return [];
  const start = state.turn === 1 ? 0 : 7;
  if (empty(state.board, 7 - start)) return [];
  const moves = [];
  for (let i = start; i < start + 6; i++) if (state.board[i]) moves.push(i);
  return moves;
}

/**
 * One destination per stone, including repeat visits on longer moves.
 * Capture and end-of-round sweeps happen after the final drop.
 * @param {MancalaPosition} state @param {number} pit @returns {number[]}
 */
export function sowPath(state, pit) {
  if (!playable(state, pit)) return [];
  return Array.from({ length: state.board[pit] }, (_, i) => ROUTES[pit][i % 13]);
}

/**
 * Shared by the public step function and the search. Each branch gets its
 * own board, without copying the match history during search.
 * @param {number[]} board @param {MancalaSeat} seat @param {number} pit @returns {Result}
 */
function sow(board, seat, pit) {
  const next = board.slice();
  const start = seat === 1 ? 0 : 7;
  const store = start + 6;
  const stones = board[pit];
  const route = ROUTES[pit];
  next[pit] = 0;
  for (let i = 0; i < stones; i++) next[route[i % 13]]++;
  const landing = route[(stones - 1) % 13];
  let captured = 0;
  if (landing >= start && landing < store && next[landing] === 1 && next[12 - landing]) {
    captured = next[12 - landing] + 1;
    next[store] += captured;
    next[landing] = next[12 - landing] = 0;
  }

  const finished = empty(next, 0) || empty(next, 7);
  let swept = 0;
  if (finished) {
    for (const first of [0, 7]) {
      for (let i = first; i < first + 6; i++) {
        swept += next[i];
        next[first + 6] += next[i];
        next[i] = 0;
      }
    }
  }
  const extra = !finished && landing === store;
  const draw = finished && next[6] === next[13];
  return {
    board: next, turn: extra ? seat : seat === 1 ? 2 : 1,
    winner: !finished || draw ? 0 : next[6] > next[13] ? 1 : 2,
    draw, landing, captured, extra, swept,
  };
}

/** @param {MancalaPosition} state @param {number} pit @returns {MancalaPosition|null} */
export function stepMancala(state, pit) {
  if (!playable(state, pit)) return null;
  return freezePosition({
    game: 'mancala', starter: state.starter, moves: state.moves.concat(pit), last: pit,
    ...sow(state.board, state.turn, pit),
  });
}

/**
 * Rebuild compact or full saves from legal actions. Reject any stored
 * board, outcome or animation fields that disagree with the replay.
 * @param {unknown} value @returns {MancalaPosition|null}
 */
export function restoreMancala(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const saved = /** @type {MancalaPosition} */ (value);
  if (saved.game !== 'mancala' || (saved.starter !== 1 && saved.starter !== 2) ||
      !Array.isArray(saved.moves)) return null;
  let state = createMancala(saved.starter);
  for (const pit of saved.moves) {
    const next = stepMancala(state, pit);
    if (!next) return null;
    state = next;
  }
  for (const key of /** @type {Array<keyof MancalaPosition>} */ (Object.keys(state))) {
    if (!(key in saved)) continue;
    const expected = state[key];
    const input = saved[key];
    if (Array.isArray(expected)) {
      if (!Array.isArray(input) || input.length !== expected.length ||
          expected.some((item, i) => input[i] !== item)) return null;
    } else if (input !== expected) return null;
  }
  return state;
}

const WIN = 100_000;

/** @param {number[]} board @param {MancalaSeat} seat */
function finalScore(board, seat) {
  const difference = seat === 1 ? board[6] - board[13] : board[13] - board[6];
  return Math.sign(difference) * WIN + 100 * difference;
}

// Include both safe points in the store and short-term threats on the row.
// The player about to move has the first chance to convert those threats.
/** @param {number[]} board @param {number} start @param {boolean} active */
function rowValue(board, start, active) {
  const store = start + 6;
  let score = 100 * board[store] + (board[store] > 24 ? WIN / 2 : 0);
  let bestCapture = 0;
  for (let pit = start; pit < store; pit++) {
    const stones = board[pit];
    if (!stones) continue;
    score += 4 + 6 * stones;
    const to = ROUTES[pit][(stones - 1) % 13];
    if (to === store) score += active ? 74 : 36;
    else if (stones <= 13 && to >= start && to < store && (!board[to] || to === pit)) {
      bestCapture = Math.max(bestCapture, board[12 - to]);
    }
  }
  return score + bestCapture * (active ? 55 : 18);
}

/** @typedef {{move:number, score:number, depth:number, bound:number}} Entry */

/**
 * Each search level ends when the turn passes to the other seat, keeping
 * a chain of extra moves together through the entire search.
 * @param {MancalaPosition} state @param {number} fallback @param {boolean} hard
 */
function search(state, fallback, hard) {
  const deadline = performance.now() + (hard ? 55 : 8);
  const limit = hard ? 90_000 : 3_500;
  const depthLimit = hard ? 48 : 2;
  /** @type {Map<string, Entry>} */
  const table = new Map();
  let choice = fallback;
  let nodes = 0, stopped = false, reachedHorizon = false;

  /**
   * @param {number[]} board @param {MancalaSeat} seat @param {number} depth
   * @param {number} alpha @param {number} beta @returns {number}
   */
  function visit(board, seat, depth, alpha, beta) {
    if (++nodes % 64 === 0 && (nodes >= limit || performance.now() >= deadline)) {
      stopped = true;
      return 0;
    }
    const start = seat === 1 ? 0 : 7;
    if (depth === 0) {
      reachedHorizon = true;
      return rowValue(board, start, true) - rowValue(board, 7 - start, false);
    }
    // All counts fit in one code unit, so this is an exact position key.
    const key = String.fromCharCode(seat, ...board);
    const cached = table.get(key);
    if (cached && cached.depth >= depth &&
        (!cached.bound || (cached.bound === 1 ? cached.score >= beta : cached.score <= alpha))) {
      return cached.score;
    }
    const store = start + 6;
    const options = [];
    for (let pit = start; pit < store; pit++) {
      if (!board[pit]) continue;
      const result = sow(board, seat, pit);
      let order = 100 * (result.board[store] - board[store]) + (result.extra ? 250 : 0);
      if (result.winner || result.draw) order = finalScore(result.board, seat);
      if (pit === cached?.move) order += 2 * WIN;
      options.push({ pit, result, order });
    }
    options.sort((a, b) => b.order - a.order);
    const lower = alpha;
    let score = -Infinity, move = -1;
    for (const option of options) {
      const { result, pit } = option;
      let value;
      if (result.winner || result.draw) value = finalScore(result.board, seat);
      else if (result.extra) value = visit(result.board, seat, depth, alpha, beta);
      else value = -visit(result.board, result.turn, depth - 1, -beta, -alpha);
      if (stopped) return 0;
      if (value > score) {
        score = value;
        move = pit;
      }
      alpha = Math.max(alpha, score);
      if (alpha >= beta) break;
    }
    const bound = score >= beta ? 1 : score <= lower ? -1 : 0;
    table.set(key, { move, score, depth, bound });
    // Only a completed root iteration can replace the previous choice.
    if (board === state.board) choice = move;
    return score;
  }

  for (let depth = 1; depth <= depthLimit; depth++) {
    reachedHorizon = false;
    visit(state.board, state.turn, depth, -Infinity, Infinity);
    if (stopped || !reachedHorizon) break;
  }
  return choice;
}

/**
 * @param {MancalaPosition} state @param {MancalaLevel} [level]
 * @param {() => number} [random] @returns {number|null}
 */
export function chooseMancala(state, level = 'hard', random = Math.random) {
  const legal = legalMancala(state);
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];
  // The four-stone opening reaches our store exactly. It is also the
  // preferred line in deeper searches, so avoid recalculating it on load.
  if (level === 'hard' && INITIAL.every((stones, i) => state.board[i] === stones)) return legal[2];
  let choice = legal[0], best = -Infinity;
  for (const pit of legal) {
    const result = sow(state.board, state.turn, pit);
    const value = result.winner || result.draw ? finalScore(result.board, state.turn) :
      result.board[state.turn === 1 ? 6 : 13] * 100 + (result.extra ? 150 : 0);
    if (value > best) {
      best = value;
      choice = pit;
    }
  }
  if (level === 'easy') {
    return best < WIN && random() < 0.65 ? legal[Math.floor(random() * legal.length)] : choice;
  }
  return search(state, choice, level === 'hard');
}
