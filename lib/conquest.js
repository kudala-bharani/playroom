import { validParty } from "./gameOptions.js";
import { conquestChoices, conquestMap, dealConquest, gemCount, mapRadius, nextFrontier } from "./conquestBoard.js";

/**
 * @typedef {import("./partyTypes").PartySettings} Settings
 * @typedef {{seat:number, color:number, gain:number, claimed:number[], timedOut:boolean}} Capture
 * @typedef {Settings & {
 *   game:"conquest", board:number, stage:number, phase:"play"|"reveal", turn:number, direction:number,
 *   until:number, radius:number, homes:number[], owners:number[], gems:number[],
 *   points:number[], winner:number, draw:boolean, last:Capture|null
 * }} ConquestView
 */
const BOT_DELAY = 780;

function startTurn(state, turn, now) {
  const duration = state.botSeats.includes(turn) ? BOT_DELAY : state.seconds*1000;
  return { ...state, turn, phase:"play", until:duration ? now+duration : 0 };
}

function startBoard(state, board, now) {
  const first = (state.starter+board-2)%state.count+1;
  return startTurn({ ...state, ...dealConquest(state), board, direction:1, stage:state.stage+1,
    last:null, points:state.points.map(n=>n+1) }, first, now);
}

/** @param {Settings} settings @param {number} now @returns {ConquestView} */
export function createConquest(settings, now) {
  if (!validParty("conquest",settings) || settings.count<2) throw new RangeError("Invalid conquest settings");
  return startBoard({ ...settings, game:"conquest", stage:0, points:Array(settings.count).fill(0),
    winner:0, draw:false }, 1, now);
}

function capture(state, choice, now, timedOut=false) {
  const { turn:seat, board, rounds }=state;
  const { color, gain, claimed, gains, after:owners }=choice;
  const points=state.points.map((n,i)=>n+gains[i]);
  const next={ ...state, owners, points, stage:state.stage+1, last:{seat,color,gain,claimed,timedOut} };
  const order=nextFrontier(state,owners);
  if (order) return startTurn({...next, direction:order.direction},order.turn,now);
  const top=Math.max(...points);
  const tie=points.indexOf(top)!==points.lastIndexOf(top);
  // On a public board any person may continue. Keep the shared-device
  // input seat human even when a bot claimed the final hex.
  const host=points.findIndex((_,i)=>!state.botSeats.includes(i+1))+1;
  return { ...next, phase:"reveal", turn:host, until:0, draw:board===rounds && tie,
    winner:board===rounds && !tie ? points.indexOf(top)+1 : 0 };
}

function botChoice(state, choices) {
  if (state.level==="easy") return choices[Math.floor(Math.random()*choices.length)];
  if (state.level==="medium") return choices.reduce((best,c)=>c.gain>best.gain ? c : best);
  // Hard plays for position. Consider pockets given to opponents, the
  // largest reply and what can still be reached after that reply.
  const {turn}=state;
  const value = choice => {
    const others = Math.max(...choice.gains.filter((_,i)=>i+1!==turn));
    const next = nextFrontier(state,choice.after)?.turn;
    let score = choice.gain-others;
    if (!next) return score;
    const replies=conquestChoices({...state,owners:choice.after},next).filter(Boolean);
    if (next===turn) return score+Math.max(...replies.map(c=>c.gain));
    return score+Math.min(...replies.map(reply=>{
      const mine=conquestChoices({...state,owners:reply.after},turn).filter(Boolean);
      return reply.gains[turn-1]-.82*reply.gain + .6*Math.max(0,...mine.map(c=>c.gain)) + .12*mine.length;
    }));
  };
  return choices.map(choice=>({choice, value:value(choice)})).sort((a,b)=>b.value-a.value)[0].choice;
}

/** @param {ConquestView} state @param {number} now @returns {ConquestView|null} */
export function tickConquest(state, now) {
  if (state.phase!=="play" || !state.until || now<state.until) return null;
  const choices=conquestChoices(state).filter(Boolean);
  if (!choices.length) return null;
  const bot=state.botSeats.includes(state.turn);
  const choice=bot ? botChoice(state,choices) : choices.reduce((best,c)=>c.gain<best.gain ? c : best);
  return capture(state,choice,now,!bot);
}

/** @param {ConquestView} state @param {number} seat @param {unknown} input @param {number} now
 * @returns {ConquestView|null} */
export function stepConquest(state, seat, input, now) {
  const move=/** @type {{kind:string,phase:string,stage:number,color:number}} */ (input);
  if (!Number.isInteger(seat) || seat<1 || seat>state.count || state.botSeats.includes(seat) ||
      state.winner || state.draw || !move || move.stage!==state.stage || move.phase!==state.phase ||
      state.until && now>=state.until) return null;
  if (state.phase==="reveal") {
    return move.kind==="next" && state.board<state.rounds ? startBoard(state,state.board+1,now) : null;
  }
  if (move.kind!=="pick" || state.turn!==seat || !Number.isInteger(move.color)) return null;
  const choice=conquestChoices(state)[move.color];
  return choice ? capture(state,choice,now) : null;
}

/** All map details are public, including for spectators.
 * @param {ConquestView} state @param {number} seat @returns {ConquestView}
 */
export function conquestView(state,seat) {
  const { count, botSeats, mode, seconds, rounds, level, starter, game, board, stage, phase, turn, direction, until,
    radius, homes, owners, gems, points, winner, draw, last }=state;
  // A restored tab must be playable, including the most recent capture
  // and any bot deadline. The local wrapper replaces unreadable saves.
  const validGem = n => Number.isInteger(n) && n>=0 && n<gemCount[level];
  const validSeat = n => Number.isInteger(n) && n>=1 && n<=count;
  if (!validParty("conquest",state) || radius!==mapRadius(count) || homes.length!==count ||
      owners.length!==conquestMap(radius).length || gems.length!==owners.length || points.length!==count ||
      homes.some((cell,i)=>!Number.isInteger(cell) || owners[cell]!==i+1) ||
      owners.some((owner,i)=>owner===0 ? !validGem(gems[i]) : !validSeat(owner)) ||
      points.some(n=>!Number.isInteger(n) || n<board) ||
      points.reduce((a,b)=>a+b,0)!==(board-1)*owners.length+owners.filter(Boolean).length ||
      !Number.isInteger(board) || board<1 || board>rounds || !Number.isSafeInteger(stage) || stage<board ||
      ![1,-1].includes(direction) || !validSeat(turn) || !["play","reveal"].includes(phase) ||
      !Number.isFinite(until) || until<0 || !!until!==(phase==="play" && (!!seconds || botSeats.includes(turn))) ||
      (phase==="reveal" ? owners.includes(0) :
        !conquestMap(radius).some(c=>!owners[c.index] && c.neighbors.some(i=>owners[i]===turn))) ||
      last && (!validSeat(last.seat) || !validGem(last.color) || !Array.isArray(last.claimed) ||
        last.gain!==last.claimed.length || last.claimed.some(i=>owners[i]!==last.seat))) {
    throw new RangeError("Invalid conquest board");
  }
  return { count, botSeats:[...botSeats], mode, seconds, rounds, level, starter, game, board, stage, phase, turn, direction, until,
    radius, homes:[...homes], owners:[...owners], gems:[...gems], points:[...points], winner, draw,
    last:last && {seat:last.seat,color:last.color,gain:last.gain,claimed:[...last.claimed],timedOut:last.timedOut} };
}
