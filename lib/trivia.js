import { cards } from './triviaCards.js';
import { advanceAnswers, ask, authorized, drawPrompt, expired, reveal, socialView, timeouts, uncover } from './syncTurns.js';
import { validParty } from './gameOptions.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {import('./syncTurns.js').SecretRound & { game:'trivia', phase:'answer'|'reveal' }} Board
 * @typedef {Board & { history:number[], order:number[], answers:(number|null)[] }} TriviaPosition
 * @typedef {Board & { topic:string, question:string, choices:string[], ready:boolean[],
 *    answers:(number|null)[], correct:number|null, fact:string }} TriviaView
 */

function deal(state, now) {
  const index = drawPrompt(cards[state.level].length,state.history);
  const order = [0,1,2,3];
  for (let i=3;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [order[i],order[j]] = [order[j],order[i]];
  }
  // Commit bot guesses up front. They do not look at other seats' answers.
  const answers = Array(state.count).fill(null);
  for (const seat of state.botSeats) {
    const chance = {easy:.4,medium:.62,hard:.81}[state.level];
    answers[seat-1] = order.indexOf(Math.random() < chance ? 0 : 1+Math.floor(Math.random()*3));
  }
  return ask({...state, phase:'answer', answers, order,
    history:[...state.history,index], gains:Array(state.count).fill(0)}, answers, now);
}

/** @param {Settings} settings @param {number} now @returns {TriviaPosition} */
export function createTrivia(settings,now) {
  if (!validParty('trivia', settings)) throw new RangeError('Invalid trivia settings');
  return deal({ ...settings, game:'trivia', stage:1, points:Array(settings.count).fill(0),
    winner:0, draw:false, history:[] },now);
}

function finish(state, answers, now) {
  if (answers.includes(null)) return advanceAnswers({...state,answers},answers,now);
  return reveal({...state,answers},answers.map(n => Number(state.order[n] === 0)));
}

/** @param {TriviaPosition} state @param {number} now @returns {TriviaPosition|null} */
export function tickTrivia(state, now) {
  if (!expired(state,now)) return null;
  return finish(state,timeouts(state,state.answers,-1),now);
}

/** @param {TriviaPosition} state @param {number} seat @param {unknown} input @param {number} now @returns {TriviaPosition|null} */
export function stepTrivia(state,seat,input,now) {
  if (!authorized(state,seat,input,now)) return null;
  const { kind, choice } = /** @type {{ kind:string, choice:number }} */ (input);
  if (state.phase === 'reveal') return kind === 'next' ? deal({...state,stage:state.stage+1}, now) : null;
  if (state.covered) return kind === 'open' ? uncover(state,now) : null;
  if (kind !== 'answer' || state.answers[seat-1] !== null || !Number.isInteger(choice) || choice<0 || choice>3) return null;
  const answers = state.answers.slice();
  answers[seat-1] = choice;
  return finish(state,answers,now);
}

/** @param {TriviaPosition} state @param {number} seat @returns {TriviaView} */
export function triviaView(state,seat) {
  const {history,level,order,answers,phase,covered} = state;
  const shown = phase === 'reveal';
  const [topic,question,...items] = cards[level][history.at(-1)];
  return { ...socialView(state), topic, question:covered ? '' : question,
    choices:covered ? [] : order.map(i=>items[i]),
    ready:answers.map(n=>n !== null),
    answers:answers.map((n,i)=>shown || state.mode==='online' && seat===i+1 ? n : null),
    correct:shown ? order.indexOf(0) : null, fact:shown ? items[4] : '' };
}
