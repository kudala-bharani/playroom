import { prompts } from './syncPrompts.js';
import {
  advanceAnswers, ask, authorized, drawPrompt, expired, reveal,
  socialView, startSocial, timeouts, uncover,
} from './syncTurns.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {{ choice:number, prediction:number }} Pick
 * @typedef {import('./syncTurns.js').SecretRound & { game:'sync', phase:'pick'|'reveal' }} Board
 * @typedef {Board & { history:number[], order:number[], answers:(Pick|null)[] }} SyncPosition
 * @typedef {Board & {
 *   theme:string, question:string, choices:string[], ready:boolean[],
 *   answers:(Pick|null)[], matches:number[]
 * }} SyncView
 */

export const botTastes = ['cozy', 'bold', 'silly'];

function deal(state, now) {
  const index = drawPrompt(prompts.length, state.history);
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.length = { easy: 2, medium: 3, hard: 4 }[state.level];
  const answers = Array(state.count).fill(null);

  // Each bot commits before anyone can answer. Its visible preference is
  // a clue, never a guarantee. Predictions don't read other players' choices.
  state.botSeats.forEach((seat, personality) => {
    const favorite = order.indexOf(personality);
    const choice = favorite >= 0 && Math.random() < .8 ? favorite : Math.floor(Math.random() * order.length);
    const prediction = Array.from({ length: state.count - 1 }, () => Math.random() < 1 / order.length)
      .filter(Boolean).length;
    answers[seat - 1] = { choice, prediction };
  });
  return ask({
    ...state, game: 'sync', phase: 'pick', history: [...state.history, index],
    answers, order, gains: Array(state.count).fill(0),
  }, answers, now);
}

/** @param {Settings} settings @param {number} now @returns {SyncPosition} */
export function createSync(settings, now) {
  return deal(startSocial('sync', settings), now);
}

function countMatches(answers) {
  return answers.map(answer => answer && answer.choice >= 0
    ? answers.filter(other => other?.choice === answer.choice).length - 1 : 0);
}

function afterPick(state, answers, now) {
  if (answers.includes(null)) return advanceAnswers({ ...state, answers }, answers, now);
  const matches = countMatches(answers);
  const gains = answers.map((answer, i) =>
    answer.choice < 0 ? 0 : matches[i] + Number(matches[i] === answer.prediction));
  return reveal({ ...state, answers }, gains);
}

/** @param {SyncPosition} state @param {number} now @returns {SyncPosition|null} */
export function tickSync(state, now) {
  if (!expired(state, now)) return null;
  return afterPick(state, timeouts(state, state.answers, { choice: -1, prediction: -1 }), now);
}

/**
 * @param {SyncPosition} state @param {number} seat @param {unknown} input @param {number} now
 * @returns {SyncPosition|null}
 */
export function stepSync(state, seat, input, now) {
  if (!authorized(state, seat, input, now)) return null;
  const move = /** @type {{ kind:string, choice:number, prediction:number }} */ (input);
  if (state.phase === 'reveal') {
    return move.kind === 'next' ? deal({ ...state, stage: state.stage + 1 }, now) : null;
  }
  if (state.covered) return move.kind === 'open' ? uncover(state, now) : null;
  const { choice, prediction } = move;
  if (move.kind !== 'pick' || state.answers[seat - 1] !== null ||
      !Number.isInteger(choice) || choice < 0 || choice >= state.order.length ||
      !Number.isInteger(prediction) || prediction < 0 || prediction >= state.count) return null;
  const answers = state.answers.slice();
  answers[seat - 1] = { choice, prediction };
  return afterPick(state, answers, now);
}

/** @param {SyncPosition} state @param {number} seat @returns {SyncView} */
export function syncView(state, seat) {
  const { answers, phase, history, order, covered } = state;
  const [theme, question, ...options] = prompts[history.at(-1)];
  const shown = phase === 'reveal';
  const visible = answers.map((answer, i) =>
    answer && (shown || (state.mode === 'online' && seat === i + 1 && !state.botSeats.includes(seat)))
      ? { ...answer } : null);
  return {
    ...socialView(state),
    theme: covered ? '' : theme, question: covered ? '' : question,
    choices: covered ? [] : order.map(i => options[i]),
    ready: answers.map(answer => answer !== null),
    answers: visible, matches: shown ? countMatches(answers) : [],
  };
}
