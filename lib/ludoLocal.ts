import { choosePawn, createLudo, moveLudo, rollDie, rollLudo, type LudoPosition } from "./ludo.js";
import type { LocalMode } from "./local";

import { validSeats } from "./seats.js";
export { validSeats };
export type LudoAction = "roll" | number;
export interface LocalLudo {
  position: LudoPosition;
  mode: LocalMode;
  bots: number;
  round: number;
  scores: number[];
  history: string;
}

export function startLudo(mode: LocalMode, count: number, bots: number): LocalLudo {
  if (!validSeats(mode, count, bots)) throw new RangeError("Invalid player combination");
  return { position: createLudo(count), mode, bots, round: 1, scores: Array(count).fill(0), history: "" };
}

export function anotherLudo(match: LocalLudo): LocalLudo {
  const { count, starter, winner } = match.position;
  const position = createLudo(count, winner ? starter % count + 1 : starter);
  return { ...match, position, round: match.round + Number(!!winner), history: "" };
}

export function isBotTurn(match: LocalLudo) {
  return !match.position.winner && match.position.turn > match.position.count - match.bots;
}

// Each digit records a roll. Letters a–d are explicit pawn choices.
// Replaying this short trace validates reloads without storing an entire board.
function apply(match: LocalLudo, input: string): LocalLudo {
  const position = /[1-6]/.test(input)
    ? rollLudo(match.position, Number(input))
    : moveLudo(match.position, "abcd".indexOf(input));
  if (!position) return match;
  const scores = match.scores.slice();
  if (position.winner) scores[position.winner - 1]++;
  return { ...match, position, scores, history: match.history + input };
}

export function playLudo(match: LocalLudo, action: LudoAction) {
  if (isBotTurn(match) || match.position.winner) return match;
  if (action === "roll") return match.position.die ? match : apply(match, String(rollDie()));
  if (!Number.isInteger(action) || action < 0 || action > 3) return match;
  return apply(match, "abcd"[action]);
}

export function botLudo(match: LocalLudo) {
  if (!isBotTurn(match)) return match;
  const rolled = match.position.die ? match : apply(match, String(rollDie()));
  if (!rolled.position.die) return rolled;
  const chosen = choosePawn(rolled.position);
  return chosen === null ? rolled : apply(rolled, "abcd"[chosen]);
}

export function serializeLudo({ mode, bots, round, scores, history, position }: LocalLudo) {
  return JSON.stringify({ mode, bots, round, scores, history, count: position.count });
}

export function restoreLudo(data: string | null, mode: LocalMode, count: number, bots: number): LocalLudo {
  const initial = startLudo(mode, count, bots);
  if (!data) return initial;
  try {
    const saved = JSON.parse(data);
    if (saved.mode !== mode || saved.count !== count || saved.bots !== bots ||
        !Number.isSafeInteger(saved.round) || saved.round < 1 ||
        !Array.isArray(saved.scores) || saved.scores.length !== count ||
        saved.scores.some((score: number) => !Number.isSafeInteger(score) || score < 0) ||
        typeof saved.history !== "string" || saved.history.length > 30000) return initial;
    const starter = 1 + (saved.round - 1) % count;
    let match = { ...initial, round: saved.round, position: createLudo(count, starter) };
    for (const input of saved.history) {
      const next = apply(match, input);
      if (next === match) return initial;
      match = next;
    }
    const total = saved.scores.reduce((sum: number, score: number) => sum + score, 0);
    if (total !== saved.round - 1 + Number(!!match.position.winner) ||
        match.scores.some((score, index) => score > saved.scores[index])) return initial;
    return { ...match, scores: saved.scores };
  } catch {
    return initial;
  }
}
