import { createBoxes, stepBoxes, chooseBoxes, restoreBoxes, type BoxesPosition } from "./boxes.js";
import { validSeats } from "./seats.js";
import type { LocalMode } from "./local";
import type { Difficulty } from "./bot.js";

export interface LocalBoxes {
  mode: LocalMode;
  bots: number;
  round: number;
  scores: number[];
  ties: number;
  difficulty: Difficulty;
  position: BoxesPosition;
}

export function startBoxes(mode: LocalMode, count: number, bots: number, size = 4, difficulty: Difficulty = "medium"): LocalBoxes {
  if (!validSeats(mode, count, bots)) throw new RangeError("Invalid player combination");
  return { mode, bots, difficulty, round:1, scores:Array(count).fill(0), ties:0, position:createBoxes(count,1,size) };
}

export function boxesBotTurn({ position, bots }: LocalBoxes) {
  return !position.winner && !position.draw && position.turn > position.count - bots;
}

function apply(match: LocalBoxes, edge: number): LocalBoxes {
  const position = stepBoxes(match.position, edge);
  if (!position) return match;
  const scores = match.scores.slice();
  if (position.winner) scores[position.winner - 1]++;
  return { ...match, position, scores, ties:match.ties + Number(position.draw) };
}

export function playBoxes(match: LocalBoxes, edge: number) {
  return boxesBotTurn(match) ? match : apply(match,edge);
}

export function botBoxes(match: LocalBoxes) {
  if (!boxesBotTurn(match)) return match;
  const edge = chooseBoxes(match.position,match.difficulty);
  return edge === null ? match : apply(match,edge);
}

export function canUndoBoxes({ position, bots }: LocalBoxes) {
  return !position.winner && !position.draw && position.edges.some(owner => owner && owner <= position.count - bots);
}

export function undoBoxes(match: LocalBoxes): LocalBoxes {
  if (!canUndoBoxes(match)) return match;
  const { moves, count, starter, size, edges } = match.position;
  // Rewind through any number of bot captures to the last human decision.
  let i = moves.length - 1;
  while (i >= 0 && edges[moves[i]] > count - match.bots) i--;
  let position = createBoxes(count,starter,size);
  for (const edge of moves.slice(0,i)) position = stepBoxes(position,edge)!;
  return { ...match, position };
}

export function anotherBoxes(match: LocalBoxes): LocalBoxes {
  const { count, size, starter, winner, draw } = match.position;
  const finished = !!winner || draw;
  const position = createBoxes(count, finished ? starter % count + 1 : starter, size);
  return { ...match, position, round:match.round + Number(finished) };
}

export function loadBoxes(data: string | null, mode: LocalMode, count: number, bots: number, size: number): LocalBoxes {
  const fresh = () => startBoxes(mode, count, bots, size);
  if (!data || data.length > 10000) return fresh();
  try {
    const saved = JSON.parse(data);
    const { difficulty, round, scores, ties } = saved;
    if (saved.mode !== mode || saved.bots !== bots || !["easy","medium","hard"].includes(difficulty) ||
        !Number.isSafeInteger(ties) || ties < 0 || !Number.isSafeInteger(round) || round < 1 ||
        !Array.isArray(scores) || scores.length !== count || scores.some(score => !Number.isSafeInteger(score) || score < 0)) return fresh();
    const position = restoreBoxes(saved.position);
    if (!position || position.count !== count || size !== position.size || position.starter !== 1+(round-1)%count ||
        ties + scores.reduce((a,b)=>a+b,0) !== round-1 + Number(!!position.winner || position.draw) ||
        (position.winner && !scores[position.winner-1]) || (position.draw && !ties)) return fresh();
    return { mode, bots, difficulty, round, scores, ties, position };
  } catch { return fresh(); }
}
