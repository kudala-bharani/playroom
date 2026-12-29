import {
  advanceAnswers, ask, authorized, expired, reveal, socialView, startSocial, timeouts, uncover,
} from './syncTurns.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {'bank'|'roll'|'out'} Decision
 * @typedef {import('./syncTurns.js').SecretRound & {
 *   game:'bank', phase:'decide'|'shake'|'reveal', faces:number[], pot:number,
 *   shield:boolean, outcome:'safe'|'saved'|'bust'|'shield'|'limit'|'rolling'
 * }} Board
 * @typedef {Board & {choices:(Decision|null)[]}} BankPosition
 * @typedef {Board & {ready:boolean[], mine:Decision|null}} BankView
 */

export const maxRolls = 6;
const shakeTime = 720;

// All players face the same risk. Bots decide before human choices exist
// and can see only public scores and how many throws are left.
function botDecision(board, seat) {
  const {pot, shield, level, faces, points, stage, rounds, gains} = board;
  const target = Math.max(...points.map((v,i) => v + gains[i])) - points[seat-1];
  if (stage === rounds && target > pot) return 'roll';
  if (shield) return 'roll';
  const limit = {easy: 10, medium: 15, hard: 9}[level] + (seat % 3) - 1;
  const save = pot >= limit || (faces.length === maxRolls - 1 && pot >= limit - 3);
  const change = Math.random() < {easy:.24, medium:.12, hard:.06}[level];
  return save !== change ? 'bank' : 'roll';
}

function decide(board, now) {
  const choices = board.gains.map((kept, i) => kept ? 'out' :
    board.botSeats.includes(i+1) ? botDecision(board,i+1) : null);
  const next = {...board, phase:'decide', choices};
  if (!choices.includes(null)) return commit(next, choices, now);
  return ask(next,choices,now);
}

function deal(board, now) {
  // Every player gets a genuine choice on the first roll.
  const first = (board.level === 'hard' ? 3 : 2);
  const die = first + Math.floor(Math.random() * (7-first));
  return decide({
    ...board, game:'bank', outcome:'safe', faces:[die], pot:die,
    gains:Array(board.count).fill(0), shield:board.level==='easy',
  }, now);
}

/** @param {Settings} settings @param {number} now @returns {BankPosition} */
export function createBank(settings, now) {
  return deal(startSocial('bank',settings),now);
}

function commit(state, choices, now) {
  if (choices.includes(null)) return advanceAnswers({...state,choices},choices,now);
  const gains = choices.map((choice,i) => choice === 'bank' ? state.pot : state.gains[i]);
  if (!choices.includes('roll')) return reveal({...state,choices,outcome:'saved'},gains);
  // Keep an explicit rolling phase. A reload resumes the same pending roll,
  // and the number does not exist in the browser until the server rolls it.
  return {...state,choices,turn:0,covered:false,phase:'shake',outcome:'rolling',until:now+shakeTime,gains};
}

/** @param {BankPosition} state @param {number} now @returns {BankPosition|null} */
export function tickBank(state, now) {
  if (!expired(state,now) || state.winner || state.draw) return null;
  if (state.phase === 'decide') return commit(state,timeouts(state,state.choices,'bank'),now);
  if (state.phase !== 'shake') return null;
  const die = 1 + Math.floor(Math.random()*6);
  const faces = [...state.faces,die];
  const bad = die === 1 || state.level === 'hard' && die === 2;
  if (bad && !state.shield) return reveal({...state,faces,outcome:'bust'},state.gains);
  const pot = state.pot + (bad ? 0 : die);
  const rolled = {...state,faces,pot,shield:state.shield && !bad};
  if (faces.length === maxRolls) {
    return reveal({...rolled,outcome:'limit'},state.gains.map(kept => kept || pot));
  }
  return decide({...rolled,outcome:bad ? 'shield' : 'safe'},now);
}

/** @param {BankPosition} state @param {number} seat @param {any} move @param {number} now @returns {BankPosition|null} */
export function stepBank(state,seat,move,now) {
  if (!authorized(state,seat,move,now)) return null;
  if (state.phase === 'reveal') return move.kind==='next' ? deal({...state,stage:state.stage+1},now) : null;
  if (state.phase !== 'decide' || move.roll !== state.faces.length || state.choices[seat-1] !== null) return null;
  if (state.covered) return move.kind==='open' ? uncover(state,now) : null;
  if (move.kind !== 'bank' && move.kind !== 'roll') return null;
  const choices = state.choices.slice();
  choices[seat-1] = move.kind;
  return commit(state,choices,now);
}

/** @param {BankPosition} state @param {number} seat @returns {BankView} */
export function bankView(state,seat) {
  const {faces,pot,outcome,shield,choices} = state;
  if (!Array.isArray(faces) || !faces.length || faces.length>maxRolls ||
      faces.some(n=>!Number.isInteger(n) || n<1 || n>6) || !Number.isInteger(pot) || pot<2 ||
      !['decide','shake','reveal'].includes(state.phase) ||
      state.phase==='shake' && (!Number.isFinite(state.until) || state.until<=0) ||
      !Array.isArray(choices) || choices.length!==state.count ||
      choices.some(c=>![null,'bank','roll','out'].includes(c))) {
    throw new Error('Invalid roll history');
  }
  return {...socialView(state),game:'bank',phase:state.phase,faces:[...faces],pot,outcome,shield,
    ready:choices.map(choice=>choice!==null),
    mine:!state.covered && seat>0 && !state.botSeats.includes(seat) && (state.mode==='online' || state.turn===seat) ? choices[seat-1] : null};
}
