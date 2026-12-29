import { pairs } from './signalWords.js';
import {
  advanceAnswers, ask, authorized, drawPrompt, expired, reveal, seatInRange,
  socialView, startSocial, timeouts, uncover,
} from './syncTurns.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {import('./syncTurns.js').SecretRound & {
 *   game:'signal', phase:'clue'|'vote'|'reveal', odd:number,
 *   clues:(string|null)[], votes:(number|null)[]
 * }} Board
 * @typedef {Board & { history:number[], side:number }} SignalPosition
 * @typedef {Board & { word:string, oddWord:string, ready:boolean[] }} SignalView
 */

export const SIGNAL_LIMIT = 42;

/** @param {unknown} input @param {string} word */
export function clueProblem(input, word) {
  if (typeof input !== 'string' || !/[\p{L}\p{N}]/u.test(input)) return 'Give a short clue in words.';
  if (input.length > SIGNAL_LIMIT || /\p{C}/u.test(input)) return 'Keep it to one short line.';
  const plain = input.normalize('NFKC').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if ((' ' + plain + ' ').includes(' ' + word.toLowerCase() + ' ') ||
      plain.replaceAll(' ', '') === word.toLowerCase().replaceAll(' ', '')) {
    return 'Describe the word without saying it.';
  }
  return '';
}

function signalAt(state, seat) {
  const pair = pairs[state.level][state.history.at(-1)];
  return pair[seat === state.odd ? 1 - state.side : state.side];
}

function deal(state, now) {
  const index = drawPrompt(pairs[state.level].length, state.history);
  const next = {
    ...state, game: 'signal', phase: 'clue', history: [...state.history, index],
    side: Math.floor(Math.random() * 2), odd: Math.floor(Math.random() * state.count) + 1,
    clues: Array(state.count).fill(null), votes: Array(state.count).fill(null), gains: Array(state.count).fill(0),
  };
  // Give bots different clues even when they have the same secret.
  for (const seat of next.botSeats) {
    const [, ...hints] = signalAt(next, seat);
    const left = hints.filter(clue => !next.clues.includes(clue));
    next.clues[seat - 1] = left[Math.floor(Math.random() * left.length)];
  }
  return ask(next, next.clues, now);
}

/** @param {Settings} settings @param {number} now @returns {SignalPosition} */
export function createSignal(settings, now) {
  return deal(startSocial('signal', settings), now);
}

// The bot can see only its own word and the public clues. It recognizes
// familiar descriptions, but free-form hints (and bluffs) can fool it.
function botVote(own, clues, seat, level) {
  const noise = { easy: .48, medium: .24, hard: .1 }[level];
  if (Math.random() < noise) return Math.floor(Math.random() * clues.length) + 1;
  const tokens = text => text.toLowerCase().split(/[^a-z]+/).filter(s => s.length > 2);
  const familiar = new Set(own.flatMap(tokens));
  const others = clues.flatMap((clue, i) => i + 1 === seat || !clue ? [] : [i + 1]);
  const suspects = others.filter(i => !tokens(clues[i - 1]).some(word => familiar.has(word)));
  if (suspects.length === others.length && others.length > 1) return seat;
  const pool = suspects.length ? suspects : others;
  return pool[Math.floor(Math.random() * pool.length)] ?? seat;
}

function afterClue(state, clues, now) {
  if (clues.includes(null)) return advanceAnswers({ ...state, clues }, clues, now);
  const votes = state.votes.slice();
  for (const seat of state.botSeats) votes[seat - 1] = botVote(signalAt(state, seat), clues, seat, state.level);
  return ask({ ...state, phase: 'vote', clues, votes }, votes, now);
}

function afterVote(state, votes, now) {
  if (votes.includes(null)) return advanceAnswers({ ...state, votes }, votes, now);
  const { odd, clues } = state;
  const slippedBy = votes.every((vote, i) => i + 1 === odd || (vote && vote !== odd));
  const gains = votes.map((vote, i) =>
    Number(vote === odd) + Number(i + 1 === odd && slippedBy && !!clues[i] && !!vote));
  return reveal({ ...state, votes }, gains);
}

/** @param {SignalPosition} state @param {number} now @returns {SignalPosition|null} */
export function tickSignal(state, now) {
  if (!expired(state, now)) return null;
  return state.phase === 'clue' ? afterClue(state, timeouts(state, state.clues, ''), now) :
    afterVote(state, timeouts(state, state.votes, 0), now);
}

/**
 * @param {SignalPosition} state @param {number} seat @param {unknown} input @param {number} now
 * @returns {SignalPosition|null}
 */
export function stepSignal(state, seat, input, now) {
  if (!authorized(state, seat, input, now)) return null;
  const move = /** @type {{ kind:string, clue:string, vote:number }} */ (input);
  if (state.phase === 'reveal') {
    return move.kind === 'next' ? deal({ ...state, stage: state.stage + 1 }, now) : null;
  }
  if (state.covered) return move.kind === 'open' ? uncover(state, now) : null;
  if (state.phase === 'clue' && move.kind === 'clue' && state.clues[seat - 1] === null) {
    if (clueProblem(move.clue, signalAt(state, seat)[0])) return null;
    const clues = state.clues.slice();
    clues[seat - 1] = move.clue.trim().replace(/\s+/g, ' ');
    return afterClue(state, clues, now);
  }
  if (state.phase === 'vote' && move.kind === 'vote' && state.votes[seat - 1] === null) {
    if (!seatInRange(move.vote, state.count)) return null;
    const votes = state.votes.slice();
    votes[seat - 1] = move.vote;
    return afterVote(state, votes, now);
  }
  return null;
}

/** @param {SignalPosition} state @param {number} seat @returns {SignalView} */
export function signalView(state, seat) {
  const { count, clues, votes, phase, odd } = state;
  const shown = phase === 'reveal';
  const personal = !state.covered && seatInRange(seat, count) && !state.botSeats.includes(seat)
    && (state.mode === 'online' || seat === state.turn);
  return {
    ...socialView(state),
    ready: (phase === 'clue' ? clues : votes).map(entry => entry !== null),
    clues: phase === 'clue' ? Array(count).fill(null) : [...clues],
    votes: shown ? [...votes] : Array(count).fill(null),
    word: shown ? signalAt(state, 0)[0] : personal ? signalAt(state, seat)[0] : '',
    odd: shown ? odd : 0, oddWord: shown ? signalAt(state, odd)[0] : '',
  };
}
