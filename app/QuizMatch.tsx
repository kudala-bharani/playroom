import { ArrowRight, Check, X } from "lucide-react";
import type { QuizView } from "../lib/quiz.js";
import { DuelScores, playerName } from "./Arcade";
import { Confetti } from "./Match";
import type { PackControls } from "./PackControls";
import { QuizBoard } from "./QuizBoard";
import { BrainScore, levelName, useBrainKeys } from "./QuizControls";
import { StrategyTitle, TurnNotice, useMoveSound } from "./Strategy";
import { useRecord } from "./useRecord";

export function QuizMatch({view, room, round, solo, active, done, closed, won, message, title,
  offline, scores, tools, play}: PackControls<"quiz"> & {view:QuizView}) {
  const {level, points, turn, question, feedback, total} = view;
  const best = useRecord("playroom.quiz.best."+level,solo && done ? points[0] : null);
  const correct = feedback !== null && feedback.choice===feedback.correct;
  const heading = !solo ? title : done ? (points[0]===total ? "Perfect round!" : "Round complete") :
    feedback ? (correct ? "Correct!" : "Not quite") : "Pick an answer";
  useMoveSound(Math.ceil(view.moves.length/2),won,correct);
  useBrainKeys(active, key=>{
    if (feedback && key==="Enter") play("next");
    else if (!feedback && /^[1-4]$/.test(key)) play(Number(key)-1);
    else if (!feedback && (question.kind==="odd" || question.kind==="order") && /^[a-d]$/i.test(key))
      play(question.choices.indexOf(key.toUpperCase()));
    else return false;
    return true;
  });

  return <main className="strategy arcade word-match brain-match quiz-match">
    <StrategyTitle game={view.game} code={room?.code} round={round} solo={solo} setting={levelName(level)}/>
    <div className="strategy-stage">
      <QuizBoard view={view} key={view.index}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={heading} detail={message} win={won} offline={offline}/>
      {solo ? <BrainScore value={points[0]} max={total} best={best}/> :
        <DuelScores points={points} room={room} scores={scores} active={done||closed ? undefined : turn}/>}
      <div role="group" aria-label="Answer choices" className="quiz-choices">
        {question.choices.map((answer,i)=>{
          const state = feedback?.correct===i ? "correct" : feedback?.choice===i ? "wrong" : undefined;
          return <button key={i} className="brain-key" data-state={state}
            aria-label={answer+(state==="correct"?", correct":state==="wrong"?", incorrect":"")}
            disabled={!active||!!feedback} onClick={()=>play(i)}>
            <small aria-hidden>{state==="correct" ? <Check/> : state==="wrong" ? <X/> : i+1}</small>
            {answer}
          </button>;
        })}
      </div>
      {feedback && <div className="quiz-answer" role="status">
        <p>{!solo && <span className="quiz-by">{playerName(3-turn,room)} +{Number(correct)}</span>}{feedback.explanation}</p>
        {!done && !closed && <button className="pill dark brain-next" disabled={!active} onClick={()=>play("next")}>
          Next question<ArrowRight/>
        </button>}
      </div>}
      <div className="strategy-tools">{tools}</div>
    </div>
  </main>;
}
