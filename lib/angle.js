import {
  advanceRound, drawSeed, frozen, initialRound, questionIndex, restoreRound, revealed,
  roundView, sampler, validSeed,
} from './quizRound.js';

/**
 * @typedef {import('./quizRound.js').Level} Level
 * @typedef {import('./quizRound.js').Seat} Seat
 * @typedef {import('./quizRound.js').Round} Round
 * @typedef {Readonly<Round & {game:'angle',seed:number}>} AnglePosition
 * @typedef {Readonly<{actual:number, guess:number, earned:number}>} Estimate
 * @typedef {Readonly<Round & {
 *   game:'angle', index:number, total:number, rotation:number,
 *   end:[number,number], reflex:boolean, feedback:Estimate|null, history:Estimate[]
 * }>} AngleView
 */

export const ANGLES_PER_SEAT = 5;

/** @param {boolean} solo */
function totalFor(solo) {
  return ANGLES_PER_SEAT * (solo ? 1 : 2);
}

/** @param {Level} level @param {Seat} starter @param {boolean} solo @param {number} seed @returns {AnglePosition} */
function init(level,starter,solo,seed) {
  return frozen({ ...initialRound(level,starter,solo), game:'angle', seed });
}

/**
 * Five bands span the playable arc. Both players draw once from each band
 * without sharing answers. Keep at least 10° clear around the starting ray
 * so the two endpoints remain distinct on a small screen.
 * @param {AnglePosition} position
 */
export function angleSheet(position) {
  const rnd = sampler(position.seed);
  const easy = position.level === 'easy', hard = position.level === 'hard';
  const count = hard ? 341 : easy ? 18 : 171;
  const range = Array.from({length:count},(_,i)=>10 + i*(easy ? 10 : 1));
  const bands = Array.from({length:ANGLES_PER_SEAT},(_,i)=>
    rnd.shuffle(range.slice(Math.floor(i*count/ANGLES_PER_SEAT),Math.floor((i+1)*count/ANGLES_PER_SEAT))));
  const a = rnd.shuffle(bands.map(b=>b[0]));
  const b = rnd.shuffle(bands.map(b=>b[1]));
  const values = position.solo ? a : a.flatMap((x,i)=>[x,b[i]]);
  return values.map(actual=>({ actual, rotation:hard ? rnd.pick(24)*15 : 0 }));
}

/**
 * @param {Level} [level] @param {Seat} [starter] @param {boolean} [solo]
 * @param {AnglePosition|null} [previous] @param {() => number} [random]
 * @returns {AnglePosition}
 */
export function createAngle(level = 'medium', starter = 1, solo = true, previous = null, random = Math.random) {
  const seed = drawSeed(random);
  const candidate = init(level,starter,solo,seed);
  return previous?.seed === seed ? init(level,starter,solo,(seed + 1) >>> 0) : candidate;
}

/** @param {number} guess @param {number} actual */
export function anglePoints(guess,actual) {
  return Math.max(0,100 - 2*Math.abs(guess-actual));
}

/** @param {AnglePosition} position @param {unknown} move @returns {AnglePosition|null} */
export function stepAngle(position, move) {
  if (!position || position.game !== 'angle' || !validSeed(position.seed)) return null;
  const next = advanceRound(position,move,totalFor(position.solo),value=>{
    if (value < 0 || value > (position.level === 'hard' ? 360 : 180)) return null;
    return anglePoints(value,angleSheet(position)[questionIndex(position)].actual);
  });
  return next ? frozen({ ...next, game:'angle', seed:position.seed }) : null;
}

/** @param {AnglePosition} position @returns {AngleView} */
export function angleView(position) {
  const sheet = angleSheet(position);
  const index = questionIndex(position);
  const { actual, rotation } = sheet[index];
  const rad = actual * Math.PI/180;
  /** @type {[number,number]} */
  const end = [Math.round(Math.cos(rad) * 10000)/10000, -Math.round(Math.sin(rad) * 10000)/10000];
  /** @type {Estimate[]} */
  const history = [];
  for (let i = 0; i < position.moves.length; i += 2) {
    const guess = /** @type {number} */ (position.moves[i]);
    const target = sheet[i/2].actual;
    history.push(Object.freeze({ actual:target, guess, earned:anglePoints(guess,target) }));
  }
  Object.freeze(history);
  Object.freeze(end);
  return frozen({
    ...roundView(position), game:'angle', index, total:sheet.length, rotation, end, reflex:actual>180,
    history, feedback:revealed(position) ? history[index] : null,
  });
}

/** @param {unknown} value @returns {AnglePosition|null} */
export function restoreAngle(value) {
  return restoreRound(value,'angle',ANGLES_PER_SEAT*2,init,stepAngle);
}
