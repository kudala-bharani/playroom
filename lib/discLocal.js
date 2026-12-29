import { createCheckers, stepCheckers } from "./checkers.js";
import { createReversi, stepReversi } from "./reversi.js";

/**
 * @typedef {import('./checkers.js').CheckersPosition | import('./reversi.js').ReversiPosition} DiscPosition
 * @typedef {DiscPosition['game']} Game
 */

/** @param {DiscPosition} position @param {unknown} move */
export function advanceDisc(position, move) {
  return position.game === "checkers" ? stepCheckers(position, move) : stepReversi(position, move);
}

/** @param {Game} game @param {1 | 2} starter @returns {DiscPosition} */
export function startDisc(game, starter) {
  return game === "checkers" ? createCheckers(starter) : createReversi(starter);
}

/** @param {Game} game @param {unknown} raw @returns {DiscPosition | null} */
export function restoreDisc(game, raw) {
  if (!raw || typeof raw !== "object") return null;
  const saved = /** @type {DiscPosition} */ (raw);
  if (saved.game !== game || (saved.starter !== 1 && saved.starter !== 2) ||
      !Array.isArray(saved.moves) || saved.moves.length > (game === "reversi" ? 60 : 16384)) return null;
  let position = startDisc(game, saved.starter);
  for (const move of saved.moves) {
    const next = advanceDisc(position, move);
    if (!next) return null;
    position = next;
  }
  // Rebuild the legal board from its transcript. Never trust a stored
  // capture continuation, pass, piece count or game-over flag.
  for (const [key,value] of Object.entries(position)) {
    if (JSON.stringify(value) !== JSON.stringify(Reflect.get(raw, key))) return null;
  }
  return position;
}

// A jump chain is one turn. Two placements separated by a pass in Reversi
// are distinct turns. In solo mode also undo all intervening bot moves.
/** @param {DiscPosition} position @param {boolean} solo @returns {DiscPosition | null} */
export function previousDiscTurn(position, solo) {
  if (!position.moves.length || position.winner || position.draw) return null;
  let cursor = startDisc(position.game, position.starter);
  let previous = null;
  for (const move of position.moves) {
    if ((!solo || cursor.turn === 1) && (cursor.game !== "checkers" || cursor.chain === -1)) previous = cursor;
    const next = advanceDisc(cursor, move);
    if (!next) return null;
    cursor = next;
  }
  return previous;
}
