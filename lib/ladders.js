// Zero means the starting area outside the board. Squares 1–100 wind
// alternately right and left, with a single jump at the end of a roll.
/**
 * @typedef {Readonly<{
 *   seat:number, die:number, from:number, landing:number, to:number,
 *   reason:'walk'|'ladder'|'snake'|'finish'|'overshoot'
 * }>} LaddersLast
 * @typedef {{
 *   game:'ladders', count:number, starter:number, turn:number, winner:number,
 *   draw:false, squares:number[], moves:number[], last:LaddersLast|null
 * }} LaddersState
 * @typedef {Readonly<LaddersState>} LaddersPosition
 */

/** @type {Readonly<Record<number,number>>} */
export const JUMPS = Object.freeze({
  2: 40, 8: 31, 23: 60, 43: 81, 57: 86, 69: 94,
  28: 6, 46: 17, 66: 37, 74: 49, 91: 71, 96: 63,
});

/** @param {number} count @param {number} starter */
function validSeats(count, starter) {
  return Number.isInteger(count) && count >= 2 && count <= 4 &&
    Number.isInteger(starter) && starter >= 1 && starter <= count;
}

/** @param {number} count @param {number} starter @returns {LaddersState} */
function initial(count, starter) {
  return { game:'ladders', count, starter, turn:starter, winner:0, draw:false,
    squares:Array(count).fill(0), moves:[], last:null };
}

/** @param {LaddersState} state @returns {LaddersPosition} */
function freeze(state) {
  if (state.last) Object.freeze(state.last);
  Object.freeze(state.squares);
  Object.freeze(state.moves);
  return Object.freeze(state);
}

/** @param {number} [count] @param {number} [starter] */
export function createLadders(count = 2, starter = 1) {
  if (!validSeats(count,starter)) throw new RangeError('Invalid number of players or starter');
  return freeze(initial(count,starter));
}

// The caller rolls the die. Online clients can only request a roll, never its
// outcome. A missed finish still counts as one completed turn.
/** @param {LaddersState} state @param {number} die */
function apply(state, die) {
  if (state.winner || !Number.isInteger(die) || die < 1 || die > 6) return false;
  const seat = state.turn;
  const from = state.squares[seat-1];
  const missed = from + die > 100;
  const landing = missed ? from : from + die;
  const to = missed ? from : JUMPS[landing] ?? landing;
  state.last = { seat, die, from, landing, to, reason: missed ? 'overshoot' : to === 100 ? 'finish' :
    to > landing ? 'ladder' : to < landing ? 'snake' : 'walk' };
  state.squares[seat-1] = to;
  state.moves.push(die);
  if (to === 100) state.winner = seat;
  else state.turn = seat % state.count + 1;
  return true;
}

/** @param {LaddersPosition} position @param {number} die @returns {LaddersPosition|null} */
export function stepLadders(position, die) {
  if (!position || position.game !== 'ladders') return null;
  const state = { ...position, moves:position.moves.slice(), squares:position.squares.slice() };
  return apply(state,die) ? freeze(state) : null;
}

/**
 * Replay the dice once rather than trusting the final squares. Reusing a
 * single draft keeps even very long saved games linear in the roll count.
 * @param {unknown} raw @returns {LaddersPosition|null}
 */
export function restoreLadders(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const saved = /** @type {LaddersPosition} */ (raw);
  const { game, count, starter, squares, moves, last } = saved;
  if (game !== 'ladders' || !validSeats(count,starter) || !Array.isArray(squares) ||
      squares.length !== count || !Array.isArray(moves) || moves.length > 16384) return null;
  const state = initial(count,starter);
  for (const die of moves) if (!apply(state,die)) return null;
  if (saved.draw !== false || state.turn !== saved.turn || state.winner !== saved.winner ||
      state.squares.some((s,i) => s !== squares[i])) return null;
  const action = state.last;
  if (action ? !last || action.seat !== last.seat || action.die !== last.die ||
      action.from !== last.from || action.to !== last.to ||
      action.landing !== last.landing || action.reason !== last.reason : last !== null) return null;
  return freeze(state);
}
