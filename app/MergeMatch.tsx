import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Play, Star, Trophy, Zap } from "lucide-react";
import { MERGE_CHARGE, MERGE_LIMIT, mergeBonus, mergeTilt, type MergeRun, type MergeTarget } from "../lib/merge.js";
import type { MergeRoom } from "../lib/online";
import { cue } from "../lib/sounds";
import { Confetti } from "./Match";
import type { RaceControls } from "./PackControls";
import { useRaceSession } from "./RallySession";
import { StrategyTitle, TurnNotice } from "./Strategy";

const directions = ["up", "right", "down", "left"];
const icons = [ChevronUp, ChevronRight, ChevronDown, ChevronLeft];
const keys: Record<string,number> = {
  arrowup:0, w:0, arrowright:1, d:1, arrowdown:2, s:2, arrowleft:3, a:3,
};

function location(to: number, from = to) {
  return {
    "--x": to % 4, "--y": to >> 2,
    "--dx": from % 4 - to % 4, "--dy": (from >> 2) - (to >> 2),
  } as CSSProperties;
}

type Transition = { prev: MergeRun | null; next: MergeRun };

function Tiles({ run }: { run: MergeRun }) {
  const [frame,setFrame] = useState<Transition>({ prev:null, next:run });
  if (frame.next.ticks !== run.ticks) {
    setFrame({ prev:run.ticks === frame.next.ticks+1 ? frame.next : null, next:run });
  }
  // Use the engine's paths to slide both contributors into a pair before
  // revealing its new value. A skipped spectator frame snaps into place.
  const prev = frame.prev;
  const slide = prev && mergeTilt(prev.tiles, Number(run.recent.at(-1)));
  const boosted = !!prev && run.next > prev.next;
  const gain = prev ? run.score - prev.score : 0;
  return <div className="merge-grid" aria-hidden="true">
    {run.tiles.map((_,index) => <div key={index} className="merge-well" style={location(index)}/>)}
    <div className={slide ? "merge-draw fresh" : "merge-draw"} key={run.ticks}>
      {run.tiles.map((value,index) => {
        const added = slide && !slide.board[index];
        const joined = slide && slide.slides.some(item=>item.to===index && item.joined);
        const action = added ? " drop" : joined || boosted ? " fuse" : "";
        return value > 0 && <div className={"merge-tile" + action} data-cell={index} data-value={value}
          key={index} style={location(index)}>{value}</div>;
      })}
    </div>
    {slide && <div className="merge-motion" key={"move"+run.ticks}>
      {slide.slides.map(({ from,to,value }) =>
        <div className="merge-tile" key={from} style={location(to,from)} data-value={value}>{value}</div>)}
      {(boosted || gain > 0) && <span className={"merge-pop" + (boosted ? " boost" : "")}>
        {boosted ? "Double tiles!" : "+" + gain}
      </span>}
    </div>}
  </div>;
}

function describeBoard(run: MergeRun) {
  return run.tiles.map((value, i) => (i%4 ? "" : "Row " + ((i>>2) + 1) + ". ") +
    (value || "empty") + (i%4===3 ? ". " : ", ")).join("");
}

function Board({ run, active, move, pass, seat, begin }: {
  run: MergeRun; active: boolean; move: (direction:number)=>void;
  pass:boolean; seat:number; begin:()=>void;
}) {
  const gesture = useRef<{id:number, x:number, y:number} | null>(null);
  function press(e: PointerEvent<HTMLDivElement>) {
    if (!active || pass || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { id:e.pointerId, x:e.clientX, y:e.clientY };
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || e.pointerId!==start.id) return;
    gesture.current = null;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx),Math.abs(dy)) < Math.max(16,e.currentTarget.clientWidth*.052)) return;
    move(Math.abs(dx)>Math.abs(dy) ? dx>0 ? 1 : 3 : dy>0 ? 2 : 0);
  }
  return <div className="merge-frame" data-ticks={run.ticks} data-score={run.score} data-next={run.next}
    data-chain={run.chain} data-charge={run.charge}
    onPointerDown={press} onPointerUp={release} onPointerCancel={()=>{ gesture.current=null; }}
    onLostPointerCapture={()=>{ gesture.current=null; }}>
    <Tiles run={run}/>
    <span className="sr-only" aria-live="polite" aria-atomic="true">
      {describeBoard(run)}Score {run.score}. {run.charge} of {MERGE_CHARGE} charges.
    </span>
    {pass && <div className="merge-pass">
      <button className="pill dark" disabled={!active} onClick={begin}>
        <Play fill="currentColor" size={17}/>Start as Player {seat}
      </button>
    </div>}
  </div>;
}

function Power({ run }: { run: MergeRun }) {
  return <div className="merge-power">
    <div>Next <b className="merge-drop" data-value={run.next}>{run.next}</b></div>
    <div className="merge-meter" role="img" aria-label={run.charge+" of "+MERGE_CHARGE+" charges to double the board"}>
      <Zap fill="#ffda65"/>
      {Array.from({length:MERGE_CHARGE},(_,i)=><span key={i} className={i<run.charge?"lit":""}/>)}
    </div>
    <div>Combo <b className={"merge-combo" + (run.chain>1 ? " live" : "")}>×{run.chain || 1}</b></div>
  </div>;
}

export { Board as MergeBoard };

export function MergeMatch(props: RaceControls & { room:MergeRoom | null; target:MergeTarget }) {
  const { room,target } = props;
  const session = useRaceSession({ game:"merge",target },props);
  const { run,other,seat,key,solo,won,done,closed,active,watching } = session;
  const [passed,setPassed] = useState("");
  const [blocked,setBlocked] = useState<number | null>(null);
  const pass = session.handoff && passed !== key;
  const shown = watching ? other : run;
  const remaining = MERGE_LIMIT - shown.ticks;
  useEffect(() => {
    if (blocked === null) return;
    const timer = window.setTimeout(()=>setBlocked(null),1050);
    return ()=>window.clearTimeout(timer);
  },[blocked]);

  function move(direction:number) {
    if (!active || pass) return;
    if (!mergeTilt(run.tiles,direction)) {
      setBlocked(direction);
      return;
    }
    setBlocked(null);
    session.input(direction);
  }
  const onKey = useEffectEvent((e:KeyboardEvent) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (pass && e.key === " " && !(e.target instanceof Element && e.target.closest("button"))) {
      e.preventDefault();
      if (!e.repeat) setPassed(key);
      return;
    }
    const direction = keys[e.key.toLowerCase()];
    if (direction === undefined) return;
    e.preventDefault();
    if (!e.repeat) move(direction);
  });
  useEffect(() => {
    const press = (event:KeyboardEvent) => onKey(event);
    window.addEventListener("keydown",press);
    return () => window.removeEventListener("keydown",press);
  },[]);

  const previous = useRef({ key, ticks:run.ticks, won });
  useEffect(() => {
    const last = previous.current;
    if (!closed && won && !last.won) cue("win");
    else if (!closed && key===last.key && run.ticks>last.ticks) {
      cue(run.chain ? "pop" : "chip",run.chain ? 1+run.chain*.077 : .95);
    }
    previous.current = { key, ticks:run.ticks, won };
  },[closed,key,run.chain,run.ticks,won]);

  const title = session.title && (!session.handoff || pass) ? session.title :
    done ? won ? "Target reached!" : "Out of moves" : !solo ? "Player "+seat+"’s run" :
    run.charge === MERGE_CHARGE - 1 ? "Almost charged!" : run.chain>1 ? "Great combo!" : "Match the tiles";
  const hint = window.matchMedia("(pointer: coarse)").matches ?
    "Swipe matching tiles together." : "Swipe or use the arrow keys to merge.";
  const detail = session.spectating ?
    "Friend’s run · "+remaining+(remaining===1 ? " move left." : " moves left.") :
    session.detail && (!session.handoff || pass) ? session.detail :
    done ? won ? "+" + mergeBonus(target,run.ticks) + " target bonus in " + run.ticks + " moves." :
    "Highest tile " + Math.max(...run.tiles) + " in " + run.ticks + " moves." :
    blocked !== null ? "Can’t slide "+directions[blocked]+". Try another way." :
    !solo ? remaining + (remaining===1 ? " move" : " moves") + " left to reach " + target + "." :
    !run.ticks ? hint :
    run.charge === MERGE_CHARGE - 1 ? "One more charge doubles every tile." :
    run.charge || run.chain ? "Keep merging to charge up." : "Slide matching tiles together.";
  return <main className="strategy arcade merge-match">
    <StrategyTitle game="merge" code={room?.code} solo={solo} round={session.round} setting={"Goal "+target}/>
    <div className="strategy-stage">
      <Board key={watching ? key+".guest" : key} run={shown} active={active} move={move}
        pass={pass} seat={seat} begin={()=>setPassed(key)}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={title} detail={detail} win={won} offline={session.offline}/>
      {solo ? <div className="arcade-stats">
        <div><span><Star fill="#ffda65"/>Score</span><b>{run.score}</b></div>
        <div><span><Trophy fill="#ffda65"/>Best</span><b>{Math.max(session.best ?? 0,run.score)}</b></div>
      </div> : session.scoreboard}
      {!closed && !done && <Power run={shown}/>}
      {!closed && !run.over && <div className="merge-pad" role="group" aria-label="Move tiles">
        {[3,0,2,1].map(dir=>{
          const Icon=icons[dir];
          return <button key={dir} className="light" aria-label={"Slide "+directions[dir]}
            disabled={!active || pass} onClick={()=>move(dir)}><Icon/></button>;
        })}
      </div>}
      <div className="strategy-tools">{session.toolbar}</div>
    </div>
    {session.dialog}
  </main>;
}
