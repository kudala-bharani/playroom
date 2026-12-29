import { raceResult, raceSample, replayBatch, validateRace } from './rallyRace.js';

/**
 * @typedef {import('./rallyRace.js').RaceSeat} Seat
 * @typedef {512|1024|2048} MergeTarget
 * @typedef {Readonly<{
 *   seed:number, target:MergeTarget, solo:boolean, ticks:number, recent:string,
 *   tiles:number[], next:number, chain:number, charge:number, score:number, over:boolean, won:boolean
 * }>} MergeRun
 * @typedef {Readonly<{
 *   game:'merge', seed:number, target:MergeTarget, starter:Seat, turn:Seat, solo:boolean,
 *   runs:[MergeRun,MergeRun], winner:0|Seat, draw:boolean
 * }>} MergePosition
 * @typedef {{from:number,to:number,value:number,joined:boolean}} MergeSlide
 */

export const MERGE_LIMIT = 48;
export const MERGE_CHAIN = 5;
export const MERGE_CHARGE = 5;

/** @param {MergeRun} run @returns {MergeRun} */
function freezeRun(run) {
  Object.freeze(run.tiles);
  return Object.freeze(run);
}

/** @param {MergePosition} position @returns {MergePosition} */
function freezeMatch(position) {
  Object.freeze(position.runs);
  return Object.freeze(position);
}

// Start with an available pair, an open corner and room to move in all
// directions. Rotate the whole opening so no one is tied to a favorite edge.
/** @param {number} seed @param {MergeTarget} target @param {boolean} solo @returns {MergeRun} */
function start(seed, target, solo) {
  const tiles = Array(16).fill(0);
  const sample = raceSample(seed, 0);
  const quarterTurns = sample % 4;
  const cells = [4 + ((sample >> 2) & 1), 6 + ((sample >> 3) & 1),
    8 + ((sample >> 4) & 3), 12 + ((sample >> 6) & 3)];
  cells.forEach((index, i) => {
    for (let t = 0; t < quarterTurns; t++) index = (index % 4) * 4 + 3 - Math.floor(index / 4);
    tiles[index] = i < 2 ? 2 : 4;
  });
  return freezeRun({ seed, target, solo, tiles, next: 2, chain: 0, charge: 0, ticks: 0, recent: '', score: 0, over: false, won: false });
}

/**
 * @param {number} seed @param {MergeTarget} [target] @param {Seat} [starter] @param {boolean} [solo]
 * @returns {MergePosition}
 */
export function createMerge(seed, target = 2048, starter = 1, solo = false) {
  validateRace(seed, starter);
  if ((target !== 512 && target !== 1024 && target !== 2048) ||
      typeof solo !== 'boolean' || (solo && starter !== 1)) throw new RangeError('Invalid Merge setup');
  return freezeMatch({
    game: 'merge', seed, target, starter, turn: starter, solo, winner: 0, draw: false,
    runs: [start(seed, target, solo), start(seed, target, solo)],
  });
}

// Read from the edge being pushed toward. A pair occupies one output cell
// and advances the input by two. It can't be fused again in the same swipe.
/** @param {number} dir @param {number} line @param {number} offset */
function cell(dir, line, offset) {
  switch (dir) {
    case 0: return line + 4 * offset;
    case 1: return line * 4 + 3 - offset;
    case 2: return line + 4 * (3 - offset);
    default: return line * 4 + offset;
  }
}

/**
 * The renderer and engine share the same slide paths. Directions are
 * 0–3 clockwise from up. A blocked direction costs no move and no chain.
 * @param {number[]} tiles @param {number} dir
 * @returns {{board:number[], slides:MergeSlide[], fused:number}|null}
 */
export function mergeTilt(tiles, dir) {
  if (!Number.isInteger(dir) || dir < 0 || dir > 3) return null;
  const board = Array(16).fill(0);
  const slides = [];
  let fused = 0, moved = false;
  for (let line = 0; line < 4; line++) {
    const source = [];
    for (let i = 0; i < 4; i++) {
      const index = cell(dir, line, i);
      if (tiles[index]) source.push(index);
    }
    let output = 0;
    for (let i = 0; i < source.length; i++) {
      const from = source[i], to = cell(dir, line, output++);
      const value = tiles[from], joined = i + 1 < source.length && tiles[source[i+1]] === value;
      board[to] = joined ? value * 2 : value;
      moved ||= joined || from !== to;
      slides.push({ from, to, value, joined });
      if (joined) {
        fused += 2 * value;
        slides.push({ from: source[++i], to, value, joined });
      }
    }
  }
  return moved ? { board, slides, fused } : null;
}

/** @param {number[]} tiles */
export function canMerge(tiles) {
  return tiles.some((n, i) => !n || (i % 4 < 3 && n === tiles[i+1]) || (i < 12 && n === tiles[i+4]));
}

/** @param {MergeRun} run @param {number} dir @returns {MergeRun|null} */
export function mergeTick(run, dir) {
  if (run.over) return null;
  const tilt = mergeTilt(run.tiles, dir);
  if (!tilt) return null;
  const ticks = run.ticks + 1;
  const { board: tiles, fused } = tilt;
  const empty = [];
  for (let i = 0; i < 16; i++) if (!tiles[i]) empty.push(i);
  tiles[empty[raceSample(run.seed, ticks) % empty.length]] = run.next;
  const chain = fused ? Math.min(MERGE_CHAIN, run.chain + 1) : 0;
  // A dry slide breaks the multiplier but keeps any stored charge.
  // The fifth linked slide boosts every tile, including the next drop.
  // If this tilt already made the target, don't skip past it.
  let next = run.next;
  let charge = run.charge + Number(chain > 1);
  if (charge === MERGE_CHARGE && !tiles.includes(run.target)) {
    charge = 0;
    next *= 2;
    for (let i = 0; i < tiles.length; i++) tiles[i] *= 2;
  }
  const won = tiles.includes(run.target);
  const over = won || (!run.solo && ticks >= MERGE_LIMIT) || !canMerge(tiles);
  const score = run.score + fused * chain + (won ? mergeBonus(run.target, ticks) : 0);
  return freezeRun({ ...run, tiles, ticks, recent: (run.recent + dir).slice(-64), next, chain, charge, score, won, over });
}

/** @param {MergeTarget} target @param {number} ticks */
export function mergeBonus(target, ticks) {
  return target * (5 + Math.max(0, MERGE_LIMIT - ticks) / 4);
}

/** @param {MergePosition} position @param {Seat} seat @param {unknown} move @returns {MergePosition|null} */
export function advanceMerge(position, seat, move) {
  if (position.game !== 'merge' || position.draw || position.winner || (seat !== 1 && seat !== 2) ||
      (position.solo && seat !== 1)) return null;
  const next = replayBatch(position.runs[seat - 1], move, mergeTick);
  if (!next) return null;
  const idle = position.runs[2 - seat];
  const other = Object.isFrozen(idle) && Object.isFrozen(idle.tiles) ? idle : freezeRun({ ...idle, tiles: idle.tiles.slice() });
  const first = seat === 1 ? next : other;
  const second = seat === 2 ? next : other;
  return freezeMatch({ ...position, runs: [first, second], ...raceResult(position.starter, first, second, position.solo) });
}
