// The client picker and the server share the choices; the server still validates
// every value before it constructs a board.
export const newGames = ['curling', 'bank', 'conquest', 'auction', 'sprint', 'echo'];
export const partyGames = ['sketch', 'trivia', 'signal', 'sync', ...newGames];
export const minimumSeats = game => game === 'signal' ? 3 : ['sketch','trivia','sprint'].includes(game) ? 1 : 2;
export const roomLimit = 8;
export const maxPartyBots = 3;
export const partyRounds = {
  sketch:[1,2,3], trivia:[5,10,15], signal:[1,3,5], sync:[1,3,5],
  curling:[1,3,5], bank:[3,5,8], conquest:[1,3,5], auction:[5,8,12], sprint:[1,3,5], echo:[3,5,7],
};
export const canTimeTurn = (game) => ['tic','four','chess','checkers','reversi','mancala','lines'].includes(game);
export const canSeatFour = (game) => ['ludo','boxes','memory','ladders','hangman',...partyGames].includes(game);
export const seatLimit = game => partyGames.includes(game) ? roomLimit : canSeatFour(game) ? 4 : 2;
export const canAddBots = (game) => canSeatFour(game) && game !== 'sketch' && game !== 'hangman';
export const levels = ['easy','medium','hard'];

/** @param {string} game */
export function partyTimes(game) {
  return game === 'sketch' || game === 'sprint' ? [0,30,60,90] : [0,15,30,60];
}

/** @param {import('./partyTypes').PartyId} game */
export function defaultParty(game) {
  return {
    seconds: game === 'sketch' || game === 'sprint' ? 60 : game === 'trivia' ? 30 : 0,
    rounds: { sketch:1, trivia:5, signal:3, sync:3, curling:1, bank:5, conquest:1, auction:8, sprint:1, echo:5 }[game],
    level: /** @type {const} */ ('medium'),
  };
}

/** @param {import('./partyTypes').PartyId} game @param {import('./partyTypes').PartySettings} settings */
export function validParty(game, settings) {
  const {count, mode, botSeats, level, rounds, seconds, starter} = settings;
  if (!partyGames.includes(game) || !levels.includes(level) ||
      !partyRounds[game].includes(rounds) || !partyTimes(game).includes(seconds) ||
      !['local','solo','online'].includes(mode) || !Number.isInteger(count) || count < 1 || count > (mode === 'online' ? roomLimit : 4) ||
      !Number.isInteger(starter) || starter < 1 || starter > count || !Array.isArray(botSeats) || botSeats.length > maxPartyBots ||
      botSeats.some(s => !Number.isInteger(s) || s < 1 || s > count) ||
      botSeats.length !== new Set(botSeats).size) return false;
  if (game === 'sketch' && botSeats.length || count < minimumSeats(game)) return false;
  const people = count - botSeats.length;
  return mode === 'solo' ? people === 1 : people >= 2;
}
