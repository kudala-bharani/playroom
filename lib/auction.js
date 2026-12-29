import {
  advanceAnswers, ask, authorized, expired, reveal, socialView, startSocial, timeouts, uncover,
} from './syncTurns.js';

/**
 * @typedef {import('./partyTypes').PartySettings} Settings
 * @typedef {import('./syncTurns.js').SecretRound & {
 *   game:'auction', phase:'bid'|'reveal', wallets:number[], collections:number[][],
 *   item:number, nextItem:number, buyer:number
 * }} Board
 * @typedef {Board & {sequence:number[], bids:(number|null)[]}} AuctionPosition
 * @typedef {Board & {ready:boolean[], mine:number|null, bids:(number|null)[]}} AuctionView
 */

export const jewels = [
  {name:'Sunstone',value:3}, {name:'Emerald',value:5},
  {name:'Sapphire',value:7}, {name:'Ruby',value:9},
];
export const bidLimit = {easy:4,medium:6,hard:8};
const wallet = 12;

function catalogue(length) {
  // Each group of four contains all four gems. Never repeat at the join.
  const gems=[];
  for (let round=0;round<length;round++) {
    const used=gems.slice(4*Math.floor(round/4));
    const pool=jewels.flatMap((_,id)=>used.includes(id) || gems.at(-1)===id ? [] : [id]);
    gems.push(pool[Math.floor(Math.random()*pool.length)]);
  }
  return gems;
}

// Bots decide from their own coins, collection, the visible lots and level.
// There are no human bids yet when this runs.
function offer(board, i) {
  const {item, nextItem, wallets, collections, level, rounds, stage} = board;
  const coins = wallets[i];
  const max = Math.min(coins,bidLimit[level]);
  if (!max) return 0;
  const value = jewels[item].value + (collections[i][item] ? 2 : 0);
  const left = rounds-stage;
  const target = value / 9 * max;
  if (level==='easy') return Math.floor(Math.random()*(max+1));
  if (left && coins < 3 && value <= 5) return 0;
  const save = left && coins < 6 && jewels[nextItem]?.value > value;
  if (save && Math.random()<.72) return 0;
  if (!left) return Math.max(1,max-Math.floor(Math.random()*Math.min(board.count,3)));
  if (level==='hard' && board.count>2 && Math.random()<.26) {
    // Sometimes undercut a crowded lot. Equal bids will cancel each other.
    return 1+Math.floor(Math.random()*Math.max(1,Math.floor(max/2)));
  }
  const reserve=level==='hard' && left>1 ? Math.min(coins-1,Math.min(left,4)) : 0;
  const aim=Math.round(target + Math.random()*3 - 1.5);
  return Math.max(0, Math.min(aim,max,coins-reserve));
}

function deal(state,now) {
  const item=state.sequence[state.stage-1];
  const nextItem=state.sequence[state.stage] ?? -1;
  const setup={...state,game:'auction',item,nextItem,buyer:0,phase:'bid',gains:Array(state.count).fill(0)};
  const bids=state.wallets.map((_,i)=>state.botSeats.includes(i+1) ? offer(setup,i) : null);
  return ask({...setup,bids},bids,now);
}

/** @param {Settings} settings @param {number} now @returns {AuctionPosition} */
export function createAuction(settings,now) {
  return deal({
    ...startSocial('auction',settings), wallets:Array(settings.count).fill(wallet),
    collections:Array.from({length:settings.count},()=>Array(jewels.length).fill(0)),
    sequence:catalogue(settings.rounds),
  }, now);
}

function settle(state,bids,now) {
  if (bids.includes(null)) return advanceAnswers({...state,bids},bids,now);
  const best = Math.max(0,...bids.filter(n=>n>0 && bids.indexOf(n)===bids.lastIndexOf(n)));
  const buyer = best ? bids.indexOf(best)+1 : 0;
  const wallets=state.wallets.map((coins,i)=>coins + (!bids[i] ? 2 : buyer===i+1 ? -best : 0));
  const collections=state.collections.map(bag=>bag.slice());
  const gains=Array(state.count).fill(0);
  if (buyer) {
    const owned=collections[buyer-1][state.item]++;
    gains[buyer-1]=jewels[state.item].value+(owned ? 2 : 0);
  }
  return reveal({...state,buyer,bids,wallets,collections},gains);
}

/** @param {AuctionPosition} state @param {number} now @returns {AuctionPosition|null} */
export function tickAuction(state,now) {
  if (!expired(state,now) || state.phase!=='bid') return null;
  return settle(state,timeouts(state,state.bids,0),now);
}

/** @param {AuctionPosition} state @param {number} seat @param {any} move @param {number} now @returns {AuctionPosition|null} */
export function stepAuction(state,seat,move,now) {
  if (!authorized(state,seat,move,now)) return null;
  if (state.phase==='reveal') return move.kind==='next' ? deal({...state,stage:state.stage+1},now) : null;
  if (state.covered) return move.kind==='open' ? uncover(state,now) : null;
  const {amount}=move;
  if (move.kind!=='bid' || state.bids[seat-1]!==null || !Number.isInteger(amount) ||
      amount<0 || amount>Math.min(bidLimit[state.level],state.wallets[seat-1])) return null;
  const bids=[...state.bids];
  bids[seat-1]=amount;
  return settle(state,bids,now);
}

/** @param {AuctionPosition} state @param {number} seat @returns {AuctionView} */
export function auctionView(state,seat) {
  const {phase, wallets, collections, bids, item, nextItem, buyer}=state;
  const {sequence,stage,count,level,rounds}=state;
  const coins = n=>Number.isSafeInteger(n) && n>=0;
  if (!Array.isArray(wallets) || wallets.length!==count || !wallets.every(coins) ||
      !Array.isArray(collections) || collections.length!==count ||
      collections.some(bag=>!Array.isArray(bag) || bag.length!==jewels.length || !bag.every(coins)) ||
      !Array.isArray(bids) || bids.length!==count || bids.some(n=>n!==null && (!coins(n) || n>bidLimit[level])) ||
      !['bid','reveal'].includes(phase) || !Array.isArray(sequence) || sequence.length!==rounds ||
      sequence.some(i=>!Number.isInteger(i) || !jewels[i]) || !jewels[item] ||
      sequence[stage-1]!==item || (sequence[stage] ?? -1)!==nextItem) throw new Error('Invalid auction');
  return {...socialView(state),game:'auction',phase,wallets:[...wallets],collections:collections.map(bag=>[...bag]),
    item,nextItem,buyer,ready:bids.map(b=>b!==null),
    mine:!state.covered && seat>0 && !state.botSeats.includes(seat) && (state.mode==='online' || state.turn===seat) ? bids[seat-1] : null,
    bids:phase==='reveal' ? [...bids] : []};
}
