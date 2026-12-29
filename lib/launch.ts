import { validSeats } from "./seats.js";
import type { Difficulty } from "./bot.js";
import type { DiscGame, LocalMode } from "./local";
import type { BrainOptions, RaceOptions } from "./online";
import type { Player } from "./rules.js";

export type TurnOptions = BrainOptions | { game: "ladders"; count: number; bots: number } |
  { game: "lines" | DiscGame; difficulty: Difficulty; first: Player };
type Flags = { mode: LocalMode; resume: boolean };
export type TurnLaunch = TurnOptions & Flags;
export type RaceLaunch = RaceOptions & Flags;
export type PackLaunch = TurnLaunch | RaceLaunch;

function numberOption(params: URLSearchParams, key: string, fallback: number) {
  const token = params.get(key);
  return token === null ? fallback : /^(0|[1-9]\d{0,3})$/.test(token) ? Number(token) : NaN;
}

export function packAddress(options: PackLaunch) {
  const params = new URLSearchParams({ game: options.game, mode: options.mode });
  switch (options.game) {
    case "rally": params.set("speed", options.speed); break;
    case "merge": params.set("target", String(options.target)); break;
    case "hangman":
      if (options.mode === "local") params.set("players", String("count" in options ? options.count : 2));
      else if ("level" in options) params.set("level", options.level);
      break;
    case "ladders":
      params.set("players", String(options.count));
      params.set("bots", String(options.bots));
      break;
    case "checkers":
    case "reversi":
    case "lines":
      if (options.mode === "solo") {
        params.set("level", options.difficulty);
        params.set("first", String(options.first));
      }
      break;
    default: params.set("level", options.level);
  }
  return "?" + params;
}

// Game links describe the setup only. The tab or the private room holds
// every puzzle, answer, move and current score.
export function parsePackAddress(params: URLSearchParams): PackLaunch | null {
  const game = params.get("game");
  const mode = params.get("mode");
  if (mode !== "solo" && mode !== "local") return null;
  if (game === "rally") {
    const speed = params.get("speed") ?? "classic";
    return speed === "chill" || speed === "classic" || speed === "turbo" ? { game, mode, speed, resume: true } : null;
  }
  if (game === "merge") {
    const target = numberOption(params, "target", 2048);
    return target === 512 || target === 1024 || target === 2048 ? { game, mode, target, resume: true } : null;
  }
  if (game === "ladders") {
    const count = numberOption(params, "players", 2);
    const bots = numberOption(params, "bots", mode === "solo" ? count - 1 : 0);
    return validSeats(mode, count, bots) ? { game, mode, count, bots, resume: true } : null;
  }
  const level = params.get("level") ?? "medium";
  if (level !== "easy" && level !== "medium" && level !== "hard") return null;
  if (game === "hangman" && mode === "local") {
    const count = numberOption(params, "players", 2);
    return [2,3,4].includes(count) ? { game, mode, count, resume: true } : null;
  }
  if (game === "lines" || game === "checkers" || game === "reversi") {
    const first = numberOption(params, "first", 1);
    if (first !== 1 && first !== 2) return null;
    return { game, mode, difficulty: mode === "solo" ? level : "medium", first: mode === "solo" ? first : 1, resume: true };
  }
  return game === "hangman" || game === "angle" || game === "quiz" ? { game, mode, level, resume: true } : null;
}
