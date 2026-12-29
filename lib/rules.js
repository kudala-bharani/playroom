// Shared by the browser and room server. Indices always run left to right,
// top to bottom. A move selects a square in tic, or a column in four.
/** @typedef {'tic' | 'four'} Game */
/** @typedef {1 | 2} Player */
/**
 * @typedef {Readonly<{
 *   game: Game,
 *   board: readonly (0 | Player)[],
 *   turn: Player,
 *   winner: 0 | Player,
 *   draw: boolean,
 *   line: readonly number[],
 *   last: number,
 *   starter: Player,
 * }>} Position
 */
const TIC = { width: 3, height: 3, target: 3, moves: 9 };
const FOUR = { width: 7, height: 6, target: 4, moves: 7 };
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** @param {Position} position */
function freezePosition(position) {
  Object.freeze(position.board);
  Object.freeze(position.line);
  return Object.freeze(position);
}

/**
 * @param {Game} game
 * @param {Player} [starter]
 * @returns {Position}
 */
export function createGame(game, starter = 1) {
  if (game !== 'tic' && game !== 'four') throw new RangeError('Unknown game');
  if (starter !== 1 && starter !== 2) throw new RangeError('Unknown starter');
  const { width, height } = game === 'tic' ? TIC : FOUR;
  return freezePosition({
    game,
    board: Array(width * height).fill(0),
    turn: starter,
    winner: 0,
    draw: false,
    line: [],
    last: -1,
    starter,
  });
}

/**
 * @param {Position} position
 * @returns {number[]}
 */
export function legalMoves({ game, board, winner, draw }) {
  if (winner || draw) return [];
  const { moves } = game === 'tic' ? TIC : FOUR;
  const legal = [];
  // For a gravity board the first seven cells are the tops of the columns.
  for (let move = 0; move < moves; move++) {
    if (board[move] === 0) legal.push(move);
  }
  return legal;
}

/**
 * @param {Position['board']} board
 * @param {number} last
 * @param {typeof TIC} shape
 */
function winningCells(board, last, { width, height, target }) {
  const row = Math.floor(last / width);
  const column = last % width;
  /** @type {number[]} */
  const result = [];
  for (const [dr, dc] of DIRECTIONS) {
    /** @param {number} offset */
    function matches(offset) {
      const r = row + dr * offset;
      const c = column + dc * offset;
      return r >= 0 && r < height && c >= 0 && c < width &&
        board[r * width + c] === board[last];
    }

    let first = 0;
    let end = 1;
    while (matches(first - 1)) first--;
    while (matches(end)) end++;
    if (end - first < target) continue;

    // Filling a gap can make an overline or complete two lines at once.
    // Include all the winning cells, with the intersection listed once.
    for (let step = first; step < end; step++) {
      const cell = last + step * (dr * width + dc);
      if (!result.includes(cell)) result.push(cell);
    }
  }
  return result;
}

/**
 * Invalid moves leave the original position untouched and return null.
 * The turn advances after every accepted move, including the last one.
 * @param {Position} position
 * @param {number} move
 * @returns {Position | null}
 */
export function playMove({ game, board, turn, winner, draw, starter }, move) {
  const shape = game === 'tic' ? TIC : FOUR;
  if (winner || draw || !Number.isInteger(move) || move < 0 ||
      move >= shape.moves || board[move] !== 0) return null;

  let last = move;
  if (game === 'four') {
    while (board[last + shape.width] === 0) last += shape.width;
  }
  const next = board.slice();
  next[last] = turn;
  const line = winningCells(next, last, shape);
  return freezePosition({
    game,
    board: next,
    turn: turn === 1 ? 2 : 1,
    winner: line.length ? turn : 0,
    draw: !line.length && !next.includes(0),
    line,
    last,
    starter,
  });
}
