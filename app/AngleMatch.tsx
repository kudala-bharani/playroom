import { useEffect, useState } from "react";
import { ArrowRight, Check, Delete } from "lucide-react";
import { ANGLES_PER_SEAT, type AngleView } from "../lib/angle.js";
import { readSession, writeSession } from "../lib/local";
import { AngleDial } from "./AngleDial";
import { DuelScores, playerName } from "./Arcade";
import { Confetti } from "./Match";
import type { PackControls } from "./PackControls";
import { BrainScore, levelName, useBrainKeys } from "./QuizControls";
import { StrategyTitle, TurnNotice, useMoveSound } from "./Strategy";
import { useRecord } from "./useRecord";

type Props = PackControls<"angle"> & {view:AngleView};
const keys = ["1","2","3","4","5","6","7","8","9","Backspace","0","Enter"];

function readDraft(token:string) {
  try {
    const data = JSON.parse(readSession("angle.draft") || "null");
    if (data?.token === token && typeof data.guess === "string" && /^\d{1,3}$/.test(data.guess)) return data.guess as string;
  } catch {}
  return "";
}

function Estimates({view,by}:{view:AngleView; by:string}) {
  const feedback = view.feedback!;
  const error = Math.abs(feedback.guess-feedback.actual);
  return <div className="angle-reveal" key={view.index}>
    <div className="angle-readings">
      <div><small>Actual</small><b>{feedback.actual}°</b></div>
      <div><small>{by}</small><b>{feedback.guess}°</b></div>
      <div><small>Points</small><b>+{feedback.earned}</b></div>
    </div>
    <strong>{error===0 ? "Right on target!" : (error<=5 ? "Only " : "")+error+"° off"}</strong>
  </div>;
}

function EstimateInput({active, play, token, max, editing}: {
  token:string; active:boolean; max:number; play:Props["play"]; editing:Props["editing"];
}) {
  const [guess, setGuess] = useState(()=>readDraft(token));
  const invalid = Number(guess)>max;
  const ready = !!guess && !invalid;
  useEffect(()=>{
    editing(!!guess);
    writeSession("angle.draft",guess ? JSON.stringify({token,guess}) : undefined);
  },[editing,token,guess]);

  function enter(key:string) {
    if (!active) return false;
    if (key==="Backspace" || key==="Delete") setGuess(guess.slice(0,-1));
    else if (key==="Enter") {
      if (ready) play(Number(guess));
    } else if (/^\d$/.test(key)) {
      setGuess(invalid||guess.length===3||guess==="0" ? key : guess+key);
    } else return false;
    return true;
  }
  useBrainKeys(active,enter);

  return <div className="angle-input">
    <div className="angle-field" data-invalid={invalid||undefined}>
      <span>{invalid ? "Use 0–"+max+"°" : "Shaded angle"}</span>
      <output aria-label="Angle estimate">{guess || "?"}°</output>
    </div>
    <div className="angle-keys" role="group" aria-label="Degree keypad">
      {keys.map(key=>{
        const back = key==="Backspace", send = key==="Enter";
        return <button key={key} className="brain-key" data-send={send || undefined}
          aria-label={back ? "Backspace" : send ? "Submit estimate" : key}
          disabled={!active || (back && !guess) || (send && !ready)}
          onClick={event=>{
            if (event.detail) event.currentTarget.blur();
            enter(key);
          }}>
          {back ? <Delete/> : send ? <><Check/>Go</> : key}
        </button>;
      })}
    </div>
  </div>;
}

export function AngleMatch({view, room, round, solo, id, active, editing, done, closed, won,
  message, title, offline, scores, tools, play}:Props) {
  const {level, points, turn, feedback, index, total} = view;
  const max = level==="hard" ? 360 : 180;
  const perfect = ANGLES_PER_SEAT*100;
  const best = useRecord("playroom.angle.best."+level, solo && done ? points[0] : null);
  const heading = !solo ? title : done ? (points[0]===perfect ? "Perfect round!" : "Round complete") :
    feedback ? feedback.earned===100 ? "Spot on!" : "Angle revealed" : "Guess the angle";
  const detail = "Angle "+(index+1)+" of "+total+(feedback ? "" : level==="easy" ? " · In steps of 10°" : " · 0–"+max+"°");
  useMoveSound(view.history.length,won,(feedback?.earned||0)>=80);
  useEffect(()=>{
    if (feedback) {
      editing(false);
      writeSession("angle.draft");
    }
  },[feedback,editing]);
  useBrainKeys(active && !!feedback, key=>{
    if (key!=="Enter") return false;
    play("next");
    return true;
  });

  return <main className="strategy arcade word-match brain-match angle-match">
    <StrategyTitle game={view.game} code={room?.code} round={round} solo={solo} setting={levelName(level)}/>
    <div className="strategy-stage">
      <AngleDial view={view}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={heading} detail={message || detail} win={won} offline={offline}/>
      {solo ? <BrainScore value={points[0]} max={perfect} best={best}/> :
        <DuelScores points={points} room={room} scores={scores} active={done||closed ? undefined : turn}/>}
      {feedback ? <Estimates view={view} by={solo?"Guess":playerName(3-turn,room)}/> :
        <EstimateInput key={index} active={active} token={id+"."+index} editing={editing} max={max} play={play}/>}
      {feedback && !done && !closed &&
        <button className="pill dark brain-next" disabled={!active} onClick={()=>play("next")}>Next angle<ArrowRight/></button>}
      <div className="strategy-tools">{tools}</div>
    </div>
  </main>;
}
