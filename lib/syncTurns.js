import { validParty } from './gameOptions.js';

// Secret answers arrive together online. A shared screen needs a covered
// handoff between turns, with no timer ticking while the device changes hands.

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {import('./partyTypes').PartyState & {
 *   phase:string, stage:number, covered:boolean, until:number, gains:number[]
 * }} SecretRound
 */

/** @param {'signal'|'sync'|'auction'|'bank'|'echo'|'sprint'} game @param {Settings} settings */
export function startSocial(game, settings) {
  const { count, starter, mode, botSeats, rounds, seconds, level } = settings;
  if (!validParty(game, settings)) throw new RangeError('Invalid party settings');
  return {
    count, starter, mode, botSeats: [...botSeats], rounds, seconds, level,
    points: Array(count).fill(0), winner: 0, draw: false, stage: 1, history: [],
  };
}

/** @param {number} seat @param {number} count */
export function seatInRange(seat, count) {
  return Number.isInteger(seat) && seat >= 1 && seat <= count;
}

/** @param {number} total @param {number[]} history */
export function drawPrompt(total, history) {
  const pool = Array.from({ length: total }, (_, i) => i).filter(i => !history.includes(i));
  return pool[Math.floor(Math.random() * pool.length)];
}

/** @param {Settings} state @param {number} now */
function deadline({ seconds }, now) {
  return seconds ? now + seconds * 1000 : 0;
}

// A null answer is pending. Games supply a distinct sentinel for timed-out seats.
export function ask(state, answers, now) {
  const { starter, stage, count, mode } = state;
  for (let i = 0; i < count; i++) {
    const seat = (starter + stage + i - 2) % count + 1;
    if (answers[seat - 1] !== null) continue;
    const covered = mode === 'local';
    return { ...state, turn: seat, covered, until: covered ? 0 : deadline(state, now) };
  }
  throw new Error('At least one person must play');
}

/** @param {SecretRound} state @param {number} now */
export function expired(state, now) {
  return Boolean(state.until && now >= state.until);
}

export function authorized(state, seat, move, now) {
  if (!move || typeof move !== 'object' || Array.isArray(move) ||
      move.phase !== state.phase || move.stage !== state.stage ||
      state.winner || state.draw || expired(state, now)) return false;
  if (state.phase === 'reveal' && seat === 0 && state.mode !== 'online') return true;
  return seatInRange(seat, state.count) && !state.botSeats.includes(seat) &&
    (state.phase === 'reveal' || state.mode === 'online' || seat === state.turn);
}

export function uncover(state, now) {
  // Restoring a covered, timed prompt on reload must not grant extra time.
  return { ...state, covered: false, until: state.until || deadline(state, now) };
}

export function advanceAnswers(state, answers, now) {
  // A quick answer from one person must never extend the shared timer.
  const next = ask(state, answers, now);
  return state.mode === 'local' ? next : { ...next, until: state.until };
}

export function timeouts(state, answers, missed) {
  return answers.map((answer, index) =>
    answer === null && (state.mode !== 'local' || state.turn === index + 1) ? missed : answer);
}

export function reveal(state, gains) {
  const points = state.points.map((score, i) => score + gains[i]);
  const final = state.rounds === state.stage;
  const best = Math.max(...points);
  const leaders = points.flatMap((score, i) => score === best ? [i + 1] : []);
  const winner = final && leaders.length === 1 ? leaders[0] : 0;
  return {
    ...state, turn: 0, until: 0, covered: false, phase: 'reveal',
    points, gains, winner, draw: final && !winner,
  };
}

// Deliberate allowlist. Never spread a private game state into a player view.
export function socialView(state) {
  const { game, count, mode, botSeats, rounds, seconds, level, starter, turn, covered,
    stage, phase, until, winner, draw, points, gains } = state;
  return { game, count, mode, botSeats: [...botSeats], rounds, seconds, level, starter, turn,
    covered, stage, phase, until, winner, draw, points: [...points], gains: [...gains] };
}
