// The cards and flip history belong to the game engine. Network clients only
// receive a MemoryView. All tile indices start at zero and seats start at one.
/**
 * @typedef {{
 *   game:'memory', size:number, count:number, starter:number, turn:number,
 *   winner:number, draw:boolean, owners:number[], open:number[], points:number[],
 *   attempts:number, last:number
 * }} MemoryPublic
 * @typedef {MemoryPublic & {cards:number[], moves:number[]}} MemoryState
 * @typedef {Readonly<MemoryState>} MemoryPosition
 * @typedef {Readonly<MemoryPublic & {faces:number[], flips:number}>} MemoryView
 * @typedef {'easy' | 'medium' | 'hard'} MemoryLevel
 */

const FRUITS = 12;

/** @param {number} count @param {number} starter @param {number} size */
function validGame(count, starter, size) {
  return Number.isInteger(count) && count >= 1 && count <= 4 &&
    Number.isInteger(starter) && starter >= 1 && starter <= count &&
    (size === 6 || size === 8 || size === 12);
}

// A byte leaves a surplus for most deck sizes. Reject those values before
// reducing modulo the number of choices. Tests may supply a generator in [0,1).
/** @param {number} length @param {() => number} [random] */
function randomIndex(length, random) {
  if (length === 1) return 0;
  if (random) {
    const sample = random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('Expected a random number in [0, 1)');
    }
    return Math.floor(sample * length);
  }
  const limit = 256 - 256 % length;
  const byte = new Uint8Array(1);
  do { crypto.getRandomValues(byte); } while (byte[0] >= limit);
  return byte[0] % length;
}

/** @param {number} count @param {number} starter @param {number[]} cards @returns {MemoryState} */
function initial(count, starter, cards) {
  return {
    game: 'memory', size: cards.length / 2, count, starter, turn: starter,
    winner: 0, draw: false, cards, owners: Array(cards.length).fill(0),
    open: [], points: Array(count).fill(0), attempts: 0, last: -1, moves: [],
  };
}

/** @param {MemoryPublic} state */
function freezePublic(state) {
  Object.freeze(state.owners);
  Object.freeze(state.open);
  Object.freeze(state.points);
}

/** @param {MemoryState} state @returns {MemoryPosition} */
function freeze(state) {
  freezePublic(state);
  Object.freeze(state.cards);
  Object.freeze(state.moves);
  return Object.freeze(state);
}

/**
 * Choose distinct fruit IDs without replacement, then shuffle both copies of
 * every chosen fruit. The size is the number of pairs.
 * @param {number} count
 * @param {number} [starter]
 * @param {number} [size]
 * @param {() => number} [random]
 * @returns {MemoryPosition}
 */
export function createMemory(count, starter = 1, size = 8, random) {
  if (!validGame(count, starter, size)) throw new RangeError('Invalid players, starter or pair count');
  const fruits = Array.from({ length: FRUITS }, (_, i) => i);
  const cards = [];
  for (let i = 0; i < size; i++) {
    const index = randomIndex(fruits.length, random);
    const [fruit] = fruits.splice(index, 1);
    cards.push(fruit, fruit);
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1, random);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return freeze(initial(count, starter, cards));
}

// Explicit allowlist: a future addition to the private state stays private.
/** @param {MemoryPosition} position @returns {MemoryPublic} */
function publicFields(position) {
  const { size, count, starter, turn, winner, draw, owners, open, points, attempts, last } = position;
  return {
    game: 'memory', size, count, starter, turn, winner, draw, attempts, last,
    owners: owners.slice(), open: open.slice(), points: points.slice(),
  };
}

/** @param {MemoryPosition} position @returns {MemoryView} */
export function memoryView(position) {
  const state = publicFields(position);
  const faces = state.owners.map((owner, i) => owner || state.open.includes(i) ? position.cards[i] : -1);
  freezePublic(state);
  Object.freeze(faces);
  return Object.freeze({ ...state, faces, flips: position.moves.length });
}

/** @param {MemoryPosition} position @returns {MemoryState} */
function copy(position) {
  return { ...publicFields(position), cards: position.cards.slice(), moves: position.moves.slice() };
}

// Modify only an owned draft. Restoring a long game reuses the same draft so
// replay takes linear time even if a pair was missed many times.
/** @param {MemoryState} state @param {number} index */
function flip(state, index) {
  if (state.winner || state.draw || state.open.length === 2 ||
      !Number.isInteger(index) || index < 0 || index >= state.owners.length ||
      state.owners[index] !== 0 || state.open[0] === index) return false;
  state.moves.push(index);
  state.last = index;
  state.open.push(index);
  if (state.open.length === 1) return true;

  state.attempts++;
  const first = state.open[0];
  if (state.cards[first] !== state.cards[index]) return true;
  state.owners[first] = state.turn;
  state.owners[index] = state.turn;
  state.points[state.turn - 1]++;
  state.open.length = 0;
  if (!state.owners.includes(0)) {
    const most = Math.max(...state.points);
    state.draw = state.points.indexOf(most) !== state.points.lastIndexOf(most);
    if (!state.draw) state.winner = state.points.indexOf(most) + 1;
  }
  return true;
}

/** @param {MemoryState} state */
function clear(state) {
  state.open.length = 0;
  state.turn = state.turn % state.count + 1;
}

/** @param {MemoryPosition} position @param {number} index @returns {MemoryPosition | null} */
export function stepMemory(position, index) {
  const next = copy(position);
  return flip(next, index) ? freeze(next) : null;
}

/** @param {MemoryPosition} position @returns {MemoryPosition | null} */
export function clearMemory(position) {
  const { open, cards } = position;
  if (position.winner || position.draw || open.length !== 2 || cards[open[0]] === cards[open[1]]) return null;
  const next = copy(position);
  clear(next);
  return freeze(next);
}

/**
 * Verify a saved board against the original deal and every recorded flip.
 * The two visible tiles distinguish a pending mismatch from one already
 * cleared, even in a one-person game where clearing does not change the seat.
 * @param {unknown} value
 * @returns {MemoryPosition | null}
 */
export function restoreMemory(value) {
  if (!value || typeof value !== 'object') return null;
  const saved = /** @type {MemoryPosition} */ (value);
  const { game, count, size, starter, cards, moves, open } = saved;
  if (game !== 'memory' || !validGame(count, starter, size) ||
      !Array.isArray(cards) || cards.length !== 2 * size ||
      !Array.isArray(open) || open.length > 2 ||
      !Array.isArray(moves) || Math.floor(moves.length / 2) !== saved.attempts) return null;
  const copies = Array(FRUITS).fill(0);
  for (const fruit of cards) {
    if (!Number.isInteger(fruit) || fruit < 0 || fruit >= FRUITS || ++copies[fruit] > 2) return null;
  }
  if (copies.includes(1)) return null;

  const state = initial(count, starter, cards.slice());
  for (const index of moves) {
    if (state.open.length === 2) clear(state);
    if (!flip(state, index)) return null;
  }
  if (state.open.length === 2 && !open.length) clear(state);
  if (saved.turn !== state.turn || saved.winner !== state.winner ||
      saved.draw !== state.draw || saved.last !== state.last) return null;
  for (const key of /** @type {const} */ (['open', 'points', 'owners'])) {
    const array = saved[key];
    if (!Array.isArray(array) || array.length !== state[key].length ||
        state[key].some((entry, i) => entry !== array[i])) return null;
  }
  return freeze(state);
}

/**
 * Look only at already revealed tiles. Hard recalls the entire game, Medium
 * remembers ten recent flips, and Easy often remembers just the last pair.
 * @param {MemoryPosition} position
 * @param {MemoryLevel} [level]
 * @param {() => number} [random]
 * @returns {number | null}
 */
export function chooseMemory(position, level = 'hard', random = Math.random) {
  const { winner, draw, owners, open, moves, cards } = position;
  if (winner || draw || open.length > 1) return null;
  const first = open[0];
  const legal = owners.flatMap((owner, i) => !owner && i !== first ? [i] : []);
  if (!legal.length) return null;
  const recall = level === 'hard' ? moves.length : level === 'medium' ? 10 : random() < 0.6 ? 2 : 4;
  const remembered = new Set();
  /** @type {Map<number, number>} */
  const byFruit = new Map();
  /** @type {number[]} */
  const pairs = [];
  const start = Math.max(0, moves.length - recall);
  for (let i = moves.length - 1; i >= start; i--) {
    const index = moves[i];
    if (owners[index] || index === first || remembered.has(index)) continue;
    remembered.add(index);
    const fruit = cards[index];
    if (byFruit.has(fruit)) pairs.push(index);
    else byFruit.set(fruit, index);
  }

  if (open.length) {
    const partner = byFruit.get(cards[first]);
    if (partner !== undefined) return partner;
    // Even a forgetful bot should avoid trying the identical failed pair
    // forever. This check uses only past tile choices, never their faces.
    if (start > 0) {
      for (let i = 0; i < start; i += 2) {
        if (moves[i] === first) remembered.add(moves[i + 1]);
        if (moves[i + 1] === first) remembered.add(moves[i]);
      }
    }
  } else if (pairs.length) {
    return pairs[randomIndex(pairs.length, random)];
  }
  const unknown = legal.filter(index => !remembered.has(index));
  const choices = unknown.length ? unknown : legal;
  return choices[randomIndex(choices.length, random)];
}
