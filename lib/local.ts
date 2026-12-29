import { createGame, playMove, type Game, type Player, type Position } from "./rules.js";
import type { PartyId } from "./partyTypes";
import { partyGames } from "./gameOptions.js";
import type { Difficulty } from "./bot.js";

export const games = {
  tic: { title: "Tic-Tac-Toe", time: "1–2 min", pieces: ["X", "O"] },
  four: { title: "Four in a Row", time: "3–5 min", pieces: ["Coral", "Yellow"] },
  ludo: { title: "Ludo", time: "15–30 min" },
  chess: { title: "Chess", time: "10–30 min" },
  boxes: { title: "Dots & Boxes", time: "3–8 min" },
  mancala: { title: "Mancala", time: "5–10 min" },
  memory: { title: "Memory Match", time: "2–5 min" },
  snake: { title: "Snake", time: "1–5 min" },
  sudoku: { title: "Sudoku", time: "5–20 min" },
  vault: { title: "Word Vault", time: "2–5 min" },
  trails: { title: "Word Trails", time: "1–4 min" },
  ladders: { title: "Snakes & Ladders", time: "4–10 min" },
  hangman: { title: "Hangman", time: "1–3 min" },
  merge: { title: "Merge 2048", time: "2–8 min" },
  angle: { title: "Angle Quest", time: "1–3 min" },
  quiz: { title: "Brain Blitz", time: "2–5 min" },
  lines: { title: "Wild Lines", time: "3–8 min" },
  rally: { title: "Road Rally", time: "1–2 min" },
  checkers: { title: "Checkers", time: "5–15 min" },
  reversi: { title: "Reversi", time: "5–10 min" },
  sketch: { title: "Sketch Relay", time: "2–6 min" },
  trivia: { title: "Trivia Pop", time: "2–5 min" },
  signal: { title: "Odd Signal", time: "3–8 min" },
  sync: { title: "In Sync", time: "2–5 min" },
  curling: { title: "Pocket Curling", time: "2–8 min" },
  bank: { title: "Roll or Bank", time: "2–6 min" },
  conquest: { title: "Color Conquest", time: "2–6 min" },
  auction: { title: "Gem Auction", time: "3–7 min" },
  sprint: { title: "Word Sprint", time: "1–5 min" },
  echo: { title: "Echo Tiles", time: "2–5 min" },
};
export type GameId = keyof typeof games;
export function isParty(game: string | null): game is PartyId {
  return !!game && partyGames.includes(game);
}
export type LocalMode = "solo" | "local";
export type TableMode = LocalMode | "online";
export type WordGame = "vault" | "trails";
export type ArcadeGame = "snake" | "sudoku" | WordGame;
export function isWordGame(game: string | null): game is WordGame {
  return game === "vault" || game === "trails";
}
export function isArcade(game: GameId): game is ArcadeGame {
  return game === "snake" || game === "sudoku" || isWordGame(game);
}
export type BrainGame = "hangman" | "angle" | "quiz";
export type RaceGame = "rally" | "merge";
export type DiscGame = "checkers" | "reversi";
export type TurnGame = BrainGame | DiscGame | "ladders" | "lines";
export type PackGame = TurnGame | RaceGame;
export function isBrainGame(game: string | null): game is BrainGame {
  return game === "hangman" || game === "angle" || game === "quiz";
}
export function isRaceGame(game: string | null): game is RaceGame {
  return game === "rally" || game === "merge";
}
export function isDiscGame(game: string | null): game is DiscGame {
  return game === "checkers" || game === "reversi";
}
export function isPackGame(game: string | null): game is PackGame {
  return game === "ladders" || game === "lines" || isDiscGame(game) || isBrainGame(game) || isRaceGame(game);
}
export type TableGame = "ludo" | "boxes" | "memory" | "ladders";
export function isTableGame(game: GameId): game is TableGame {
  return game === "ludo" || game === "boxes" || game === "memory" || game === "ladders";
}
export type Scores = [number, number, number];

export interface LocalMatch {
  mode: LocalMode;
  difficulty: Difficulty;
  round: number;
  scores: Scores;
  history: Position[];
}

export function startGame(game: Game, mode: LocalMode, difficulty: Difficulty = "medium", starter: Player = 1): LocalMatch {
  return { mode, difficulty, round: 1, history: [createGame(game, starter)], scores: [0, 0, 0] };
}

export function advance(match: LocalMatch, move: number) {
  const position = match.history.at(-1)!;
  const next = playMove(position, move);
  if (!next) return match;
  const scores: Scores = [...match.scores];
  if (next.winner) scores[next.winner - 1]++;
  if (next.draw) scores[2]++;
  return { ...match, scores, history: [...match.history, next] };
}

export function rewind(match: LocalMatch): LocalMatch {
  const history = match.history.slice(0, -1);
  if (match.mode === "solo" && history.at(-1)?.turn === 2) history.pop();
  if (!history.length) return match;
  const end = match.history.at(-1)!;
  const scores: Scores = [...match.scores];
  if (end.winner) scores[end.winner - 1]--;
  if (end.draw) scores[2]--;
  return { ...match, history, scores };
}

export function newRound(match: LocalMatch) {
  const { game, starter, winner, draw } = match.history.at(-1)!;
  const finished = !!winner || draw;
  const next = finished ? (starter === 1 ? 2 : 1) : starter;
  return { ...match, round: match.round + Number(finished), history: [createGame(game, next)] };
}

export function readSession(key: string) {
  try { return sessionStorage.getItem("playroom." + key); } catch { return null; }
}

export function writeSession(key: string, value?: string) {
  try {
    if (value) sessionStorage.setItem("playroom." + key, value);
    else sessionStorage.removeItem("playroom." + key);
  } catch { /* Playing still works when the browser blocks storage. */ }
}

// Rebuild from moves instead of trusting a serialized board, outcome or turn.
export function remember(match: LocalMatch) {
  const { difficulty, mode, round, history, scores } = match;
  const { game, starter } = history[0];
  const moves = history.slice(1).map(p => game === "tic" ? p.last : p.last % 7);
  writeSession("local", JSON.stringify({ game, starter, mode, difficulty, round, scores, moves }));
}

export function restore(game: string, mode: string) {
  try {
    const data = JSON.parse(readSession("local") || "null");
    if (!data || data.game !== game || data.mode !== mode ||
      !["medium","easy","hard"].includes(data.difficulty) || !Array.isArray(data.moves) ||
      data.moves.length > 42 || !Number.isSafeInteger(data.round) || data.round < 1 ||
      !Array.isArray(data.scores) || data.scores.length !== 3 ||
      data.scores.some((v: number) => !Number.isSafeInteger(v) || v < 0)) return;
    let match = startGame(data.game, data.mode, data.difficulty, data.starter);
    for (const move of data.moves) {
      const next = advance(match, move);
      if (next === match) return;
      match = next;
    }
    const counted = data.scores.reduce((n: number, score: number) => n + score, 0);
    if (data.scores.some((score: number, i: number) => score < match.scores[i]) ||
        counted !== data.round - 1 + match.scores.reduce((a,b) => a + b, 0)) return;
    return { ...match, round: data.round, scores: data.scores } as LocalMatch;
  } catch { return; }
}
