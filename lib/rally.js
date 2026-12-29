import { raceResult, raceSample, replayBatch, validateRace } from './rallyRace.js';

/**
 * @typedef {import('./rallyRace.js').RaceSeat} Seat
 * @typedef {'chill'|'classic'|'turbo'} RallySpeed
 * @typedef {Readonly<{
 *   seed:number, speed:RallySpeed, ticks:number, recent:string, lane:number,
 *   lives:number, stars:number, streak:number, score:number, over:boolean, won:boolean
 * }>} RallyRun
 * @typedef {Readonly<{
 *   game:'rally', seed:number, speed:RallySpeed, starter:Seat, turn:Seat, solo:boolean,
 *   runs:[RallyRun,RallyRun], winner:0|Seat, draw:boolean
 * }>} RallyPosition
 */

export const RALLY_ROWS = 40;
export const RALLY_STEPS = 16;
export const RALLY_LIVES = 3;
const SPEEDS = { chill: [108, 82], classic: [83, 56], turbo: [63, 42] };

/** @param {Pick<RallyRun,'ticks'|'speed'>} run */
export function rallyMs(run) {
  const [start, end] = SPEEDS[run.speed];
  return Math.round(start - (start - end) * run.ticks / (RALLY_ROWS * RALLY_STEPS));
}

// Every gate has a guaranteed open lane with a star. The opening gives
// a free star for staying in the middle. Later gates add two-car slaloms.
// A lane change takes one step, leaving time to cross the entire road.
/** @param {number} seed @param {number} row 0-based */
export function rallyRow(seed, row) {
  const bits = raceSample(seed, row);
  const turn = bits & 1 ? 2 : 0;
  const star = row === 0 ? 1 : row === 1 ? turn : bits % 3;
  const blocked = row > 3 && (row % 4 === 0 || row > 20 && (bits & 8) === 8);
  const driver = (star + (bits & 4 ? 1 : 2)) % 3;
  const traffic = blocked ? [(star + 1) % 3, (star + 2) % 3] : [driver];
  return { star, traffic };
}

/** @param {number} seed @param {RallySpeed} speed @returns {RallyRun} */
function driver(seed, speed) {
  return Object.freeze({
    seed, speed, ticks: 0, recent: '', lane: 1, lives: RALLY_LIVES, stars: 0,
    streak: 0, score: 0, over: false, won: false,
  });
}

/** @param {RallyPosition} position @returns {RallyPosition} */
function freeze(position) {
  Object.freeze(position.runs);
  return Object.freeze(position);
}

/**
 * @param {number} seed @param {RallySpeed} [speed] @param {Seat} [starter] @param {boolean} [solo]
 * @returns {RallyPosition}
 */
export function createRally(seed, speed = 'classic', starter = 1, solo = false) {
  validateRace(seed, starter);
  if ((speed !== 'chill' && speed !== 'classic' && speed !== 'turbo') ||
      typeof solo !== 'boolean' || (solo && starter !== 1)) throw new RangeError('Invalid Rally setup');
  return freeze({
    game: 'rally', seed, speed, starter, turn: starter, solo,
    runs: [driver(seed, speed), driver(seed, speed)], winner: 0, draw: false,
  });
}

/** @param {RallyRun} run @param {number} lane @returns {RallyRun|null} */
export function rallyTick(run, lane) {
  if (run.over || !Number.isInteger(lane) || lane < 0 || lane > 2 || Math.abs(lane - run.lane) > 1) return null;
  const ticks = run.ticks + 1;
  const recent = (run.recent + lane).slice(-64);
  let { lives, stars, streak, score } = run;
  if (ticks % RALLY_STEPS === 0) {
    const { star, traffic } = rallyRow(run.seed, ticks / RALLY_STEPS - 1);
    const crash = traffic.includes(lane);
    if (crash) lives--;
    else score += 5;
    if (star === lane) {
      stars++;
      streak = Math.min(3, streak + 1);
      score += 10 * streak;
    } else streak = 0;
  }
  const won = lives > 0 && ticks === RALLY_ROWS * RALLY_STEPS;
  return Object.freeze({ ...run, ticks, recent, lane, lives, stars, score, streak, won, over: won || lives === 0 });
}

/** @param {RallyPosition} position @param {Seat} seat @param {unknown} move @returns {RallyPosition|null} */
export function advanceRally(position, seat, move) {
  if (position.game !== 'rally' || position.draw || position.winner || (seat !== 1 && seat !== 2) ||
      (position.solo && seat !== 1)) return null;
  const next = replayBatch(position.runs[seat - 1], move, rallyTick);
  if (!next) return null;
  const idle = position.runs[2 - seat];
  const other = Object.isFrozen(idle) ? idle : Object.freeze({ ...idle });
  const first = seat === 1 ? next : other;
  const second = seat === 2 ? next : other;
  return freeze({ ...position, runs: [first, second], ...raceResult(position.starter, first, second, position.solo) });
}
