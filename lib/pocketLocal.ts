import { createMancala, stepMancala, chooseMancala, restoreMancala, type MancalaPosition } from "./mancala.js";
import { createMemory, stepMemory, clearMemory, chooseMemory, restoreMemory, type MemoryPosition } from "./memory.js";
import { validSeats } from "./seats.js";
import type { LocalMode } from "./local";
import type { Difficulty } from "./bot.js";
import type { Player } from "./rules.js";

interface Match {
  mode: LocalMode;
  bots: number;
  round: number;
  scores: number[];
  ties: number;
  difficulty: Difficulty;
}

export type LocalMancala = Match & { game: "mancala"; position: MancalaPosition };
export type LocalMemory = Match & { game: "memory"; position: MemoryPosition };
export type PocketMatch = LocalMancala | LocalMemory;

export function startMancala(mode: LocalMode, difficulty: Difficulty = "medium", starter: Player = 1): LocalMancala {
  return { game: "mancala", mode, bots: Number(mode === "solo"), difficulty, round: 1, scores: [0,0], ties: 0,
    position: createMancala(starter) };
}

export function validMemory(mode: LocalMode, count: number, bots: number, size: number) {
  return [6,8,12].includes(size) &&
    ((count === 1 && mode === "solo" && bots === 0) || validSeats(mode, count, bots));
}

export function startMemory(mode: LocalMode, count: number, bots: number, size = 8, difficulty: Difficulty = "medium"): LocalMemory {
  if (!validMemory(mode, count, bots, size)) throw new RangeError("Invalid Memory Match configuration");
  return { game: "memory", mode, bots, difficulty, round: 1, scores: Array(count).fill(0), ties: 0,
    position: createMemory(count, 1, size) };
}

function countResult<T extends PocketMatch>(match: T): T {
  const { winner, draw } = match.position;
  if (!winner && !draw) return match;
  const scores = match.scores.slice();
  if (winner) scores[winner-1]++;
  return { ...match, scores, ties: match.ties + Number(draw) };
}

export function botTurn(match: PocketMatch) {
  const { turn, winner, draw } = match.position;
  return !winner && !draw && turn > match.scores.length - match.bots;
}

function apply(match: PocketMatch, move: number): PocketMatch {
  if (match.game === "mancala") {
    const position = stepMancala(match.position, move);
    return position ? countResult({ ...match, position }) : match;
  }
  const position = stepMemory(match.position, move);
  return position ? countResult({ ...match, position }) : match;
}

export function playPocket(match: PocketMatch, move: number) {
  return botTurn(match) ? match : apply(match, move);
}

// Only the UI schedules timers. Advancing the underlying match never relies on
// an animation completing or a particular device's frame rate.
export function nextDelay(match: PocketMatch) {
  if (match.game === "memory" && match.position.open.length === 2) return 1150;
  if (!botTurn(match)) return 0;
  if (match.game === "memory") return match.position.open.length ? 740 : 900;
  return match.position.moves.length ? 1120 : 650;
}

export function advancePocket(match: PocketMatch): PocketMatch {
  if (match.game === "memory" && match.position.open.length === 2) {
    const position = clearMemory(match.position);
    return position ? { ...match, position } : match;
  }
  if (!botTurn(match)) return match;
  const move = match.game === "memory" ? chooseMemory(match.position, match.difficulty)
    : chooseMancala(match.position, match.difficulty);
  return move === null ? match : apply(match, move);
}

function lastHumanMove({ mode, position }: LocalMancala) {
  return mode === "local" ? position.moves.length - 1 : position.moves.findLastIndex(pit => pit < 6);
}

export function canUndoMancala(match: LocalMancala) {
  return !match.position.winner && !match.position.draw && lastHumanMove(match) >= 0;
}

export function undoMancala(match: LocalMancala): LocalMancala {
  if (!canUndoMancala(match)) return match;
  const { starter, moves } = match.position;
  const position = restoreMancala({ game: "mancala", starter, moves: moves.slice(0, lastHumanMove(match)) });
  return position ? { ...match, position } : match;
}

export function anotherPocket(match: PocketMatch): PocketMatch {
  const { starter, winner, draw } = match.position;
  const finished = !!winner || draw;
  const round = match.round + Number(finished);
  const first = finished ? starter % match.scores.length + 1 : starter;
  if (match.game === "memory") return { ...match, round,
    position: createMemory(match.position.count, first, match.position.size) };
  return { ...match, round, position: createMancala(first === 1 ? 1 : 2) };
}

// Always rebuild from the original deal and legal actions. Check the running
// score against the number of finished rounds, including the current result.
export function loadPocket(data: string | null, game: PocketMatch["game"], mode: LocalMode,
  count = 2, bots = Number(mode === "solo"), size = 8): PocketMatch | null {
  if (!data || data.length > 64000) return null;
  try {
    const saved = JSON.parse(data);
    const { difficulty, round, scores, ties } = saved;
    if (saved.game !== game || saved.mode !== mode || saved.bots !== bots ||
        !["easy", "medium", "hard"].includes(difficulty) || !Number.isSafeInteger(ties) || ties < 0 ||
        !Number.isSafeInteger(round) || round < 1 || !Array.isArray(scores) || scores.length !== count ||
        scores.some(n => !Number.isSafeInteger(n) || n < 0)) return null;
    const settings = { mode, bots, difficulty, round, scores, ties };
    const position = game === "memory" ? restoreMemory(saved.position) : restoreMancala(saved.position);
    if (!position || (position.winner && !scores[position.winner-1]) || (position.draw && !ties) ||
        scores.reduce((a,b) => a+b, ties) !== round-1 + Number(!!position.winner || position.draw)) return null;
    if (position.game === "memory") {
      if (!validMemory(mode, count, bots, size) || position.size !== size || position.count !== count ||
          position.starter !== (round-1) % count + 1 || (count === 1 && ties > 0)) return null;
      return { ...settings, game: "memory", position };
    }
    if (count !== 2 || bots !== Number(mode === "solo")) return null;
    return { ...settings, game: "mancala", position };
  } catch { return null; }
}
