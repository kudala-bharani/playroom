import { createVault, restoreVault, stepVault, type VaultPosition } from "./vault.js";
import { createTrails, restoreTrails, stepTrails, type TrailsPosition } from "./trails.js";
import type { LocalMode, Scores } from "./local";
import type { WordOptions } from "./online";

export type WordLaunch = WordOptions & { mode: LocalMode; resume: boolean };
export type LocalWords = {
  mode: LocalMode;
  round: number;
  scores: Scores;
  position: VaultPosition | TrailsPosition;
};

export function newWords(options: WordOptions, mode: LocalMode, previous?: LocalWords): LocalWords {
  const last = previous?.position;
  const round = previous ? previous.round + Number(!!last?.winner || last?.draw) : 1;
  const solo = mode === "solo";
  const starter = !solo && round % 2 === 0 ? 2 : 1;
  const position = options.game === "vault"
    ? createVault(options.size, starter, solo, Math.random, last?.game === "vault" ? last.answer : "")
    : createTrails(options.size, starter, solo, Math.random, last?.game === "trails" ? last.theme : "");
  return { position, mode, round, scores: previous?.scores ?? [0, 0, 0] };
}

export function playWords(match: LocalWords, move: string): LocalWords {
  const before = match.position;
  const position = before.game === "vault" ? stepVault(before, move) : stepTrails(before, move);
  if (!position) return match;
  const scores: Scores = [...match.scores];
  if (match.mode === "local") {
    if (position.winner) scores[position.winner - 1]++;
    else if (position.draw) scores[2]++;
  }
  return { ...match, position, scores };
}

// Cached points, winners and letter matches are untrusted. Replay every move
// from the original puzzle and check session totals against the round number.
export function loadWords(raw: string | null, options: WordOptions, mode: LocalMode): LocalWords | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const { scores, round } = data;
    if (data.mode !== mode || !Number.isSafeInteger(round) || round < 1 ||
        !Array.isArray(scores) || scores.length !== 3 ||
        scores.some(n => !Number.isSafeInteger(n) || n < 0)) return null;
    const position = options.game === "vault" ? restoreVault(data.position) : restoreTrails(data.position);
    if (!position || position.size !== options.size || position.solo !== (mode === "solo") ||
        position.starter !== (mode === "local" && round % 2 === 0 ? 2 : 1)) return null;
    const { winner, draw } = position;
    const completed = round - 1 + Number(!!winner || draw);
    if (scores[0] + scores[1] + scores[2] !== (mode === "local" ? completed : 0) ||
        (mode === "local" && (winner && !scores[winner - 1] || draw && !scores[2]))) return null;
    return { position, mode, round, scores: [scores[0], scores[1], scores[2]] };
  } catch { return null; }
}
