import { validWord } from './lexicon.js';
import { vaultWords } from './vaultWords.js';

// Each slot is claimed once for the whole table. A later guess can use a
// different letter there without disturbing the combination on the vault.
/**
 * @typedef {4 | 5 | 6} VaultSize
 * @typedef {1 | 2} Seat
 * @typedef {0 | 1 | 2} VaultMark
 * @typedef {{
 *   game:'vault', size:VaultSize, starter:Seat, turn:Seat, solo:boolean,
 *   answer:string, clue:string, moves:string[], marks:VaultMark[][],
 *   locks:string[], points:[number,number], winner:0|Seat, draw:boolean
 * }} VaultState
 * @typedef {Readonly<VaultState>} VaultPosition
 * @typedef {Readonly<VaultState>} VaultView
 */

export const VAULT_LIMIT = 6;
export const VAULT_BONUS = 3;
export const VAULT_CLUE_AT = 3;

const targets = Object.keys(vaultWords);
const banks = {
  4: targets.filter(word => word.length === 4),
  5: targets.filter(word => word.length === 5),
  6: targets.filter(word => word.length === 6),
};

/** @param {VaultSize} size @param {Seat} starter @param {boolean} solo */
function validOptions(size, starter, solo) {
  return (size === 4 || size === 5 || size === 6) &&
    typeof solo === 'boolean' && (starter === 1 || (!solo && starter === 2));
}

/** @param {VaultState} state @returns {VaultPosition} */
function freeze(state) {
  Object.freeze(state.moves);
  state.marks.forEach(row => Object.freeze(row));
  Object.freeze(state.marks);
  Object.freeze(state.locks);
  Object.freeze(state.points);
  return Object.freeze(state);
}

/** @param {VaultSize} size @param {Seat} starter @param {boolean} solo @param {string} answer */
function initial(size, starter, solo, answer) {
  return freeze({
    game: 'vault', size, starter, turn: starter, solo, answer, clue: vaultWords[answer],
    moves: [], marks: [], locks: Array(size).fill(''), points: [0,0], winner: 0, draw: false,
  });
}

/**
 * @param {VaultSize} [size]
 * @param {Seat} [starter]
 * @param {boolean} [solo]
 * @param {() => number} [random]
 * @param {string} [avoid]
 * @returns {VaultPosition}
 */
export function createVault(size = 5, starter = 1, solo = true, random = Math.random, avoid = '') {
  if (!validOptions(size, starter, solo) || typeof random !== 'function' || typeof avoid !== 'string') {
    throw new RangeError('Invalid Word Vault options');
  }
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new RangeError('Invalid random sample');
  // Skip the previous answer without rerolling, even with a constant RNG.
  const bank = banks[size];
  const skip = bank.indexOf(avoid);
  const index = Math.floor(sample * (bank.length - Number(skip !== -1)));
  return initial(size, starter, solo, bank[skip >= 0 && index >= skip ? index + 1 : index]);
}

/** @param {VaultPosition} state @returns {VaultState} */
function copy(state) {
  const { size, starter, turn, solo, answer, clue, moves, marks, locks, points, winner, draw } = state;
  return {
    game: 'vault', size, starter, turn, solo, answer, clue, winner, draw,
    moves: moves.slice(), marks: marks.map(row => row.slice()), locks: locks.slice(), points: [...points],
  };
}

// Explicitly select room fields, including on retries and invalid moves.
// A clue earned after three guesses is shared by both players.
/** @param {VaultPosition} state @returns {VaultView} */
export function vaultView(state) {
  const view = copy(state);
  if (!view.winner && !view.draw) view.answer = '';
  if (!view.solo && view.moves.length < VAULT_CLUE_AT) view.clue = '';
  return freeze(view);
}

// Validation deliberately uses only public information. All targets can
// also be played as guesses, independently of the broader spelling list.
/** @param {VaultView | VaultPosition} state @param {unknown} move @returns {string | null} */
export function vaultError(state, move) {
  if (state.winner || state.draw || state.moves.length >= VAULT_LIMIT) return 'This round is over.';
  if (typeof move !== 'string' || move.length !== state.size) return `Enter a ${state.size}-letter word.`;
  if (!/^[A-Z]+$/.test(move)) return 'Use letters A to Z.';
  if (state.moves.includes(move)) return 'Already tried. Pick another word.';
  if (!Object.hasOwn(vaultWords, move) && !validWord(move)) return 'That word isn’t in the dictionary.';
  return null;
}

// Reserve exact matches first. Each remaining letter in the answer can
// supply at most one "elsewhere" mark, scanning the guess left to right.
/** @param {string} answer @param {string} move @returns {VaultMark[]} */
function feedback(answer, move) {
  const left = answer.split('');
  /** @type {VaultMark[]} */
  const row = Array(answer.length).fill(0);
  for (let i = 0; i < answer.length; i++) {
    if (move[i] === answer[i]) {
      row[i] = 2;
      left[i] = '';
    }
  }
  for (let i = 0; i < answer.length; i++) {
    if (row[i]) continue;
    const found = left.indexOf(move[i]);
    if (found !== -1) {
      row[i] = 1;
      left[found] = '';
    }
  }
  return row;
}

/** @param {VaultPosition} state @param {string} move @returns {VaultPosition | null} */
export function stepVault(state, move) {
  if (!state.answer || vaultError(state, move)) return null;
  const next = copy(state);
  const seat = state.turn;
  const row = feedback(state.answer, move);
  next.moves.push(move);
  next.marks.push(row);
  for (let i = 0; i < state.size; i++) {
    if (row[i] === 2 && !next.locks[i]) {
      next.locks[i] = move[i];
      next.points[seat - 1]++;
    }
  }
  const solved = move === state.answer;
  if (solved) next.points[seat - 1] += VAULT_BONUS;
  if (!state.solo) next.turn = seat === 1 ? 2 : 1;
  if (solved || next.moves.length === VAULT_LIMIT) {
    const [a,b] = next.points;
    next.draw = state.solo ? !solved : a === b;
    next.winner = next.draw ? 0 : a > b ? 1 : 2;
  }
  return freeze(next);
}

/** @param {unknown} value @param {readonly (string|number)[]} expected */
function matches(value, expected) {
  return Array.isArray(value) && value.length === expected.length && expected.every((v,i) => value[i] === v);
}

/**
 * A saved game must be reproducible from a real target and its guesses.
 * Never accept stored feedback, points or outcome without replaying it.
 * @param {unknown} value @returns {VaultPosition | null}
 */
export function restoreVault(value) {
  if (!value || typeof value !== 'object') return null;
  const saved = /** @type {VaultPosition} */ (value);
  const { game, size, starter, solo, answer, moves, marks } = saved;
  if (game !== 'vault' || !validOptions(size, starter, solo) ||
      typeof answer !== 'string' || answer.length !== size || !Object.hasOwn(vaultWords, answer) ||
      !Array.isArray(moves) || moves.length > VAULT_LIMIT ||
      !Array.isArray(marks) || marks.length !== moves.length) return null;
  let state = initial(size, starter, solo, answer);
  for (let i = 0; i < moves.length; i++) {
    const next = stepVault(state, moves[i]);
    if (!next || !matches(marks[i], next.marks[i])) return null;
    state = next;
  }
  if (saved.clue !== state.clue || saved.turn !== state.turn || saved.winner !== state.winner ||
      saved.draw !== state.draw || !matches(saved.locks, state.locks) || !matches(saved.points, state.points)) return null;
  return state;
}
