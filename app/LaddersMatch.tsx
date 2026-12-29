import { roomName } from "../lib/online";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Trophy, WifiOff } from "lucide-react";
import type { LaddersPosition } from "../lib/ladders.js";
import { seatName } from "../lib/seats.js";
import { cue } from "../lib/sounds";
import type { PackControls } from "./PackControls";
import { StrategyTitle, TurnNotice } from "./Strategy";
import { Confetti } from "./Match";
import { Runner, runners } from "./LadderPieces";
import { LaddersBoard, moveTime, TOSS_TIME } from "./LaddersBoard";

type Props = PackControls<"ladders"> & { view:LaddersPosition };
type Frame = { position:LaddersPosition; animate:boolean };

// Only animate a single new roll. Resuming a saved game or catching up on
// multiple online turns jumps straight to the authoritative board.
function usePlayback(view:LaddersPosition) {
  const [frame,setFrame] = useState<Frame>({position:view,animate:false});
  const before = frame.position.moves.length;
  if (before !== view.moves.length) {
    setFrame({ position:view, animate:view.moves.length===before+1 &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches });
  }
  const previous = useRef(before);
  useEffect(()=>{
    const { position,animate } = frame;
    const { last,winner,moves } = position;
    if (!last) return;
    if (previous.current!==moves.length) {
      previous.current=moves.length;
      cue(!animate && winner ? "win" : "chip");
    }
    if (!animate) return;
    const timer = window.setTimeout(()=>{
      cue(winner ? "win" : "pop", last.reason==="ladder" ? 1.17 : last.reason==="snake" ? .88 : 1);
      setFrame(current=>current===frame ? {position,animate:false} : current);
    },TOSS_TIME+moveTime(last));
    return ()=>window.clearTimeout(timer);
  },[frame]);
  return frame;
}

const PIPS = [[], [4], [0,8], [0,4,8], [0,2,6,8], [0,2,4,6,8], [0,2,3,5,6,8]];
function Die({ die, animate }: { die:number; animate:boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 80 84" className={"ladders-die"+(animate?" toss":"")}>
    <rect x="3" y="9" width="74" height="72" rx="17" fill="#cec5eb" stroke="#201f2f" strokeWidth="4"/>
    <rect x="3" y="3" width="74" height="72" rx="17" fill="#fffefa" stroke="#201f2f" strokeWidth="4"/>
    {PIPS[die].map(i=><circle key={i} cx={18+22*(i%3)} cy={17+22*Math.floor(i/3)}
      r={die===1 ? 11 : 7} fill={die===1 ? "#f55445" : "#201f2f"}/>)}
  </svg>;
}

function describe(view:LaddersPosition, names:string[], motion:boolean, pending:boolean) {
  const { turn,last,squares,winner } = view;
  if (pending) return "Rolling the die…";
  if (!last) return "Land exactly on 100 to win.";
  const name=names[last.seat-1];
  if (motion) return name+" rolled "+last.die+".";
  if (winner) return "Right on 100!";
  if (last.reason==="ladder") return name+" climbed from "+last.landing+" to "+last.to+".";
  if (last.reason==="snake") return name+" slid from "+last.landing+" to "+last.to+".";
  if (last.reason==="overshoot") return name+" rolled too high and stayed on "+last.to+".";
  if (squares[turn-1]>=94) return "Roll a "+(100-squares[turn-1])+" to finish.";
  return name+" rolled "+last.die+" and landed on "+last.to+".";
}

export function LaddersMatch(props:Props) {
  const { view,play,active,closed,solo,won,title,room,round,botSeats,scores,message,offline,pending,tools } = props;
  const { position,animate } = usePlayback(view);
  const { last,squares,moves } = view;
  const moving = animate && !closed;
  const turn = moving && last ? last.seat : view.turn;
  const finished = !!view.winner && !moving;
  const enabled = active && !moving;
  const you = room?.seat ?? (solo ? 1 : 0);
  const names = squares.map((_,i)=>room && !botSeats.includes(i+1) ? roomName(room,i+1,true,"Player "+(i+1)) : seatName(i+1,you,botSeats));
  const dice = useRef<HTMLButtonElement>(null);
  const caption = moving ? turn===you ? "Your roll" : names[turn-1]+"’s roll" : title;
  const detail = message || describe(view,names,moving,pending);
  const action = pending ? "Rolling…" : moving ? "Moving…" : enabled ? "Roll die" :
    botSeats.includes(turn) ? "Rolling…" : "Waiting…";

  useEffect(()=>{
    if (!enabled) return;
    const key = (event:KeyboardEvent)=>{
      if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey ||
          !["Enter"," "].includes(event.key) || document.querySelector("dialog[open]")) return;
      if (document.activeElement!==document.body && document.activeElement!==dice.current) return;
      event.preventDefault();
      if (!event.repeat) dice.current?.click();
    };
    document.addEventListener("keydown",key);
    return ()=>document.removeEventListener("keydown",key);
  },[enabled]);

  return <main className="strategy ladders-match">
    <StrategyTitle game="ladders" code={room?.code} round={round} solo={solo}/>
    <div className="strategy-stage">
      <LaddersBoard view={moving ? position : view} animate={moving}/>
      {finished && won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <section className="ladders-seats" aria-label="Players">
        {names.map((name,i)=>{
          const { animal,pale }=runners[i];
          const at=moving && i+1===turn && last ? last.from : squares[i];
          const wins=scores[i]-Number(moving && view.winner===i+1);
          return <div key={i} className="ladders-player" aria-current={!closed && i+1===turn || undefined}
              style={{"--highlight":pale} as CSSProperties}>
            <Runner seat={i+1}/>
            <strong>{name}<span className="sr-only">, {animal}</span></strong>
            {room && !closed && !room.online[i] && <WifiOff className="away" size={16} aria-label="Disconnected"/>}
            {!!wins && <span className="won"><Trophy size={14} fill="#ffe077"/>{wins}
              <span className="sr-only">{wins===1 ? " win" : " wins"}</span></span>}
            <b>{at ? <><span className="sr-only">Square </span>{at}</> : "Start"}</b>
          </div>;
        })}
      </section>
      <TurnNotice title={caption} detail={detail} win={finished && won} offline={offline}/>
      {!finished && !closed &&
        <button className="ladders-roll" ref={dice} aria-label="Roll die"
          disabled={!enabled} onClick={()=>play("roll")}>
          <Die key={moves.length} die={last?.die ?? 5} animate={animate}/>
          <strong>{action}</strong>
        </button>}
      <div className="strategy-tools" style={moving && view.winner ? {visibility:"hidden"} : undefined}>{tools}</div>
    </div>
  </main>;
}
