import {
  advanceRound, drawSeed, frozen, initialRound, questionIndex, restoreRound, revealed,
  roundView, validSeed,
} from './quizRound.js';
import { quizCard, QUIZ_LENGTH } from './quizCards.js';

/**
 * @typedef {import('./quizRound.js').Level} Level
 * @typedef {import('./quizRound.js').Seat} Seat
 * @typedef {import('./quizRound.js').Round} Round
 * @typedef {import('./quizCards.js').Question} Question
 * @typedef {Readonly<Round & {game:'quiz',seed:number}>} QuizPosition
 * @typedef {Readonly<Round & {
 *   game:'quiz', index:number, total:number, question:Question,
 *   feedback:Readonly<{choice:number, correct:number, explanation:string}>|null
 * }>} QuizView
 */

/** @param {Level} level @param {Seat} starter @param {boolean} solo @param {number} seed @returns {QuizPosition} */
function init(level,starter,solo,seed) {
  return frozen({ ...initialRound(level,starter,solo), game:'quiz', seed });
}

/**
 * @param {Level} [level] @param {Seat} [starter] @param {boolean} [solo]
 * @param {QuizPosition|null} [previous] @param {() => number} [random]
 * @returns {QuizPosition}
 */
export function createQuiz(level = 'medium', starter = 1, solo = true, previous = null, random = Math.random) {
  const seed = drawSeed(random);
  return init(level,starter,solo,previous?.seed === seed ? (seed+1) >>> 0 : seed);
}

/** @param {QuizPosition} position @param {unknown} move @returns {QuizPosition|null} */
export function stepQuiz(position,move) {
  if (!position || position.game !== 'quiz' || !validSeed(position.seed)) return null;
  const next = advanceRound(position,move,QUIZ_LENGTH,value=>{
    if (value < 0 || value >= 4) return null;
    const card = quizCard(position.level,position.solo,position.seed,questionIndex(position));
    return Number(card.correct===value);
  });
  return next ? frozen({ ...next, game:'quiz', seed:position.seed }) : null;
}

/** @param {QuizPosition} position @returns {QuizView} */
export function quizView(position) {
  const index=questionIndex(position);
  const { question, correct, explanation } = quizCard(position.level,position.solo,position.seed,index);
  const choice=position.moves[index*2];
  const feedback=revealed(position) && typeof choice==='number' ? Object.freeze({choice,correct,explanation}) : null;
  return frozen({ ...roundView(position), game:'quiz', index, total:QUIZ_LENGTH, question, feedback });
}

/** @param {unknown} value @returns {QuizPosition|null} */
export function restoreQuiz(value) {
  return restoreRound(value,'quiz',QUIZ_LENGTH,init,stepQuiz);
}
