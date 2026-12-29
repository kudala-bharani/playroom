/** @param {'solo' | 'local'} mode @param {number} count @param {number} bots */
export function validSeats(mode, count, bots) {
  if (!Number.isInteger(count) || count < 2 || count > 4 || !Number.isInteger(bots)) return false;
  return mode === "solo" ? bots === count - 1 : mode === "local" && bots >= 0 && bots <= count - 2;
}

/** @param {number} count @param {number} bots */
export function botPositions(count, bots) {
  return Array.from({ length: bots }, (_, index) => count - bots + index + 1);
}

/** @param {number} seat @param {number} you @param {number[]} botSeats */
export function seatName(seat, you, botSeats) {
  if (seat === you) return "You";
  const bot = botSeats.indexOf(seat);
  return bot >= 0 ? "Bot " + (bot + 1) : "Player " + seat;
}
