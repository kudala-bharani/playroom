// One transport for real-time drawing, simultaneous answers and private turns.
// No deck, seed, secret or unrevealed answer may cross the player-view boundary.
import { createSketch, stepSketch, tickSketch, sketchView } from './sketch.js';
import { createTrivia, stepTrivia, tickTrivia, triviaView } from './trivia.js';
import { createSignal, stepSignal, tickSignal, signalView } from './signal.js';
import { createSync, stepSync, tickSync, syncView } from './sync.js';
import { validParty } from './gameOptions.js';

import { createCurling, stepCurling, tickCurling, curlingView } from './curling.js';
import { createBank, stepBank, tickBank, bankView } from './bank.js';
import { createConquest, stepConquest, tickConquest, conquestView } from './conquest.js';
import { createAuction, stepAuction, tickAuction, auctionView } from './auction.js';
import { createSprint, stepSprint, tickSprint, sprintView } from './sprint.js';
import { createEcho, stepEcho, tickEcho, echoView } from './echo.js';

const engines = {
  curling: { create:createCurling, step:stepCurling, tick:tickCurling, view:curlingView },
  bank: { create:createBank, step:stepBank, tick:tickBank, view:bankView },
  conquest: { create:createConquest, step:stepConquest, tick:tickConquest, view:conquestView },
  auction: { create:createAuction, step:stepAuction, tick:tickAuction, view:auctionView },
  sprint: { create:createSprint, step:stepSprint, tick:tickSprint, view:sprintView },
  echo: { create:createEcho, step:stepEcho, tick:tickEcho, view:echoView },
  sketch: { create:createSketch, step:stepSketch, tick:tickSketch, view:sketchView },
  trivia: { create:createTrivia, step:stepTrivia, tick:tickTrivia, view:triviaView },
  signal: { create:createSignal, step:stepSignal, tick:tickSignal, view:signalView },
  sync: { create:createSync, step:stepSync, tick:tickSync, view:syncView },
};

/** @param {import('./partyTypes').PartyId} game @param {import('./partyTypes').PartySettings} settings @param {number} now */
export function createParty(game, settings, now) {
  if (!validParty(game, settings)) throw new Error('Invalid party settings');
  return engines[game].create(settings, now);
}

// A party turn may be simultaneous. Each game validates its own prompt or
// drawing revision so a delayed answer cannot apply to the following prompt.
export function stepParty(state, seat, move, now) {
  if (state.winner || state.draw || state.botSeats.includes(seat)) return null;
  return engines[state.game].step(state, seat, move, now);
}
export function tickParty(state, now) {
  if (state.winner || state.draw) return null;
  return engines[state.game].tick(state, now);
}
export function partyView(state, seat, now = Date.now()) {
  return engines[state.game].view(state, seat, now);
}
