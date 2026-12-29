import { validParty } from './gameOptions.js';
import { RINK, aimAt, endPoints, inPlay, simulate } from './curlingPhysics.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {import('./curlingPhysics.js').Aim} Aim
 * @typedef {import('./curlingPhysics.js').Stone} Stone
 * @typedef {Settings & {
 *   game:'curling', end:number, index:number, turn:number, stage:number, until:number,
 *   phase:'aim'|'slide'|'reveal', stones:Stone[], shot:Aim|null, spent:boolean,
 *   points:number[], gains:number[], closest:number, winner:number, draw:boolean
 * }} CurlingView
 */
export const FLIGHT_MS=1450;
const THINK_MS=760;
const MISSED_MS=900;

function shotClock(state,now) {
  if (state.botSeats.includes(state.turn)) return now+THINK_MS;
  return state.seconds ? now+state.seconds*1000 : 0;
}

function prepare(state,index,now) {
  const turn=(state.starter+state.end-2+index)%state.count+1;
  const next={...state,index,turn,phase:'aim',shot:null,spent:false,stage:state.stage+1};
  next.until=shotClock(next,now);
  return next;
}

/** @param {Settings} settings @param {number} now @returns {CurlingView} */
export function createCurling(settings,now) {
  if (settings.count<2 || !validParty('curling',settings)) throw new RangeError('Invalid curling settings');
  const {mode,count,starter,rounds,seconds,level,botSeats}=settings;
  return prepare({
    game:'curling',mode,count,starter,rounds,seconds,level,botSeats:botSeats.slice(),
    stage:0,end:1,stones:[],points:Array(count).fill(0),gains:Array(count).fill(0),closest:0,
    winner:0,draw:false,
  },0,now);
}

function launch(state,aim,now) {
  return { ...state, phase:'slide', shot:aim, spent:!aim, until:now+(aim?FLIGHT_MS:MISSED_MS) };
}

function validAim(aim) {
  return aim && Number.isInteger(aim.x) && Number.isInteger(aim.y) && inPlay(aim) &&
    [-1,0,1].includes(aim.bend);
}

function settled(state,now) {
  const stones=state.shot ? simulate(state.stones,state.turn,state.index+1,state.shot).stones : state.stones;
  if (state.index+1<state.count*2) return prepare({...state,stones},state.index+1,now);

  const {gains,closest}=endPoints(state.count,stones);
  const points=state.points.map((score,i)=>score+gains[i]);
  const best=Math.max(...points);
  const first=points.indexOf(best);
  const done=state.end===state.rounds;
  const draw=done && points.lastIndexOf(best)!==first;
  // A human can advance to the next end even if a bot threw the last stone.
  const turn=Array.from({length:state.count},(_,i)=>i+1).find(s=>!state.botSeats.includes(s));
  return {...state,stones,gains,closest,points,turn,phase:'reveal',shot:null,until:0,
    winner:done && !draw ? first+1 : 0,draw};
}

function randomOffset(range) {
  return (Math.random()+Math.random()-1)*range;
}

function plan(state) {
  // Search only public information. Aiming around a guard or dislodging an
  // opponent's high-value stone can beat the obvious shot down the middle.
  const {house,middle}=RINK;
  const {stones,turn,level,count,index}=state;
  const choices=[aimAt(house,middle,0),aimAt(house,middle,1),aimAt(house,middle,-1)];
  for (const stone of stones) {
    if (stone.seat!==turn && stone.x>house-150 && stone.x<house+115) {
      choices.push(aimAt(stone.x+146,stone.y+(stone.y-middle)*.24,0));
    }
  }
  for (let i=0;i<10;i++) {
    const angle=i*Math.PI/5;
    choices.push(aimAt(house+52*Math.cos(angle),middle+52*Math.sin(angle),i%3-1));
  }
  let best=-Infinity;
  let pick=choices[0];
  const attempts=level==='easy'?1:level==='medium'?5:choices.length;
  for (const aim of choices.slice(0,attempts)) {
    const result=simulate(stones,turn,index+1,aim);
    const {gains}=endPoints(count,result.stones);
    const rivals=gains.filter((_,i)=>i!==turn-1);
    const value=gains[turn-1]-.5*Math.max(...rivals)-.12*rivals.reduce((a,b)=>a+b,0);
    if (value>best) {
      pick=aim;
      best=value;
    }
  }
  const error={easy:164,medium:75,hard:28}[level];
  return aimAt(pick.x+randomOffset(error),pick.y+randomOffset(error),pick.bend);
}

/** @param {CurlingView} state @param {number} now @returns {CurlingView|null} */
export function tickCurling(state,now) {
  if (!state.until || now<state.until || state.winner || state.draw) return null;
  if (state.phase==='slide') return settled(state,now);
  if (state.phase!=='aim') return null;
  return launch(state,state.botSeats.includes(state.turn)?plan(state):null,now);
}

/**
 * @param {CurlingView} state @param {number} seat @param {unknown} input
 * @param {number} now @returns {CurlingView|null}
 */
export function stepCurling(state,seat,input,now) {
  if (!Number.isInteger(seat) || seat<1 || seat>state.count || state.botSeats.includes(seat) ||
      state.winner || state.draw || !input || typeof input!=='object' ||
      state.until && now>=state.until) return null;
  const move=/** @type {Aim & {stage:number,phase:string,kind:string}} */ (input);
  if (move.stage!==state.stage || move.phase!==state.phase) return null;
  if (state.phase==='reveal') {
    if (move.kind!=='next' || state.end>=state.rounds) return null;
    return prepare({...state,end:state.end+1,stones:[],gains:Array(state.count).fill(0),closest:0},0,now);
  }
  if (state.phase!=='aim' || state.turn!==seat || move.kind!=='slide') return null;
  if (!validAim(move)) return null;
  return launch(state,{x:move.x,y:move.y,bend:move.bend},now);
}

/** @param {CurlingView} state @param {number} _seat @returns {CurlingView} */
export function curlingView(state,_seat) {
  // No secret hands in this game. Validate bounded data before reconstructing
  // a replay from session storage, including incomplete older saves.
  const {mode,count,level,seconds,rounds,starter,botSeats,stage,phase,until,end,index,
    turn,shot,spent,stones,points,gains,closest,winner,draw}=state;
  if (!Number.isInteger(end) || end<1 || end>rounds || !Number.isInteger(index) || index<0 || index>=2*count ||
      stage!==(end-1)*2*count+index+1 || !Number.isSafeInteger(until) ||
      !['aim','slide','reveal'].includes(phase) || (phase==='slide' && !until) ||
      (phase==='slide' && !spent ? !validAim(shot) : shot!==null) ||
      !Array.isArray(stones) || stones.length>2*count ||
      stones.some(s=>!s || !Number.isInteger(s.seat) || s.seat<1 || s.seat>count ||
        !Number.isInteger(s.id) || s.id<1 || s.id>index+1 || !inPlay(s)) ||
      [points,gains].some(scores=>!Array.isArray(scores) || scores.length!==count ||
        scores.some(n=>!Number.isInteger(n) || n<0 || n>7*rounds))) throw new RangeError('Invalid curling save');
  return {game:'curling',mode,count,level,seconds,rounds,starter,botSeats,stage,phase,until,end,index,
    turn,shot,spent,stones,points,gains,closest,winner,draw};
}
