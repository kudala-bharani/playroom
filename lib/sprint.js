import { sprintFamiliar, sprintLexicon, sprintRacks } from './sprintWords.js';
import { advanceAnswers, ask, authorized, drawPrompt, expired, reveal, socialView, startSocial, uncover } from './syncTurns.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {import('./syncTurns.js').SecretRound & {
 *  game:'sprint', phase:'find'|'reveal', rack:string, gold:string, lists:string[][], ready:boolean[]
 * }} SprintRound
 * @typedef {SprintRound & { history:number[] }} SprintPosition
 * @typedef {SprintRound & { counts:number[], examples:string[] }} SprintView
 */

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i],result[j]] = [result[j],result[i]];
  }
  return result;
}

export const sprintValues = [0,0,0,1,2,3,5];

/** @param {string} word */
export function sprintPoints(word) {
  return sprintValues[word.length] ?? 0;
}

/** @param {Pick<SprintRound,'rack'|'gold'|'level'>} board @param {unknown} word @param {string[]} [found] */
export function sprintError(board, word, found = []) {
  const min = board.level === 'easy' ? 3 : 4;
  if (typeof word !== 'string' || word.length < min) return 'Use at least ' + min + ' letters.';
  if (word.length > 6 || !/^[A-Z]+$/.test(word) || [...word].some(c => !board.rack.includes(c))) {
    return 'Use letters from the wheel.';
  }
  if (new Set(word).size !== word.length) return 'Use each tile once.';
  if (board.gold && !word.includes(board.gold)) return 'Include the gold ' + board.gold + '.';
  if (!sprintLexicon.has(word)) return 'Not in the word list.';
  if (found.includes(word)) return 'Already found!';
  return '';
}

function familiar(rack, level) {
  return sprintFamiliar.filter(word =>
    (level === 'easy' || word.length >= 4) && [...word].every(c => rack.includes(c)));
}

function deal(state, now) {
  const index = drawPrompt(sprintRacks.length, state.history);
  const seed = sprintRacks[index];
  const tiles = shuffle(seed);
  // Avoid simply spelling the parent word around the wheel, even in tests
  // with a fixed random source.
  for (let j = 1; j < tiles.length && sprintLexicon.has(tiles.join('')); j++) {
    [tiles[0],tiles[j]] = [tiles[j],tiles[0]];
  }
  const rack = tiles.join('');
  const choices = familiar(seed, state.level);
  // A required letter should leave plenty of recognizable options.
  const candidates = [...seed].filter(c => choices.filter(w => w.includes(c)).length >= 8);
  const gold = state.level === 'hard' ? shuffle(candidates)[0] : '';
  const eligible = choices.filter(w => !gold || w.includes(gold));
  const ready = Array(state.count).fill(false);
  const lists = Array.from({length:state.count}, () => []);
  for (const seat of state.botSeats) {
    // Decide the bots before any person plays. Fewer words in shorter rounds.
    const pace = {easy:3, medium:4, hard:6}[state.level];
    const count = Math.max(1, pace + Math.floor(Math.random()*3) - 1 +
      (state.seconds === 30 ? -1 : state.seconds === 90 ? 1 : 0));
    const sample = shuffle(eligible);
    if (state.level !== 'hard') sample.sort((a,b) => Number(a.length === 6) - Number(b.length === 6));
    lists[seat - 1] = sample.slice(0,count);
    ready[seat - 1] = true;
  }
  return ask({ ...state, rack, gold, phase:'find', ready, lists,
    gains:Array(state.count).fill(0), history:[...state.history,index] }, pending(ready), now);
}

const pending = ready => ready.map(done => done ? true : null);

/** @param {Settings} settings @param {number} now @returns {SprintPosition} */
export function createSprint(settings, now) {
  return deal({ ...startSocial('sprint', settings), game:'sprint' }, now);
}

function finish(state, ready, now) {
  if (ready.includes(false)) return advanceAnswers({...state,ready},pending(ready),now);
  const owners = new Map();
  for (const word of state.lists.flat()) owners.set(word,(owners.get(word) || 0) + 1);
  const gains = state.lists.map(list => list.reduce((score,word) =>
    score + sprintPoints(word) + Number(state.count > 1 && owners.get(word) === 1), 0));
  return reveal({...state,ready},gains);
}

/** @param {SprintPosition} state @param {number} now @returns {SprintPosition|null} */
export function tickSprint(state, now) {
  if (state.phase !== 'find' || !expired(state,now)) return null;
  return finish(state,state.ready.map((done,i) =>
    done || state.mode !== 'local' || state.turn === i + 1),now);
}

/** @param {SprintPosition} state @param {number} seat @param {unknown} move @param {number} now @returns {SprintPosition|null} */
export function stepSprint(state, seat, move, now) {
  if (!authorized(state,seat,move,now)) return null;
  const {kind,word} = /** @type {{kind:string, word:string}} */(move);
  if (state.phase === 'reveal') return kind === 'next' ? deal({...state,stage:state.stage+1},now) : null;
  if (state.ready[seat-1]) return null;
  if (state.covered) return kind === 'open' ? uncover(state,now) : null;
  if (kind === 'finish') return finish(state,state.ready.map((done,i)=>done || seat === i+1),now);
  if (kind !== 'word' || sprintError(state,word,state.lists[seat-1])) return null;
  const lists = state.lists.slice();
  lists[seat-1] = [...lists[seat-1],word];
  return {...state,lists};
}

/** @param {SprintPosition} state @param {number} seat @returns {SprintView} */
export function sprintView(state, seat) {
  const {phase,rack,covered,gold,lists,ready,history,stage,turn,until,count} = state;
  const show = phase === 'reveal';
  const seed = Array.isArray(history) && sprintRacks[history.at(-1)];
  // A stale or corrupt local save should start a fresh match, never an
  // unwinnable wheel, an invalid private turn or a missing reveal.
  if (!seed || history.length !== stage || stage > state.rounds || new Set(history).size !== stage ||
      typeof rack !== 'string' || rack.length !== 6 || new Set(rack).size !== 6 ||
      [...rack].some(c=>!seed.includes(c)) || (state.level === 'hard'
        ? typeof gold !== 'string' || gold.length !== 1 || !rack.includes(gold) : gold !== '') ||
      !['find','reveal'].includes(phase) || !Number.isFinite(until) || until < 0 ||
      !Array.isArray(ready) || ready.length !== count || ready.some(v=>typeof v !== 'boolean') ||
      (show ? turn !== 0 || !ready.every(Boolean) : ready[turn-1] !== false) ||
      !Array.isArray(lists) || lists.length !== count ||
      lists.some(row => !Array.isArray(row) || new Set(row).size !== row.length ||
        row.some(word=>sprintError(state,word)))) {
    throw new Error('Invalid Word Sprint save');
  }
  const examples = [];
  if (show) {
    const found = new Set(lists.flat());
    examples.push(seed,...familiar(seed,state.level)
      .filter(w=>w!==seed && !found.has(w) && (!gold || w.includes(gold)))
      .sort((a,b)=>b.length-a.length).slice(0,3));
  }
  return { ...socialView(state), rack:covered ? '' : rack, gold:covered ? '' : gold,
    ready:[...ready], examples,
    counts:lists.map(row=>state.mode==='local' && !show ? 0 : row.length),
    lists:lists.map((row,i)=>show || (!covered && i+1===seat && !state.botSeats.includes(seat) &&
      (state.mode!=='local'||state.turn===seat))
      ? [...row] : []) };
}
