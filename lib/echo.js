import { authorized, expired, reveal, socialView, startSocial } from './syncTurns.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {import('./syncTurns.js').SecretRound & {
 *   game:'echo', phase:'memory'|'reveal', length:number, interval:number
 * }} Board
 * @typedef {Board & {
 *   pattern:number[], guesses:(number[]|null)[], starts:number[], deadlines:number[]
 * }} EchoPosition
 * @typedef {Board & {
 *   ready:boolean[], watchAt:number, pattern:number[], guesses:(number[]|null)[]
 * }} EchoView
 */

export const leadIn = 900;
export const readyTime = 20000;
const sum = (numbers) => numbers.reduce((a,b)=>a+b,0);
const firstDue = deadlines => deadlines.filter(n=>n>0).sort((a,b)=>a-b)[0] ?? 0;

function turnFor(state) {
  const {stage,starter,count,guesses,mode,deadlines}=state;
  const first = (stage+starter-2)%count;
  let i=first;
  while (guesses[i]!==null) {
    i=(i+1)%count;
    if (i===first) throw new Error('No player to take a turn');
  }
  return {...state,turn:i+1,covered:mode==='local',until:firstDue(deadlines)};
}

function deal(state, now) {
  const {stage,level,count,botSeats,seconds,mode}=state;
  const length={easy:3,medium:4,hard:5}[level]+Math.min(3,Math.floor(stage/2));
  const interval={easy:900,medium:710,hard:530}[level];
  const pattern=[];
  for (let i=0;i<length;i++) {
    // Adjacent flashes are always different, including on reduced motion.
    const previous=pattern.at(-1);
    const pick=1+Math.floor(Math.random()*(i?8:9));
    pattern.push(pick>=previous ? pick+1 : pick);
  }
  const guesses=Array(count).fill(null);
  for (const seat of botSeats) {
    const accuracy={easy:.62,medium:.78,hard:.9}[level] - .02*(length-3);
    guesses[seat-1]=pattern.map(tile=>{
      if (Math.random()<accuracy) return tile;
      const other=1+Math.floor(Math.random()*8);
      return other>=tile ? other+1 : other;
    });
  }
  // Each player starts their own playback. In timed online rooms, a player
  // who never starts cannot hold the rest of the table up indefinitely.
  const deadlines=guesses.map(g=>g===null && mode==='online' && seconds ? now+readyTime : 0);
  return turnFor({...state,game:'echo',phase:'memory',pattern,length,interval,guesses,
    starts:Array(count).fill(0),deadlines,gains:Array(count).fill(0)});
}

/** @param {Settings} settings @param {number} now @returns {EchoPosition} */
export function createEcho(settings,now) {
  return deal(startSocial('echo',settings),now);
}

function record(state, guesses) {
  const deadlines=state.deadlines.map((n,i)=>guesses[i]===null ? n : 0);
  const next={...state,guesses,deadlines};
  if (guesses.includes(null)) return turnFor(next);
  const gains=guesses.map(list=>{
    const n=sum(list.map((tile,i)=>Number(tile===state.pattern[i])));
    return n+(n===state.length?2:0);
  });
  return reveal(next,gains);
}

/** @param {EchoPosition} state @param {number} now @returns {EchoPosition|null} */
export function tickEcho(state, now) {
  if (!expired(state,now) || state.phase!=='memory') return null;
  const guesses=state.guesses.map((g,i)=>g===null && state.deadlines[i] && now>=state.deadlines[i] ? [] : g);
  return record(state,guesses);
}

/** @param {EchoPosition} state @param {number} seat @param {any} move @param {number} now @returns {EchoPosition|null} */
export function stepEcho(state,seat,move,now) {
  if (!authorized(state,seat,move,now)) return null;
  if (state.phase==='reveal') return move.kind==='next' ? deal({...state,stage:state.stage+1},now) : null;
  const index=seat-1;
  if (state.guesses[index]!==null) return null;
  const watchAt=state.starts[index];
  if (state.covered && watchAt) return move.kind==='open' ? {...state,covered:false} : null;
  if (!watchAt) {
    if (move.kind!=='open') return null;
    const starts=[...state.starts], deadlines=[...state.deadlines];
    starts[index]=now+leadIn;
    deadlines[index]=state.seconds ? starts[index]+state.length*state.interval+state.seconds*1000 : 0;
    return {...state,covered:false,starts,deadlines,until:firstDue(deadlines)};
  }
  if (move.kind!=='guess' || now<watchAt+state.length*state.interval || !Array.isArray(move.tiles) ||
      move.tiles.length!==state.length ||
      Array.from(move.tiles).some(tile=>!Number.isInteger(tile) || tile<1 || tile>9)) return null;
  const guesses=[...state.guesses];
  guesses[index]=[...move.tiles];
  return record(state,guesses);
}

/** @param {EchoPosition} state @param {number} seat @param {number} [now] @returns {EchoView} */
export function echoView(state,seat,now=Date.now()) {
  const {count,phase,pattern,starts,length,interval,guesses,deadlines}=state;
  const numbers=list=>Array.isArray(list) && list.length===count && list.every(v=>Number.isFinite(v) && v>=0);
  const tiles=list=>Array.isArray(list) && list.length===length &&
    list.every(tile=>Number.isInteger(tile) && tile>=1 && tile<=9);
  if (!numbers(starts) || !numbers(deadlines) || !Array.isArray(guesses) ||
      guesses.length!==count || guesses.some(g=>g!==null && !(Array.isArray(g) && !g.length) && !tiles(g)) ||
      !['memory','reveal'].includes(phase) || ![530,710,900].includes(interval) ||
      !Number.isInteger(length) || length<3 || length>8 || !tiles(pattern)) throw new Error('Invalid memory round');
  const show = phase==='reveal';
  const mine = seat>0 && seat<=count && !state.botSeats.includes(seat) &&
    (state.mode==='online' || seat===state.turn) && guesses[seat-1]===null;
  const watchAt=mine ? starts[seat-1] : 0;
  const playing=watchAt>0 && now<watchAt+length*interval && !state.covered;
  return {...socialView(state),game:'echo',phase,length,interval,watchAt,
    until:mine ? deadlines[seat-1] : 0,ready:guesses.map(g=>g!==null),
    pattern:show || playing ? [...pattern] : [],guesses:show ? guesses.map(g=>g && [...g]) : []};
}
