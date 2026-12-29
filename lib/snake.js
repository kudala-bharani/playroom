/**
 * Directions are clockwise from up. A cell is row * SIDE + column.
 * @typedef {0|1|2|3} Direction
 * @typedef {'chill'|'classic'|'turbo'} SnakeSpeed
 * @typedef {1|2} SnakeSeat
 * @typedef {Readonly<{
 *   seed:number, speed:SnakeSpeed, body:number[], dir:Direction,
 *   apple:number, ticks:number, recent:string, score:number, over:boolean, won:boolean, crash:number
 * }>} SnakeRun
 * @typedef {Readonly<{
 *   game:'snake', starter:SnakeSeat, turn:SnakeSeat, seed:number, speed:SnakeSpeed,
 *   runs:[SnakeRun,SnakeRun], winner:0|SnakeSeat, draw:boolean
 * }>} SnakePosition
 */

export const SIDE = 17;
const CELLS = SIDE * SIDE;
const CENTER = (CELLS - 1) / 2;
const DELTAS = [-SIDE, 1, SIDE, -1];
const PACES = { chill: [215, 135], classic: [155, 95], turbo: [115, 75] };

/** @param {SnakeRun} run */
function freezeRun(run) {
  Object.freeze(run.body);
  return Object.freeze(run);
}

/** @param {SnakePosition} position */
function freezeMatch(position) {
  Object.freeze(position.runs);
  return Object.freeze(position);
}

/** @param {number} seed @param {SnakeSpeed} [speed] @returns {SnakeRun} */
export function createSnake(seed, speed = 'classic') {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid Snake seed');
  if (speed !== 'chill' && speed !== 'classic' && speed !== 'turbo') throw new RangeError('Invalid speed');
  return freezeRun({
    seed, speed, body: [CENTER, CENTER - 1, CENTER - 2, CENTER - 3],
    dir: 1, apple: CENTER + 4, ticks: 0, recent: '', score: 0, over: false, won: false, crash: -1,
  });
}

/** Both players accelerate at the same scores. @param {Pick<SnakeRun, 'speed'|'score'>} run */
export function tickMs({ speed, score }) {
  const [start, minimum] = PACES[speed];
  return start - Math.floor((start - minimum) * Math.min(score, 40) / 40);
}

// Both players get the same sequence of targets for each apple number.
// Draw without replacement so a snake blocking its target always gets an
// alternative, even when there is just one free cell left.
/** @param {number} seed @param {number} score @param {number[]} body */
function placeApple(seed, score, body) {
  if (body.length === CELLS) return -1;
  const cells = Array.from({ length: CELLS }, (_, i) => i);
  let state = (seed + Math.imul(score, 0x9e3779b9)) >>> 0;
  for (let n = CELLS; n > 0; n--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    // Mix the two halves so consecutive scores do not produce a fixed
    // distance between targets on an open board.
    const i = ((state ^ (state >>> 16)) >>> 0) % n;
    const cell = cells[i];
    if (!body.includes(cell)) return cell;
    cells[i] = cells[n - 1];
  }
  return -1;
}

/**
 * One legal tick, including a fatal tick. A crash keeps the last intact
 * body and records the direction attempted and any cell struck.
 * @param {SnakeRun} run @param {Direction} [dir] @returns {SnakeRun|null}
 */
export function snakeTick(run, dir = run.dir) {
  if (run.over || !Number.isInteger(dir) || dir < 0 || dir > 3 ||
      Math.abs(run.dir - dir) === 2 || run.ticks >= Number.MAX_SAFE_INTEGER) return null;
  const head = run.body[0];
  const column = head % SIDE;
  const next = head + DELTAS[dir];
  const wall = next < 0 || next >= CELLS ||
    (dir === 1 && column === SIDE - 1) || (dir === 3 && column === 0);
  const ticks = run.ticks + 1;
  // A bounded record lets a spectator replay the turns between polls and
  // lets a returning browser identify which buffered turns actually landed.
  const recent = (run.recent + dir).slice(-64);
  const eating = next === run.apple;
  const body = run.body.slice();
  // The tail leaves its square on the very same tick the head arrives.
  if (!eating) body.pop();
  if (wall || body.includes(next)) {
    return freezeRun({ ...run, body: run.body.slice(), dir, ticks, recent, over: true, crash: wall ? -1 : next });
  }
  body.unshift(next);
  const score = run.score + Number(eating);
  const apple = eating ? placeApple(run.seed, score, body) : run.apple;
  const won = apple === -1;
  return freezeRun({ ...run, body, dir, apple, ticks, recent, score, over: won, won, crash: -1 });
}

/**
 * @param {number} seed @param {SnakeSpeed} [speed] @param {SnakeSeat} [starter]
 * @returns {SnakePosition}
 */
export function createSnakeMatch(seed, speed = 'classic', starter = 1) {
  if (starter !== 1 && starter !== 2) throw new RangeError('Invalid starting seat');
  return freezeMatch({
    game: 'snake', seed, speed, starter, turn: starter, winner: 0, draw: false,
    runs: [createSnake(seed, speed), createSnake(seed, speed)],
  });
}

/**
 * A batch is "initialTick:directions". Validate the whole batch against
 * this seat's own clock before publishing either score. The other player
 * can advance independently, in any order, without invalidating the batch.
 * @param {SnakePosition} position @param {SnakeSeat} seat @param {string} command
 * @returns {SnakePosition|null}
 */
export function advanceSnake(position, seat, command) {
  if (position.winner || position.draw || (seat !== 1 && seat !== 2) || typeof command !== 'string') return null;
  let run = position.runs[seat - 1];
  const prefix = run.ticks + ':';
  if (run.over || !command.startsWith(prefix) || command.length <= prefix.length ||
      command.length > prefix.length + 64) return null;
  for (let i = prefix.length; i < command.length; i++) {
    const dir = /** @type {Direction} */ (command.charCodeAt(i) - 48);
    const result = snakeTick(run, dir);
    if (!result) return null;
    run = result;
  }

  // A database snapshot comes back as mutable JSON. Freeze a copy of the
  // idle seat so that replaying a batch never changes the caller's object.
  const idle = position.runs[2 - seat];
  const other = Object.isFrozen(idle) && Object.isFrozen(idle.body)
    ? idle : freezeRun({ ...idle, body: idle.body.slice() });
  const first = seat === 1 ? run : other;
  const second = seat === 2 ? run : other;
  const both = first.over && second.over;
  return freezeMatch({
    ...position, runs: [first, second],
    turn: first.over === second.over ? position.starter : first.over ? 2 : 1,
    winner: !both || first.score === second.score ? 0 : first.score > second.score ? 1 : 2,
    draw: both && first.score === second.score,
  });
}
