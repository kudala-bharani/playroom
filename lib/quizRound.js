/**
 * Shared scoring and restoration for Brain Blitz and Angle Quest. A question
 * and its reveal are distinct server states, so slow players never miss an
 * explanation. The next player is the only one who can advance the reveal.
 *
 * @typedef {'easy'|'medium'|'hard'} Level
 * @typedef {1|2} Seat
 * @typedef {{
 *   level:Level, starter:Seat, turn:Seat, solo:boolean, moves:(number|'next')[],
 *   points:[number,number], winner:0|Seat, draw:boolean
 * }} Round
 */

/** @param {Level} level @param {Seat} starter @param {boolean} solo */
export function validStart(level, starter, solo) {
  return ['easy','medium','hard'].includes(level) && typeof solo === 'boolean' &&
    (starter === 1 || (!solo && starter === 2));
}

/** @param {number} seed */
export function validSeed(seed) {
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}

/** @param {() => number} random */
export function drawSeed(random) {
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new RangeError('Invalid random sample');
  return Math.floor(sample * 0x100000000);
}

// Recreate a private question sheet from one saved game seed. No seed travels
// with the public view. Bound the number of samples, even for constant seeds.
/** @param {number} seed */
export function sampler(seed) {
  return {
    /** @param {number} n */
    pick(n) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 0x100000000 * n);
    },
    /** @template T @param {T[]} items */
    shuffle(items) {
      for (let i = items.length-1; i > 0; i--) {
        const j = this.pick(i+1);
        [items[i],items[j]] = [items[j],items[i]];
      }
      return items;
    },
  };
}

/** @param {Level} level @param {Seat} starter @param {boolean} solo @returns {Round} */
export function initialRound(level, starter, solo) {
  if (!validStart(level, starter, solo)) throw new RangeError('Invalid round setup');
  return { level, starter, solo, turn:starter, moves:[], points:[0,0], winner:0, draw:false };
}

/** @param {Round} position */
export function questionIndex(position) {
  return Math.floor(position.moves.length / 2);
}

/** @param {Round} position */
export function revealed(position) {
  return position.moves.length % 2 !== 0;
}

/** @param {Round} state @returns {Round} */
export function roundView(state) {
  const { level, starter, turn, solo, moves, winner, draw } = state;
  return { level, starter, turn, solo, moves:moves.slice(), winner, draw, points:[...state.points] };
}

/** @template {Round} T @param {T} round @returns {Readonly<T>} */
export function frozen(round) {
  Object.freeze(round.moves);
  Object.freeze(round.points);
  return Object.freeze(round);
}

/**
 * An illegal answer returns null, while a correct but imprecise estimate
 * can legitimately score zero.
 * @param {Round} position @param {unknown} move @param {number} total
 * @param {(value:number) => number|null} score @returns {Round|null}
 */
export function advanceRound(position, move, total, score) {
  if (position.winner || position.draw) return null;
  const next = roundView(position);
  if (revealed(position)) {
    if (move !== 'next') return null;
    next.moves.push(move);
  } else {
    if (typeof move !== 'number' || !Number.isSafeInteger(move)) return null;
    const earned = score(move);
    if (earned === null) return null;
    next.points[position.turn - 1] += earned;
    next.moves.push(move);
    if (!position.solo) next.turn = position.turn === 1 ? 2 : 1;
    if (questionIndex(position) + 1 === total) {
      const [a,b] = next.points;
      next.draw = a === b;
      next.winner = next.draw ? 0 : a > b ? 1 : 2;
    }
  }
  return next;
}

/** @param {unknown} value @param {readonly (string|number)[]} expected */
export function sameList(value, expected) {
  return Array.isArray(value) && value.length === expected.length && expected.every((x,i) => value[i] === x);
}

/**
 * Never accept cached scores, winners or seats without replaying the moves.
 * @template {Round & { seed:number, game:string }} T
 * @param {unknown} value @param {string} game @param {number} total
 * @param {(level:Level, starter:Seat, solo:boolean, seed:number) => T} init
 * @param {(state:T, move:unknown) => T|null} step
 * @returns {T|null}
 */
export function restoreRound(value, game, total, init, step) {
  if (!value || typeof value !== 'object') return null;
  const saved = /** @type {T} */ (value);
  const {level, starter, solo, seed, moves} = saved;
  if (saved.game !== game || !validStart(level,starter,solo) || !validSeed(seed) ||
      !Array.isArray(moves) || moves.length >= total * 2) return null;
  let state = init(level,starter,solo,seed);
  for (const move of moves) {
    const next = step(state,move);
    if (!next) return null;
    state = next;
  }
  return saved.turn === state.turn && saved.winner === state.winner && saved.draw === state.draw &&
    sameList(saved.points,state.points) ? state : null;
}
