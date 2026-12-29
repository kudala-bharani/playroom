import type { RaceOptions } from "./online";
import type { LocalMode, Scores } from "./local";
import { advanceRally, createRally, RALLY_ROWS, RALLY_STEPS, rallyTick, type RallyPosition, type RallyRun } from "./rally.js";
import { advanceMerge, createMerge, MERGE_LIMIT, mergeTick, type MergePosition, type MergeRun } from "./merge.js";
import type { RaceSeat } from "./rallyRace.js";

export type RacePosition = RallyPosition | MergePosition;
export type RaceRun = RallyRun | MergeRun;
export type LocalRace = {
  position: RacePosition;
  round: number;
  scores: Scores;
  paths: [string,string];
};

function seed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export function raceOver(position: RacePosition) {
  return position.solo ? position.runs[0].over : !!position.winner || position.draw;
}

export function startRace(options: RaceOptions, mode: LocalMode, round = 1, scores: Scores = [0,0,0], value = seed()): LocalRace {
  const solo = mode === "solo";
  const starter = solo || round % 2 ? 1 : 2;
  const position = options.game === "rally" ? createRally(value, options.speed, starter, solo) :
    createMerge(value, options.target, starter, solo);
  return { position, round, scores, paths: ["",""] };
}

export function replayRace(position: RacePosition) {
  const options: RaceOptions = position.game === "rally" ? { game: "rally", speed: position.speed } :
    { game: "merge", target: position.target };
  return options;
}

export function anotherRace(match: LocalRace) {
  const { position, round, scores } = match;
  let value = seed();
  if (value === position.seed) value = (value + 1) >>> 0;
  return startRace(replayRace(position), position.solo ? "solo" : "local", round + Number(raceOver(position)), scores, value);
}

function apply(position: RacePosition, seat: RaceSeat, input: string) {
  return position.game === "rally" ? advanceRally(position, seat, input) : advanceMerge(position, seat, input);
}

export function playRace(match: LocalRace, seat: RaceSeat, tick: number, digit: number): LocalRace {
  const current = match.position;
  if (raceOver(current) || current.turn !== seat || !Number.isInteger(digit) || digit < 0 || digit > 3 ||
      tick !== current.runs[seat - 1].ticks) return match;
  const position = apply(current, seat, tick + ":" + digit);
  if (!position) return match;
  const paths: [string,string] = [...match.paths];
  paths[seat - 1] += digit;
  const scores: Scores = [...match.scores];
  if (position.winner) scores[position.winner - 1]++;
  if (position.draw) scores[2]++;
  return { position, paths, round: match.round, scores };
}

export function saveRace({ position, round, scores, paths }: LocalRace) {
  return JSON.stringify({ ...replayRace(position), seed: position.seed, solo: position.solo, round, scores, paths });
}

// Restore moves in handoff order, rejecting fabricated points, invalid
// direction strings or a second player who started before the first finished.
export function loadRace(raw: string | null, options: RaceOptions, mode: LocalMode): LocalRace | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    const { round, scores, paths } = value;
    const solo = mode === "solo";
    // Each valid solo shift adds at least 2 to a 16-cell board. A run
    // that hasn't reached 2048 can hold at most 16 × 1024.
    const limit = options.game === "rally" ? RALLY_ROWS * RALLY_STEPS : solo ? 8192 : MERGE_LIMIT;
    if (value.game !== options.game || value.solo !== solo || !Number.isInteger(value.seed) ||
        (options.game === "rally" ? value.speed !== options.speed : value.target !== options.target) ||
        !Number.isSafeInteger(round) || round < 1 ||
        !Array.isArray(scores) || scores.length !== 3 || scores.some(n => !Number.isSafeInteger(n) || n < 0) ||
        !Array.isArray(paths) || paths.length !== 2 || paths.some(path => typeof path !== "string" || path.length > limit)) return null;
    let { position } = startRace(options, mode, round, [0,0,0], value.seed);
    const starter = position.starter;
    for (const seat of [starter, starter === 1 ? 2 : 1] as const) {
      const path = paths[seat - 1];
      if (path && position.turn !== seat) return null;
      for (let offset = 0; offset < path.length; offset += 64) {
        const next = apply(position, seat, offset + ":" + path.slice(offset, offset + 64));
        if (!next) return null;
        position = next;
      }
    }
    if (scores[0] + scores[1] + scores[2] !== (solo ? 0 : round - 1 + Number(raceOver(position))) ||
        (position.winner && !scores[position.winner-1]) || (position.draw && !scores[2])) return null;
    return { position, round, scores: [scores[0], scores[1], scores[2]], paths: [paths[0], paths[1]] };
  } catch { return null; }
}

export type PendingRace = { start: number; digits: string };

export function loadPendingRace(raw: string | null, id: string): PendingRace | null {
  if (!raw || !id) return null;
  try {
    const data = JSON.parse(raw);
    if (data.id !== id || !Number.isSafeInteger(data.start) || data.start < 0 ||
        typeof data.digits !== "string" || !/^[0-3]{1,64}$/.test(data.digits)) return null;
    return { start: data.start, digits: data.digits };
  } catch { return null; }
}

// Keep only the suffix that was not acknowledged. If a duplicated tab
// played a conflicting move on the same seat, trust the server's sequence.
export function predictedRace(ack: RaceRun, queued: PendingRace | null) {
  const clean = { run: ack, digits: "" };
  if (!queued || ack.over || ack.ticks < queued.start) return clean;
  const prefix = ack.ticks - queued.start;
  if (prefix >= queued.digits.length || (prefix && !ack.recent.endsWith(queued.digits.slice(0,prefix)))) return clean;
  const digits = queued.digits.slice(prefix);
  let run = ack;
  for (const digit of digits) {
    const next = "lane" in run ? rallyTick(run, +digit) : mergeTick(run, +digit);
    if (!next) return clean;
    run = next;
  }
  return { run, digits };
}
