import { createMancala, stepMancala, sowPath, type MancalaPosition } from "./mancala.js";

// The rules need only counts. Reconstruct each stone's identity from the same
// moves for animation, undo and spectators without sending extra room data.
export function stonePiles({ starter, moves }: Pick<MancalaPosition, "starter" | "moves">) {
  let state = createMancala(starter);
  let next = 0;
  const piles = state.board.map(count => Array.from({ length: count }, () => next++));
  for (const pit of moves) {
    const after = stepMancala(state, pit);
    if (!after) throw new RangeError("Invalid pit in game history");
    const hand = piles[pit].splice(0);
    sowPath(state, pit).forEach((to, i) => piles[to].push(hand[i]));
    if (after.captured) {
      const landing = after.landing;
      piles[state.turn * 7 - 1].push(...piles[landing].splice(0), ...piles[12-landing].splice(0));
    }
    if (after.swept) {
      for (const store of [6,13]) {
        for (let i = store-6; i < store; i++) piles[store].push(...piles[i].splice(0));
      }
    }
    state = after;
  }
  return piles;
}
