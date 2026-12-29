import { TRAIL_WORDS } from './trailWords.js';

// Row-major cells start at zero. Word ownership follows the order of the bank.
// Routes certify a full-board solution. Players can take any legal path instead.
/**
 * @typedef {4|5|6} TrailSize
 * @typedef {1|2} Seat
 * @typedef {{
 *   game:'trails', size:TrailSize, starter:Seat, turn:Seat, solo:boolean,
 *   theme:string, board:string[], words:string[], moves:string[],
 *   owners:number[], points:[number,number], winner:0|Seat, draw:boolean
 * }} TrailFields
 * @typedef {Readonly<TrailFields>} TrailsView
 * @typedef {Readonly<TrailFields & {routes:string[]}>} TrailsPosition
 */

// Each mix fills the entire grid and gives both players the same turn count.
const LENGTHS = {
  4: [[3,3,4,6], [3,3,5,5], [3,4,4,5]],
  5: [[3,3,4,4,5,6], [3,3,4,5,5,5], [3,4,4,4,5,5], [3,4,4,4,4,6]],
  6: [[3,3,4,4,5,5,6,6], [3,4,4,4,4,5,6,6], [3,4,4,4,5,5,5,6]],
};
const BANKS = new Map(Object.entries(TRAIL_WORDS).map(([theme, words]) => [theme, words.split(' ')]));

/** @param {number} size */
function validSize(size) {
  return size === 4 || size === 5 || size === 6;
}

/** @param {number} size @param {number} a @param {number} b */
export function adjacent(size, a, b) {
  return validSize(size) &&
    Number.isInteger(a) && a >= 0 && a < size*size &&
    Number.isInteger(b) && b >= 0 && b < size*size && a !== b &&
    Math.abs(a%size - b%size) <= 1 && Math.abs(Math.floor(a/size) - Math.floor(b/size)) <= 1;
}

/** @param {TrailSize} size @param {Seat} starter @param {boolean} solo */
function validOptions(size, starter, solo) {
  return validSize(size) && typeof solo === 'boolean' && (starter === 1 || (!solo && starter === 2));
}

/** @param {number} count @param {() => number} random */
function pick(count, random) {
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new RangeError('Invalid random sample');
  return Math.floor(sample * count);
}

/** @param {number[]} array @param {() => number} random */
function shuffle(array, random) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = pick(i+1, random);
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// Start with a snake that visits every cell once. Each shuffle bends an end
// back to an adjacent cell and reverses the intervening stretch. This keeps
// the path connected without ever having to retry a board or add filler.
/** @param {TrailSize} size @param {() => number} random */
function windingPath(size, random) {
  const transpose = pick(2, random);
  const path = Array.from({ length: size*size }, (_, i) => {
    const row = Math.floor(i/size), column = row%2 ? size-1-i%size : i%size;
    return transpose ? column*size+row : row*size+column;
  });
  for (let i = 0; i < 2*path.length; i++) {
    if (pick(2, random)) path.reverse();
    const end = path[path.length-1], choices = [];
    for (let j = 0; j < path.length-2; j++) {
      const neighbor = path[j];
      if (!adjacent(size, end, neighbor)) continue;
      // Keep the other diagonal of this square free to avoid crossing lines.
      const dx = neighbor%size - end%size;
      if (dx && Math.abs(end-neighbor) > 1 &&
          Math.abs(path.indexOf(end+dx) - path.indexOf(neighbor-dx)) === 1) continue;
      choices.push(j);
    }
    if (choices.length) {
      const pivot = choices[pick(choices.length, random)];
      const tail = path.splice(pivot+1);
      path.push(...tail.reverse());
    }
  }
  return path;
}

/** @param {TrailFields} state */
function freezePublic(state) {
  Object.freeze(state.board);
  Object.freeze(state.words);
  Object.freeze(state.owners);
  Object.freeze(state.points);
  Object.freeze(state.moves);
}

/** @param {TrailsPosition} state @returns {TrailsPosition} */
function freeze(state) {
  freezePublic(state);
  Object.freeze(state.routes);
  return Object.freeze(state);
}

/** @param {TrailSize} size @param {Seat} starter @param {boolean} solo @param {string} theme
 * @param {string[]} board @param {string[]} words @param {string[]} routes @returns {TrailsPosition} */
function initial(size, starter, solo, theme, board, words, routes) {
  return freeze({
    game: 'trails', size, starter, turn: starter, solo, theme, board, words, routes,
    moves: [], points: [0,0], owners: Array(words.length).fill(0), winner: 0, draw: false,
  });
}

/**
 * @param {TrailSize} [size] @param {Seat} [starter] @param {boolean} [solo]
 * @param {() => number} [random] @param {string} [avoid] Previous theme on a rematch.
 * @returns {TrailsPosition}
 */
export function createTrails(size = 5, starter = 1, solo = true, random = Math.random, avoid = '') {
  if (!validOptions(size, starter, solo) || typeof random !== 'function' || typeof avoid !== 'string') {
    throw new RangeError('Invalid Word Trails options');
  }
  const themes = [...BANKS].filter(([name]) => name !== avoid);
  const [theme, pool] = themes[pick(themes.length, random)];
  const mixes = LENGTHS[size];
  const lengths = shuffle(mixes[pick(mixes.length, random)].slice(), random);
  /** @type {string[]} */
  const words = [];
  for (const length of lengths) {
    const options = pool.filter(word => word.length === length && !words.includes(word));
    words.push(options[pick(options.length, random)]);
  }
  const path = windingPath(size, random);
  const board = Array(path.length), routes = Array(words.length);
  // Board order and word-bank order are independent.
  for (const i of shuffle(words.map((_, i) => i), random)) {
    const route = path.splice(0, words[i].length);
    if (pick(2, random)) route.reverse();
    route.forEach((cell, k) => { board[cell] = words[i][k]; });
    routes[i] = route.join('.');
  }
  return initial(size, starter, solo, theme, board, words, routes);
}

/** @param {TrailsPosition} position @returns {TrailFields} */
function publicFields(position) {
  const { size, starter, turn, solo, theme, board, words, owners, moves, points, winner, draw } = position;
  return {
    game: 'trails', size, starter, turn, solo, theme, winner, draw,
    board: board.slice(), words: words.slice(), owners: owners.slice(), moves: moves.slice(), points: [...points],
  };
}

/** @param {TrailsPosition} position @returns {TrailsView} */
export function trailsView(position) {
  const view = publicFields(position);
  freezePublic(view);
  return Object.freeze(view);
}

// A move is a sequence of 3–6 unique cell indices, e.g. "0.1.7.6".
// Round-trip the encoding to reject whitespace, signs and leading zeroes.
/** @param {TrailSize} size @param {unknown} move */
function decode(size, move) {
  if (typeof move !== 'string' || move.length < 5 || move.length > 17) return null;
  const path = move.split('.').map(Number);
  if (path.length < 3 || path.length > 6 || path.join('.') !== move || new Set(path).size !== path.length) return null;
  for (let i = 1; i < path.length; i++) if (!adjacent(size, path[i-1], path[i])) return null;
  return path;
}

// The next player can link to the last letter of the previous word. Reverse
// swipes are already normalized to the printed spelling before submission.
// Two players who always take the longest remaining word would otherwise
// give the first turn an automatic win on odd-sized boards.
export const TRAIL_BONUS = 3;

/** @param {TrailsView} position @param {number} [offset] @returns {string} */
export function trailLink(position, offset = 0) {
  const previous = position.moves.at(-1-offset);
  if (position.solo || !previous) return '';
  return position.board[Number(previous.split('.').at(-1))];
}

/** @param {string} word @param {string} link */
export function trailValue(word, link) {
  return word.length + (link && word.includes(link) ? TRAIL_BONUS : 0);
}

/** @param {TrailsPosition} position @param {string} move @returns {TrailsPosition|null} */
export function stepTrails(position, move) {
  if (!position || position.game !== 'trails' || position.winner || position.draw) return null;
  const path = decode(position.size, move);
  if (!path) return null;
  const word = path.map(cell => position.board[cell]).join('');
  const index = position.words.indexOf(word);
  if (index < 0 || position.owners[index]) return null;
  const state = publicFields(position);
  state.moves.push(move);
  state.owners[index] = position.turn;
  state.points[position.turn-1] += trailValue(word, trailLink(position));
  if (!state.solo) state.turn = position.turn === 1 ? 2 : 1;
  if (state.moves.length === state.words.length) {
    const [a,b] = state.points;
    state.draw = a === b;
    state.winner = state.draw ? 0 : a > b ? 1 : 2;
  }
  return freeze({ ...state, routes: position.routes.slice() });
}

/**
 * A hint can also be computed from the visible letters alone. At most six
 * cells are visited in a candidate path, and other claims never block cells.
 * @param {TrailsView|TrailsPosition} position @param {number} index @returns {number[]|null}
 */
export function trailHint(position, index) {
  if (position.winner || position.draw || !Number.isInteger(index) ||
      index < 0 || index >= position.words.length || position.owners[index]) return null;
  if ('routes' in position) return decode(position.size, position.routes[index]);
  const { board, size } = position;
  const word = position.words[index];
  /** @type {number[]} */
  const path = [];
  /** @returns {boolean} */
  function search() {
    if (path.length === word.length) return true;
    for (let cell = 0; cell < board.length; cell++) {
      if (board[cell] !== word[path.length] || path.includes(cell) ||
          (path.length && !adjacent(size, path[path.length-1], cell))) continue;
      path.push(cell);
      if (search()) return true;
      path.pop();
    }
    return false;
  }
  return search() ? path : null;
}

/**
 * Verify the word bank and a covering solution, then replay the bounded
 * history. Saved scores, ownership, turn and results cannot replace replay.
 * @param {unknown} value @returns {TrailsPosition|null}
 */
export function restoreTrails(value) {
  if (!value || typeof value !== 'object') return null;
  const saved = /** @type {TrailsPosition} */ (value);
  const { game, size, starter, solo, theme, board, words, routes, moves } = saved;
  if (game !== 'trails' || !validOptions(size, starter, solo) || !Array.isArray(board) ||
      board.length !== size*size || !Array.isArray(words) || words.length !== LENGTHS[size][0].length ||
      !Array.isArray(routes) || routes.length !== words.length || !Array.isArray(moves) ||
      moves.length > words.length || new Set(words).size !== words.length) return null;
  const pool = BANKS.get(theme);
  if (!pool) return null;
  const seen = new Set();
  for (const [i, word] of words.entries()) {
    if (!pool.includes(word)) return null;
    const path = decode(size, routes[i]);
    if (!path || path.length !== word.length) return null;
    for (const [k, cell] of path.entries()) {
      if (seen.has(cell) || board[cell] !== word[k]) return null;
      seen.add(cell);
    }
  }
  const lengths = words.map(word => word.length).sort();
  if (seen.size !== board.length || !LENGTHS[size].some(mix => mix.every((length, i) => lengths[i] === length))) return null;
  let state = initial(size, starter, solo, theme, board.slice(), words.slice(), routes.slice());
  for (const move of moves) {
    const next = stepTrails(state, move);
    if (!next) return null;
    state = next;
  }
  for (const key of /** @type {const} */ (['owners', 'points'])) {
    const array = saved[key];
    if (!Array.isArray(array) || array.length !== state[key].length || state[key].some((v, i) => array[i] !== v)) return null;
  }
  if (saved.turn !== state.turn || saved.draw !== state.draw || saved.winner !== state.winner) return null;
  return state;
}
