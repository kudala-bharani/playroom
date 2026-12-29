import { HANGMAN_TOPICS } from './hangmanWords.js';
import { drawSeed, sameList, validStart } from './quizRound.js';

/**
 * @typedef {import('./quizRound.js').Level} Level
 * @typedef {import('./quizRound.js').Seat} Seat
 * @typedef {{
 *   game:'hangman', level:Level, starter:Seat, turn:Seat, solo:boolean,
 *   category:string, answer:string, letters:string, misses:number, moves:string[],
 *   points:[number, number], winner:0|Seat, draw:boolean
 * }} HangmanState
 * @typedef {Readonly<HangmanState>} HangmanPosition
 * @typedef {Readonly<HangmanState>} HangmanView
 */

export const BALLOONS = 6;
export const FINISH_BONUS = 3;

const words = Object.entries(HANGMAN_TOPICS).flatMap(([category,list]) =>
  list.split(' ').map(answer=>({ category, answer })));
const banks = {
  easy:words.filter(w=>w.answer.length<=5),
  medium:words.filter(w=>w.answer.length===6||w.answer.length===7),
  hard:words.filter(w=>w.answer.length>=8),
};

/** @param {HangmanState} state @returns {HangmanPosition} */
function freeze(state) {
  Object.freeze(state.moves);
  Object.freeze(state.points);
  return Object.freeze(state);
}

/** @param {Level} level @param {Seat} starter @param {boolean} solo @param {{answer:string, category:string}} word */
function start(level, starter, solo, word) {
  return freeze({
    game:'hangman', level, starter, solo, turn:starter, category:word.category, answer:word.answer,
    letters:'_'.repeat(word.answer.length), misses:0, moves:[], points:[0,0], winner:0, draw:false,
  });
}

/**
 * @param {Level} [level] @param {Seat} [starter] @param {boolean} [solo]
 * @param {HangmanPosition|null} [previous] @param {() => number} [random]
 * @returns {HangmanPosition}
 */
export function createHangman(level = 'medium', starter = 1, solo = true, previous = null, random = Math.random) {
  if (!validStart(level,starter,solo)) throw new RangeError('Invalid Hangman setup');
  const bank = banks[level];
  const skip = bank.findIndex(word=>word.answer===previous?.answer);
  const i = Math.floor(drawSeed(random) / 0x100000000 * (bank.length - Number(skip >= 0)));
  return start(level,starter,solo,bank[skip >= 0 && i >= skip ? i+1 : i]);
}

/** @param {HangmanPosition} position @returns {HangmanView} */
export function hangmanView(position) {
  const { level, starter, turn, solo, category, letters, misses, points, moves, winner, draw } = position;
  return freeze({ game:'hangman', level, starter, turn, solo, category, letters, misses, moves:moves.slice(),
    answer:winner || draw ? position.answer : '', points:[...points], winner, draw });
}

/** @param {HangmanPosition} position @param {unknown} move @returns {HangmanPosition|null} */
export function stepHangman(position, move) {
  if (position?.game !== 'hangman' || !position.answer || position.winner || position.draw || typeof move !== 'string' ||
      !/^[A-Z]$/.test(move) || position.moves.includes(move)) return null;
  const { answer, solo, turn } = position;
  let hits = 0;
  const letters = [...position.letters].map((letter,i)=>{
    if (answer[i] !== move) return letter;
    hits++;
    return move;
  }).join('');
  const solved = letters === answer;
  const misses = position.misses + Number(hits === 0);
  const next = /** @type {HangmanState} */ ({
    ...position, letters, misses, moves:[...position.moves,move], points:[...position.points],
  });
  next.points[turn-1] += hits + (solved ? FINISH_BONUS : 0);
  if (!solo) next.turn = turn === 1 ? 2 : 1;
  if (solved || misses >= BALLOONS) {
    const [a,b] = next.points;
    next.draw = solo ? !solved : a === b;
    next.winner = next.draw ? 0 : a > b ? 1 : 2;
  }
  return freeze(next);
}

/** @param {unknown} value @returns {HangmanPosition|null} */
export function restoreHangman(value) {
  if (!value || typeof value !== 'object') return null;
  const saved = /** @type {HangmanPosition} */ (value);
  const { level, starter, solo, answer, category, moves } = saved;
  if (saved.game !== 'hangman' || !validStart(level,starter,solo) ||
      !Array.isArray(moves) || moves.length > 10 + BALLOONS) return null;
  const word = banks[level].find(w=>w.answer===answer && w.category===category);
  if (!word) return null;
  let position = start(level,starter,solo,word);
  for (const move of moves) {
    const next = stepHangman(position,move);
    if (!next) return null;
    position = next;
  }
  return saved.letters === position.letters && saved.misses === position.misses &&
    saved.turn === position.turn && saved.winner === position.winner && saved.draw === position.draw &&
    sameList(saved.points,position.points) ? position : null;
}
