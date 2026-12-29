import { createChess, restoreChess, stepChess, type ChessPosition } from "./chess.js";
import type { Difficulty } from "./bot.js";
import type { Player } from "./rules.js";
import type { LocalMode, Scores } from "./local";

export interface LocalChess {
  mode: LocalMode;
  difficulty: Difficulty;
  round: number;
  scores: Scores;
  position: ChessPosition;
}

export function startChess(mode: LocalMode, difficulty: Difficulty = "medium", white: Player = 1): LocalChess {
  return { mode, difficulty, round: 1, scores: [0, 0, 0], position: createChess(white) };
}

export function playChess(match: LocalChess, move: string, computer = false): LocalChess {
  if (computer !== (match.mode === "solo" && match.position.turn === 2)) return match;
  const position = stepChess(match.position, move);
  if (!position) return match;
  const scores: Scores = [...match.scores];
  if (position.winner) scores[position.winner - 1]++;
  if (position.draw) scores[2]++;
  return { ...match, position, scores };
}

export function canUndoChess(match: LocalChess) {
  const { moves, starter, winner, draw } = match.position;
  return !winner && !draw && moves.length > Number(match.mode === "solo" && starter === 2);
}

export function undoChess(match: LocalChess): LocalChess {
  if (!canUndoChess(match)) return match;
  const { moves, starter, turn } = match.position;
  // Rebuild only when undoing. This also restores castling rights, en
  // passant and the position history needed for the threefold rule.
  const count = match.mode === "solo" && turn === 1 ? 2 : 1;
  const position = restoreChess({ game:"chess", starter, moves:moves.slice(0,-count) });
  return position ? { ...match, position } : match;
}

export function anotherChess(match: LocalChess): LocalChess {
  const { starter, winner, draw } = match.position;
  const finished = !!winner || draw;
  const next = finished ? (starter === 1 ? 2 : 1) : starter;
  return { ...match, round: match.round + Number(finished), position: createChess(next) };
}

export function saveChess({ mode, difficulty, round, scores, position }: LocalChess) {
  const { game, starter, moves } = position;
  return JSON.stringify({ mode, difficulty, round, scores, game, starter, moves });
}

export function loadChess(data: string | null, mode: LocalMode): LocalChess {
  const fresh = () => startChess(mode);
  if (!data || data.length > 120000) return fresh();
  try {
    const saved = JSON.parse(data);
    const { difficulty, round, scores, game, starter, moves } = saved;
    if (saved.mode !== mode || game !== "chess" || !["easy","medium","hard"].includes(difficulty) ||
        !Number.isSafeInteger(round) || round < 1 || !Array.isArray(scores) || scores.length !== 3 ||
        scores.some(score => !Number.isSafeInteger(score) || score < 0) ||
        (mode === "local" && starter !== 1 + (round - 1) % 2)) return fresh();
    const position = restoreChess({ game, starter, moves });
    if (!position || scores.reduce((a,b) => a+b,0) !== round - 1 + Number(!!position.winner || position.draw) ||
        (position.winner && !scores[position.winner - 1]) || (position.draw && !scores[2])) return fresh();
    return { mode, difficulty, round, scores: scores as Scores, position };
  } catch { return fresh(); }
}
