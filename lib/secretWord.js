// One human sets the word. The rest share the balloons and alternate guesses.
// Only guess letters go into moves. A submission is never part of the replay
// transcript, a URL or the public room snapshot.
import { BALLOONS } from "./hangman.js";

export const MAX_WORD = 20;
export const MAX_CLUE = 28;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * @typedef {{word:string,clue?:string}} SecretSubmission
 * @typedef {Readonly<{
 *   game:"hangman",solo:false,count:number,starter:number,turn:number,
 *   phase:"setting"|"guessing"|"finished",category:string,letters:string,
 *   misses:number,moves:string[],winner:number,draw:false
 * }>} SecretBoard
 * @typedef {SecretBoard & {readonly spots:number[]}} SecretPosition
 * @typedef {SecretBoard & {readonly answer:string}} SecretView
 */

/** @param {unknown} word @param {unknown} [clue] */
export function wordProblem(word, clue = "") {
  if (typeof word !== "string" || !word.trim()) return "Enter a word first.";
  const text = word.trim();
  if (!/^[a-zA-Z]+$/.test(text)) return "Use one word with letters A–Z only.";
  if (text.length > MAX_WORD) return "Use up to " + MAX_WORD + " letters.";
  if (typeof clue !== "string" || clue.length > MAX_CLUE || /[\u0000-\u001f\u007f]/.test(clue))
    return "Use a short, single-line clue.";
  if (clue.toUpperCase().replace(/[^A-Z]/g, "").includes(text.toUpperCase()))
    return "Leave the secret word out of the clue.";
  return "";
}

/** @param {SecretPosition} p @returns {SecretPosition} */
function freeze(p) {
  Object.freeze(p.spots);
  Object.freeze(p.moves);
  return Object.freeze(p);
}

/** @param {number} count @param {number} starter @returns {SecretPosition} */
export function createSecretWord(count = 2, starter = 1) {
  if (![2,3,4].includes(count) || !Number.isInteger(starter) || starter < 1 || starter > count)
    throw new RangeError("Invalid Hangman seats");
  return freeze({ game:"hangman", solo:false, count, starter, turn:starter, phase:"setting",
    category:"", letters:"", spots:[], misses:0, moves:[], winner:0, draw:false });
}

// Index the positions in the word by their letter so a guess reveals all
// occurrences in one pass. These masks stay in the private match state.
/** @param {SecretPosition} p @param {SecretSubmission} input @returns {SecretPosition|null} */
function lock(p, input) {
  if (wordProblem(input.word, input.clue)) return null;
  const word = input.word.trim().toUpperCase();
  const spots = Array(26).fill(0);
  for (let i = 0; i < word.length; i++) spots[LETTERS.indexOf(word[i])] |= 1 << i;
  return freeze({ ...p, phase:"guessing", category:input.clue?.trim() ?? "", spots,
    letters:"_".repeat(word.length), turn:p.starter % p.count + 1 });
}

/** @param {SecretPosition} p @returns {string} */
function reveal(p) {
  let text = "";
  for (let i = 0; i < p.letters.length; i++) {
    const index = p.spots.findIndex(mask => mask & (1 << i));
    if (index < 0) return "";
    text += LETTERS[index];
  }
  return text;
}

/** @param {SecretPosition} p @returns {SecretView} */
export function secretView(p) {
  // Deliberate allowlist, also for join, sync, conflict and retry responses.
  const {game,solo,count,starter,turn,phase,category,letters,misses,moves,winner,draw} = p;
  return Object.freeze({game,solo,count,starter,turn,phase,category,letters,misses,
    moves:moves.slice(),winner,draw,answer:phase==="finished" ? reveal(p) : ""});
}

/** @param {SecretPosition} p @param {unknown} move @returns {SecretPosition|null} */
export function stepSecretWord(p, move) {
  if (p?.game !== "hangman" || !Array.isArray(p.spots) || p.winner) return null;
  if (p.phase === "setting") {
    if (!move || typeof move !== "object" || Array.isArray(move) || !("word" in move)) return null;
    return lock(p, /** @type {SecretSubmission} */ (move));
  }
  if (p.phase !== "guessing" || p.turn === p.starter || typeof move !== "string" ||
      !/^[A-Z]$/.test(move) || p.moves.includes(move)) return null;
  const mask = p.spots[LETTERS.indexOf(move)];
  const letters = [...p.letters].map((old,i) => mask & (1 << i) ? move : old).join("");
  const misses = p.misses + Number(!mask);
  const winner = misses === BALLOONS ? p.starter : !letters.includes("_") ? p.turn : 0;
  let turn = p.turn % p.count + 1;
  if (turn === p.starter) turn = turn % p.count + 1;
  return freeze({ ...p, letters, misses, moves:[...p.moves,move], winner,
    phase:winner ? "finished" : "guessing", turn:winner || turn });
}

/** @param {SecretBoard} p @returns {number[]} */
export function secretWinners(p) {
  if (!p.winner) return [];
  if (p.winner === p.starter) return [p.starter];
  return Array.from({length:p.count},(_,i)=>i+1).filter(seat=>seat!==p.starter);
}

/** @param {unknown} raw @returns {SecretPosition|null} */
export function restoreSecretWord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const p = /** @type {SecretPosition} */ (raw);
  if (![2,3,4].includes(p.count) || !Number.isInteger(p.starter) || p.starter < 1 || p.starter > p.count ||
      typeof p.letters !== "string" || p.letters.length > MAX_WORD || !Array.isArray(p.moves) || p.moves.length > 26 ||
      !Array.isArray(p.spots) || (p.spots.length !== 0 && p.spots.length !== 26) ||
      p.spots.some(mask=>!Number.isInteger(mask) || mask < 0 || mask >= (1 << MAX_WORD))) return null;
  let restored = createSecretWord(p.count,p.starter);
  if (p.phase !== "setting") {
    const locked = lock(restored,{word:reveal(p),clue:p.category});
    if (!locked) return null;
    restored = locked;
    for (const move of p.moves) {
      const next = stepSecretWord(restored,move);
      if (!next) return null;
      restored = next;
    }
  }
  return Object.entries(restored).every(([key,value]) =>
    JSON.stringify(value) === JSON.stringify(Reflect.get(raw,key))) ? restored : null;
}

// Each completed round awarded either the setter or every guesser one win.
// Remove the last outcome first, then check the earlier rotating lineups.
/** @param {SecretPosition} p @param {number[]} scores @param {number} round */
export function validSecretScores(p, scores, round) {
  const winners = secretWinners(p);
  const prior = scores.map((s,i)=>s-Number(winners.includes(i+1)));
  const n = round - 1;
  if (scores.length !== p.count || prior.some(s=>!Number.isSafeInteger(s) || s<0 || s>n)) return false;
  const sum = prior.reduce((a,b)=>a+b,0);
  if (p.count===2) return sum===n;
  const solved = (sum - n) / (p.count - 2);
  if (!Number.isInteger(solved) || solved < 0 || solved > n) return false;
  return prior.every((wins,i)=>{
    const set = Math.floor(n/p.count) + Number(i<n%p.count);
    const defended = (wins - solved + set) / 2;
    return Number.isInteger(defended) && defended>=0 && defended<=set;
  });
}
