// Seats start at 1. Pawn IDs and color indices start at 0. Each pawn stores
// steps along its own route, so entry into the home lane never wraps around.
/**
 * @typedef {Readonly<{
 *   seat: number, die: number, pawn: number, from: number, to: number,
 *   captured: number[], reason: 'choose' | 'move' | 'pass' | 'triple'
 * }>} LudoLast
 * @typedef {Readonly<{
 *   game: 'ludo', count: number, starter: number, turn: number, winner: number,
 *   die: number, sixes: number, pawns: number[][], last: LudoLast | null, rolls: number
 * }>} LudoPosition
 */

const COLORS = [[], [], [0, 2], [0, 1, 2], [0, 1, 2, 3]];
const YARD = -1;
const LANE = 51;
const HOME = 56;

/** @param {number} count */
export function colorsFor(count) {
  if (!Number.isInteger(count) || count < 2 || count > 4) throw new RangeError('Expected 2 to 4 players');
  return COLORS[count].slice();
}

/**
 * Return an absolute square on the shared path, or -1 off that path.
 * @param {number} seat
 * @param {number} count
 * @param {number} steps
 */
export function trackIndex(seat, count, steps) {
  if (!Number.isInteger(steps) || steps < 0 || steps >= LANE ||
      !Number.isInteger(seat) || seat < 1 || seat > count ||
      !Number.isInteger(count) || count < 2 || count > 4) return -1;
  return (13 * COLORS[count][seat - 1] + steps) % 52;
}

/** @param {number} square */
function safe(square) {
  return square % 13 === 0 || square % 13 === 8;
}

/** @param {LudoPosition} state */
function freezePosition(state) {
  for (const row of state.pawns) Object.freeze(row);
  Object.freeze(state.pawns);
  if (state.last) {
    Object.freeze(state.last.captured);
    Object.freeze(state.last);
  }
  return Object.freeze(state);
}

/** @param {number} count @param {number} [starter] @returns {LudoPosition} */
export function createLudo(count, starter = 1) {
  const colors = colorsFor(count);
  if (!Number.isInteger(starter) || starter < 1 || starter > count) throw new RangeError('Invalid starting seat');
  return freezePosition({
    game: 'ludo', count, starter, turn: starter, winner: 0, die: 0, sixes: 0,
    pawns: colors.map(() => [YARD, YARD, YARD, YARD]), last: null, rolls: 0,
  });
}

// Discard the four surplus byte values. Each face then has 42 outcomes.
export function rollDie() {
  const byte = new Uint8Array(1);
  do {
    crypto.getRandomValues(byte);
  } while (byte[0] >= 252);
  return 1 + byte[0] % 6;
}

/** @param {LudoPosition} state @returns {number[]} */
export function legalPawns({ winner, die, pawns, turn }) {
  if (winner || !Number.isInteger(die) || die < 1 || die > 6) return [];
  const legal = [];
  for (const [pawn, steps] of pawns[turn - 1].entries()) {
    if (steps === YARD ? die === 6 : steps + die <= HOME) legal.push(pawn);
  }
  return legal;
}

/**
 * Resolve the roll immediately unless two or more different moves are
 * possible. Pawns on the same square share a move, including in the yard.
 * @param {LudoPosition} position
 * @param {number} die
 * @returns {LudoPosition | null}
 */
export function rollLudo(position, die) {
  if (position.winner || position.die || !Number.isInteger(die) || die < 1 || die > 6) return null;
  const { turn, count, pawns } = position;
  const sixes = die === 6 ? position.sixes + 1 : 0;
  const pending = { ...position, die, sixes, rolls: position.rolls + 1 };
  const legal = sixes === 3 ? [] : legalPawns(pending);
  const row = pawns[turn - 1];
  if (legal.length && legal.every(pawn => row[pawn] === row[legal[0]])) {
    return moveLudo(pending, legal[0]);
  }

  const pass = !legal.length;
  return freezePosition({
    ...pending, pawns: pawns.map(row => row.slice()),
    turn: pass ? turn % count + 1 : turn,
    die: pass ? 0 : die, sixes: pass ? 0 : sixes,
    last: {
      seat: turn, die, pawn: -1, from: -1, to: -1, captured: [],
      reason: sixes === 3 ? 'triple' : pass ? 'pass' : 'choose',
    },
  });
}

/**
 * Stacks do not obstruct movement. Landing on an unsafe stack returns
 * every opposing pawn there to its yard. Record each capture separately.
 * @param {LudoPosition} position
 * @param {number} pawn
 * @returns {LudoPosition | null}
 */
export function moveLudo(position, pawn) {
  if (!legalPawns(position).includes(pawn)) return null;
  const { count, turn, die } = position;
  const pawns = position.pawns.map(row => row.slice());
  const row = pawns[turn - 1];
  const from = row[pawn];
  const to = from === YARD ? 0 : from + die;
  row[pawn] = to;

  const square = trackIndex(turn, count, to);
  const captured = [];
  if (square !== -1 && !safe(square)) {
    for (let seat = 1; seat <= count; seat++) {
      if (seat === turn) continue;
      const opponent = pawns[seat - 1];
      for (let i = 0; i < opponent.length; i++) {
        if (trackIndex(seat, count, opponent[i]) !== square) continue;
        opponent[i] = YARD;
        captured.push(seat);
      }
    }
  }

  const winner = row.every(steps => steps === HOME) ? turn : 0;
  const again = die === 6 || captured.length > 0 || to === HOME;
  return freezePosition({
    ...position, pawns, winner, die: 0,
    turn: again ? turn : turn % count + 1,
    sixes: !winner && die === 6 ? position.sixes : 0,
    last: { seat: turn, die, pawn, from, to, captured, reason: 'move' },
  });
}

/**
 * Estimate the cost of losing this pawn before the next turn. Two enemies
 * needing the same face in one seat count as one threat, not two chances.
 * @param {LudoPosition} state
 * @param {number} seat
 * @param {number} steps
 */
function exposure(state, seat, steps) {
  const target = trackIndex(seat, state.count, steps);
  if (target === -1 || safe(target)) return 0;
  let survival = 1;
  for (let other = 1; other <= state.count; other++) {
    if (other === seat) continue;
    const faces = new Set();
    for (const start of state.pawns[other - 1]) {
      const origin = trackIndex(other, state.count, start);
      if (origin === -1) continue;
      const distance = (52 + target - origin) % 52;
      if (distance > 0 && distance <= 6 && start + distance < LANE) faces.add(distance);
    }
    survival *= 1 - faces.size / 6;
  }
  return (1 - survival) * (65 + 2 * steps);
}

/**
 * Secure finishes, return rivals to their yards, and keep advanced pawns
 * out of danger. Break close calls randomly for variety between games.
 * @param {LudoPosition} position
 * @param {() => number} [random]
 * @returns {number | null}
 */
export function choosePawn(position, random = Math.random) {
  const { turn, count, pawns } = position;
  const seen = new Set();
  let choice = null;
  let best = -Infinity;
  for (const pawn of legalPawns(position)) {
    const from = pawns[turn - 1][pawn];
    if (seen.has(from)) continue;
    seen.add(from);
    const next = moveLudo(position, pawn);
    if (!next?.last) continue;
    if (next.winner) return pawn;
    const { to, captured } = next.last;
    const square = trackIndex(turn, count, to);
    let score = to / 10 + random() * 2;
    if (to === HOME) score += 180;
    else if (from < LANE && to >= LANE) score += 30;
    else if (from === YARD) score += 27;
    else if (safe(square)) score += 11;
    if (captured.length) {
      score += 95 * captured.length;
      for (const seat of new Set(captured)) {
        for (const steps of pawns[seat - 1]) {
          if (trackIndex(seat, count, steps) === square) score += steps;
        }
      }
    }
    score += exposure(position, turn, from) - exposure(next, turn, to);
    if (score > best) {
      best = score;
      choice = pawn;
    }
  }
  return choice;
}
