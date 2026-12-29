import { createSecretWord, restoreSecretWord, secretView, secretWinners, stepSecretWord, validSecretScores, type SecretPosition } from "./secretWord.js";
import type { TurnMove } from "./online";
import { createHangman, hangmanView, restoreHangman, stepHangman, type HangmanPosition } from "./hangman.js";
import { createAngle, angleView, restoreAngle, stepAngle, type AnglePosition } from "./angle.js";
import { createQuiz, quizView, restoreQuiz, stepQuiz, type QuizPosition } from "./quiz.js";
import { chooseLines, createLines, linesView, restoreLines, stepLines, type LinesPosition } from "./lines.js";
import { createLadders, restoreLadders, stepLadders, type LaddersPosition } from "./ladders.js";
import { advanceDisc, restoreDisc, startDisc, type DiscPosition } from "./discLocal.js";
import { rollDie } from "./ludo.js";
import { botPositions } from "./seats.js";
import type { TurnLaunch } from "./launch";
import type { Player } from "./rules.js";

type Position = SecretPosition | HangmanPosition | AnglePosition | QuizPosition | LinesPosition | LaddersPosition | DiscPosition;
export type LocalRound = {
  id: string;
  round: number;
  scores: number[];
  position: Position;
  options: TurnLaunch;
};

const countFor = (o: TurnLaunch) => "count" in o ? o.count : 2;
const botsFor = (o: TurnLaunch) => o.game === "ladders" ? o.bots : Number(o.mode === "solo" && "difficulty" in o);
const scoreSlots = (o: TurnLaunch) => o.game === "ladders" || (o.game === "hangman" && o.mode === "local") ? countFor(o) : 3;
const hasScores = (o: TurnLaunch) => o.mode === "local" || o.game === "ladders" || "difficulty" in o;

export function localBots(options: TurnLaunch) {
  return botPositions(countFor(options), botsFor(options));
}

function starterFor(o: TurnLaunch, round: number) {
  const first = "first" in o ? o.first : 1;
  return hasScores(o) ? (first + round - 2) % countFor(o) + 1 : 1;
}

function initial(o: TurnLaunch, round: number, before?: Position): Position {
  const solo = o.mode === "solo";
  const starter = starterFor(o, round);
  if (o.game === "ladders") return createLadders(o.count, starter);
  const player = starter as Player;
  switch (o.game) {
    case "checkers":
    case "reversi": return startDisc(o.game, player);
    case "lines": return createLines(player, before?.game === o.game ? before : null);
    case "hangman":
      if (!solo) return createSecretWord(countFor(o), starter);
      return createHangman("level" in o ? o.level : "medium", player, true,
        before?.game === o.game && !("phase" in before) ? before : null);
    case "angle": return createAngle(o.level, player, solo, before?.game === o.game ? before : null);
    case "quiz": return createQuiz(o.level, player, solo, before?.game === o.game ? before : null);
  }
}

export function newRound(options: TurnLaunch, prior?: LocalRound): LocalRound {
  const round = prior ? prior.round + Number(!!prior.position.winner || prior.position.draw) : 1;
  const scores = prior?.scores ?? Array(scoreSlots(options)).fill(0);
  const position = initial(options, round, prior?.position);
  // A restart keeps the round number but must not recover a draft or an
  // animation from the previous puzzle. This identifier is local to the tab.
  const id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  return { id, position, options, round, scores };
}

export function publicBoard(p: Position) {
  switch (p.game) {
    case "hangman": return "phase" in p ? secretView(p) : hangmanView(p);
    case "angle": return angleView(p);
    case "quiz": return quizView(p);
    case "lines": return linesView(p);
    case "checkers":
    case "reversi":
    case "ladders": return p;
  }
}

function step(p: Position, move: TurnMove) {
  if (p.game === "hangman" && "phase" in p) return stepSecretWord(p, move);
  if (typeof move === "object") return null;
  switch (p.game) {
    case "hangman": return stepHangman(p, move);
    case "angle": return stepAngle(p, move);
    case "quiz": return stepQuiz(p, move);
    case "checkers":
    case "reversi": return advanceDisc(p, move);
    case "lines": return typeof move === "number" ? stepLines(p, move) : null;
    case "ladders": return move === "roll" ? stepLadders(p, rollDie()) : null;
  }
}

export function playRound(state: LocalRound, move: TurnMove, automatic = false): LocalRound {
  const { position: p, options } = state;
  if (p.winner || p.draw || localBots(options).includes(p.turn) !== automatic) return state;
  const position = step(p, move);
  if (!position) return state;
  const scores = state.scores.slice();
  if (hasScores(options)) {
    if (position.game === "hangman" && "phase" in position) {
      for (const seat of secretWinners(position)) scores[seat - 1]++;
    } else if (position.winner) scores[position.winner - 1]++;
    else if (position.draw) scores[2]++;
  }
  return { ...state, scores, position };
}

export function advanceBot(state: LocalRound) {
  const { position, options } = state;
  if (position.winner || position.draw || !localBots(options).includes(position.turn)) return state;
  if (options.game === "lines" && position.game === "lines") {
    const move = chooseLines(position, options.difficulty);
    return move === null ? state : playRound(state, move, true);
  }
  return position.game === "ladders" ? playRound(state, "roll", true) : state;
}

function restore(o: TurnLaunch, value: unknown): Position | null {
  switch (o.game) {
    case "ladders": return restoreLadders(value);
    case "checkers":
    case "reversi": return restoreDisc(o.game, value);
    case "lines": return restoreLines(value);
    case "hangman": return o.mode === "local" ? restoreSecretWord(value) : restoreHangman(value);
    case "angle": return restoreAngle(value);
    case "quiz": return restoreQuiz(value);
  }
}

// Restore only a matching setup. Each engine replays the saved history before
// the shell accepts a score, active player, puzzle, or game-over screen.
export function loadRound(options: TurnLaunch, raw: string | null): LocalRound | null {
  if (!raw) return null;
  try {
    const { id, options: old, round, position: saved, scores } = JSON.parse(raw);
    if (typeof id !== "string" || !/^[a-z0-9]{1,16}-[a-z0-9]{0,16}$/.test(id) ||
        !old || old.game !== options.game || old.mode !== options.mode || saved?.game !== options.game ||
        !Number.isSafeInteger(round) || round < 1 || round > 1_000_000 ||
        !Array.isArray(scores) || scores.length !== scoreSlots(options) ||
        scores.some(n => !Number.isSafeInteger(n) || n < 0 || n > round)) return null;
    if (options.game === "ladders" && (old.count !== options.count || old.bots !== options.bots)) return null;
    if ("first" in options && (old.first !== options.first || old.difficulty !== options.difficulty)) return null;
    const position = restore(options, saved);
    if (!position || position.starter !== starterFor(options, round)) return null;
    if (position.game === "ladders" && position.count !== countFor(options)) return null;
    if (position.game === "hangman" && "phase" in position) {
      if (position.count !== countFor(options) || (old.count ?? 2) !== position.count ||
          !validSecretScores(position, scores, round)) return null;
      return { id, round, options, scores, position };
    }
    if ("level" in position && (!("level" in options) || old.level !== options.level || position.level !== options.level ||
        position.solo !== (options.mode === "solo"))) return null;
    const { winner, draw } = position;
    const completed = round - 1 + Number(!!winner || draw);
    if (scores.reduce((a, b) => a + b, 0) !== (hasScores(options) ? completed : 0)) return null;
    if (hasScores(options) && ((winner && !scores[winner - 1]) || (draw && !scores[2]))) return null;
    return { id, round, options, scores, position };
  } catch { return null; }
}
