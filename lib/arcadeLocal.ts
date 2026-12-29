import { advanceSnake, createSnakeMatch, type Direction, type SnakeSpeed, type SnakePosition, type SnakeSeat } from "./snake.js";
import { createSudoku, restoreSudoku, stepSudoku, type SudokuPosition } from "./sudoku.js";
import type { LocalMode, Scores } from "./local";
import type { TimedOptions } from "./online";

type MatchBase = { mode: LocalMode; round: number; scores: Scores };
export type LocalSnake = MatchBase & { game: "snake"; position: SnakePosition; paths: [string, string] };
export type LocalSudoku = MatchBase & { game: "sudoku"; position: SudokuPosition };
export type ArcadeMatch = LocalSnake | LocalSudoku;

export function arcadeOptions(params: URLSearchParams): TimedOptions | null {
  const game = params.get("game");
  if (game === "snake") {
    const speed = params.get("speed") ?? "classic";
    if (speed === "classic" || speed === "chill" || speed === "turbo") return { game, speed };
  }
  if (game === "sudoku") {
    const level = params.get("level") ?? "easy";
    if (level === "easy" || level === "medium" || level === "hard") return { game, level };
  }
  return null;
}

export function startArcade(options: TimedOptions, mode: LocalMode): ArcadeMatch {
  return freshArcade(options, mode, 1);
}

function freshArcade(options: TimedOptions, mode: LocalMode, starter: SnakeSeat): ArcadeMatch {
  const base: MatchBase = { mode, round: 1, scores: [0, 0, 0] };
  if (options.game === "sudoku") {
    return { ...base, game: options.game, position: createSudoku(options.level, starter, mode === "solo") };
  }
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return { ...base, game: options.game, paths: ["", ""], position: createSnakeMatch(seed, options.speed, starter) };
}

export function arcadeFinished(match: ArcadeMatch) {
  return match.mode === "solo" && match.game === "snake" ? match.position.runs[0].over :
    !!match.position.winner || match.position.draw;
}

export function arcadeStarted(match: ArcadeMatch) {
  return match.game === "snake" ? match.position.runs.some(run => run.ticks) : match.position.moves.length > 0;
}

export function anotherArcade(match: ArcadeMatch): ArcadeMatch {
  const done = arcadeFinished(match);
  const { starter } = match.position;
  const next = match.mode === "local" && done ? starter === 1 ? 2 : 1 : starter;
  const newMatch = freshArcade(match.position, match.mode, next);
  return { ...newMatch, round: match.round + Number(done), scores: match.scores };
}

function tally(match: ArcadeMatch, position: SnakePosition | SudokuPosition) {
  const scores: Scores = [...match.scores];
  if (match.mode === "local") {
    if (position.winner) scores[position.winner - 1]++;
    if (position.draw) scores[2]++;
  }
  return scores;
}

export function playLocalSudoku(match: LocalSudoku, move: number): LocalSudoku {
  const position = stepSudoku(match.position, move);
  return position ? { ...match, position, scores: tally(match, position) } : match;
}

export function playLocalSnake(match: LocalSnake, seat: SnakeSeat, tick: number, dir: Direction): LocalSnake {
  if (arcadeFinished(match) || match.position.turn !== seat ||
      !Number.isSafeInteger(tick) || !Number.isInteger(dir) || dir < 0 || dir > 3) return match;
  const position = advanceSnake(match.position, seat, tick + ":" + dir);
  if (!position) return match;
  const paths: [string, string] = [...match.paths];
  paths[seat - 1] += dir;
  return { ...match, paths, position, scores: tally(match, position) };
}

export function saveArcade(match: ArcadeMatch) {
  if (match.game === "sudoku") return JSON.stringify(match);
  const { game, round, scores, mode, position, paths } = match;
  return JSON.stringify({ game, round, scores, mode, seed: position.seed, speed: position.speed, paths });
}

// Rebuild each run from the same course, in handoff order. No stored score,
// collision flags or board from the client are used to decide a run's outcome.
function restoreRuns(data: Omit<LocalSnake, "position"> & { seed: number; speed: SnakeSpeed }, starter: SnakeSeat): LocalSnake | null {
  const { paths, mode, seed } = data;
  if (!Array.isArray(paths) || paths.length !== 2 ||
      paths.some(path => typeof path !== "string" || path.length > 200_000)) return null;
  let position = createSnakeMatch(seed, data.speed, starter);
  for (const seat of [starter, starter === 1 ? 2 : 1] as const) {
    const path = paths[seat - 1];
    if (path && (position.turn !== seat || (mode === "solo" && seat !== 1))) return null;
    for (let offset = 0; offset < path.length; offset += 64) {
      const next = advanceSnake(position, seat, offset + ":" + path.slice(offset, offset + 64));
      if (!next) return null;
      position = next;
    }
  }
  return { game: "snake", mode, paths, position, scores: data.scores, round: data.round };
}

export function loadArcade(raw: string | null, options: TimedOptions, mode: LocalMode): ArcadeMatch | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const { scores, round } = data;
    if (data.game !== options.game || data.mode !== mode ||
        !Number.isSafeInteger(round) || round < 1 ||
        !Array.isArray(scores) || scores.length !== 3 || scores.some(v => !Number.isSafeInteger(v) || v < 0)) return null;
    const starter = mode === "local" && round % 2 === 0 ? 2 : 1;
    let match: ArcadeMatch;
    if (options.game === "snake") {
      if (options.speed !== data.speed) return null;
      const restored = restoreRuns(data, starter);
      if (!restored) return null;
      match = restored;
    } else {
      const position = restoreSudoku(data.position);
      if (!position || position.level !== options.level || position.starter !== starter ||
          position.solo !== (mode === "solo")) return null;
      match = { game: "sudoku", mode, round, scores: data.scores, position };
    }
    const { winner, draw } = match.position;
    const total = scores[0] + scores[1] + scores[2];
    if (total !== (mode === "solo" ? 0 : round - 1 + Number(!!winner || draw)) ||
        (mode === "local" && ((winner && scores[winner - 1] < 1) || (draw && scores[2] < 1)))) return null;
    return match;
  } catch { return null; }
}
