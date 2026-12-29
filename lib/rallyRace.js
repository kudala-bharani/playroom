// Shared protocol for Road Rally and Merge 2048. Each seat owns its own
// timeline. A move can only advance it by replaying a bounded input string.
/** @typedef {1|2} RaceSeat */

/** @param {number} seed @param {RaceSeat} starter */
export function validateRace(seed, starter) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid race seed');
  if (starter !== 1 && starter !== 2) throw new RangeError('Invalid starting seat');
}

// Counter-based sampling makes the next course element independent of
// the player's choices and how many random values the renderer needs.
/** @param {number} seed @param {number} index */
export function raceSample(seed, index) {
  let x = (seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * @template {{ticks:number, over:boolean}} R
 * @param {R} first
 * @param {unknown} move
 * @param {(run:R, digit:number) => R|null} step
 * @returns {R|null}
 */
export function replayBatch(first, move, step) {
  const prefix = first.ticks + ':';
  if (first.over || typeof move !== 'string' || !move.startsWith(prefix) ||
      move.length <= prefix.length || move.length > prefix.length + 64) return null;
  let run = first;
  for (let i = prefix.length; i < move.length; i++) {
    const next = step(run, move.charCodeAt(i) - 48);
    if (!next) return null;
    run = next;
  }
  return run;
}

/**
 * @param {RaceSeat} starter
 * @param {{score:number, over:boolean}} first
 * @param {{score:number, over:boolean}} second
 * @param {boolean} solo
 * @returns {{turn:RaceSeat, winner:0|RaceSeat, draw:boolean}}
 */
export function raceResult(starter, first, second, solo) {
  const both = !solo && first.over && second.over;
  return {
    turn: solo || first.over === second.over ? starter : first.over ? 2 : 1,
    winner: !both || first.score === second.score ? 0 : first.score > second.score ? 1 : 2,
    draw: both && first.score === second.score,
  };
}
