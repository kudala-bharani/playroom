import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Flag, Heart, Pause, Play, Star, Trophy } from "lucide-react";
import { rallyMs, rallyRow, rallyTick, RALLY_LIVES, RALLY_ROWS, RALLY_STEPS, type RallyRun, type RallySpeed } from "../lib/rally.js";
import type { RallyRoom } from "../lib/online";
import { cue } from "../lib/sounds";
import { Confetti } from "./Match";
import { StrategyTitle, TurnNotice } from "./Strategy";
import { useRaceSession } from "./RallySession";
import { makeRallyScene } from "./RallyScene";
import type { RaceControls } from "./PackControls";

const lanes = ["left","middle","right"];

// The last 64 lane samples travel in the live state. After finishing first,
// replay the other driver's movement between room updates instead of jumping.
function useSpectator(live: RallyRun, watching: boolean) {
  const [observed, setObserved] = useState(live);
  const gap = live.ticks - observed.ticks;
  const replay = watching && gap > 0 && gap <= live.recent.length;
  const run = replay ? observed : live;
  const interval = replay ? Math.max(20,Math.min(rallyMs(run), 520 / Math.max(6,gap))) : rallyMs(run);
  useEffect(() => {
    if (!watching || !gap) return;
    const next = replay && rallyTick(observed, Number(live.recent.at(-gap)));
    const timer = window.setTimeout(() => setObserved(next || live),next ? interval : 0);
    return () => window.clearTimeout(timer);
  },[watching,live,observed,interval,replay,gap]);
  return { run,interval };
}

function Road({ live, ready, driving, watching, label, start, steer }: {
  live:RallyRun; ready:boolean; driving:boolean; watching:boolean; label:string;
  start:()=>void; steer:(direction:number)=>void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { run,interval } = useSpectator(live,watching);
  const player = useRef(run.lane);
  const scene = useRef<ReturnType<typeof makeRallyScene> | null>(null);
  const moving = (driving || watching) && !run.over;
  const gesture = useRef<{id:number, x:number, y:number, moved:boolean, first:boolean} | null>(null);
  const row = Math.floor(run.ticks/RALLY_STEPS);
  const next = row < RALLY_ROWS && !run.over ? rallyRow(run.seed,row) : null;
  const description = "Car in " + lanes[run.lane] + " lane. " + (next ?
    "Next star " + lanes[next.star] + ". Traffic " + next.traffic.map(i=>lanes[i]).join(" and ") + "." :
    run.won ? "Finish." : "Run over.");
  const current = useEffectEvent(() => run);
  // Rendering advances between fixed simulation steps. A slow device never
  // skips an input or rushes through a collision to catch up to wall time.
  useLayoutEffect(() => {
    const target = canvas.current;
    const pen = target?.getContext("2d");
    if (!target || !pen) return;
    const draw = scene.current ??= makeRallyScene(run.seed);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = player.current;
    const startAt = performance.now();
    const sample = current();
    let frame = 0;
    function paint(now: number) {
      const elapsed = Math.max(0,now-startAt);
      const f = moving ? Math.min(1,elapsed/interval) : 0;
      const t = reduce || !moving ? 1 : Math.min(1,elapsed / Math.min(interval,80));
      const lane = from+(sample.lane-from)*t*(2-t);
      player.current = lane;
      pen!.setTransform(target!.width/640,0,0,target!.height/640,0,0);
      draw(pen!,sample,f,lane,(sample.lane-lane),reduce);
      if (moving && f < 1 && !reduce) frame = requestAnimationFrame(paint);
    }
    function resize() {
      const side = Math.min(1440,Math.ceil(target!.clientWidth*Math.min(window.devicePixelRatio || 1,3)));
      if (side && side !== target!.width) target!.width = target!.height = side;
      cancelAnimationFrame(frame);
      paint(performance.now());
    }
    resize();
    if (!moving) window.addEventListener("resize",resize);
    return () => {
      window.removeEventListener("resize",resize);
      cancelAnimationFrame(frame);
    };
  },[run.seed,run.ticks,run.lane,moving,interval]);

  function press(e: PointerEvent<HTMLDivElement>) {
    if ((!driving && !ready) || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,first:ready };
    if (ready) start();
  }
  function swipe(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX-g.x;
    const threshold = Math.max(24,e.currentTarget.clientWidth*.126);
    if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(e.clientY-g.y)) {
      const count = Math.min(2,Math.floor(Math.abs(dx)/threshold));
      steer(Math.sign(dx)*count);
      g.x += Math.sign(dx)*threshold*count;
      g.y = e.clientY;
      g.moved = true;
    }
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    swipe(e);
    if (!g.first && !g.moved && Math.abs(e.clientY-g.y)<24) {
      const rect = e.currentTarget.getBoundingClientRect();
      steer(e.clientX - rect.left < rect.width/2 ? -1 : 1);
    }
    gesture.current = null;
  }
  return <div className={"rally-frame" + (ready ? " ready" : "")}
    data-ticks={run.ticks} data-lane={run.lane} data-hearts={run.lives} data-score={run.score}
    data-driving={driving} data-watch={watching}
    onPointerDown={press} onPointerMove={swipe} onPointerUp={release}
    onPointerCancel={()=>{ gesture.current=null; }} onLostPointerCapture={()=>{ gesture.current=null; }}>
    <canvas ref={canvas} width={640} height={640} role="img" aria-label={description}/>
    <div className="rally-hud">
      <div className="rally-hearts" role="img" aria-label={run.lives+" of 3 hearts"}>
        {Array.from({length:RALLY_LIVES},(_,i)=><Heart key={i} fill={i<run.lives?"#ff6957":"#dbd8e3"}/>)}
      </div>
      <div className="rally-stars" aria-label={run.stars+" stars"}><Star fill="#ffdb54"/>{run.stars}
        {run.streak>1 && <span>×{run.streak}</span>}</div>
    </div>
    <div className="rally-flag">
      <Flag fill="#ffdb54"/><span>{row} / {RALLY_ROWS}</span>
    </div>
    {label && <div className={"rally-caption" + (watching ? " spectator" : "")}>{label}</div>}
    <span className="sr-only" aria-live="polite">{driving && next ?
      "Row " + (row+1) + ". Star " + lanes[next.star] + ". Traffic " + next.traffic.map(i=>lanes[i]).join(" and ") + "." : ""}</span>
  </div>;
}

export function RallyMatch(props: RaceControls & { room:RallyRoom | null, speed:RallySpeed }) {
  const { room,speed } = props;
  const session = useRaceSession({ game:"rally",speed }, props);
  const { run,other,key,seat,won,solo,closed,done,active,handoff,watching } = session;
  const [driver,setDriver] = useState("");
  const targetLane = useRef(run.lane);
  const driving = driver === key && active;
  const ready = active && !driving;
  const interval = rallyMs(run);
  if (driver && !driving) setDriver("");

  function start() {
    if (!ready) return;
    targetLane.current = run.lane;
    setDriver(key);
  }
  function steer(delta:number) {
    if (!active || (handoff && !driving)) return;
    if (!driving) start();
    targetLane.current = Math.max(0,Math.min(2,targetLane.current+delta));
  }
  function toggle() {
    if (driving) setDriver("");
    else start();
  }
  const tick = useEffectEvent(() => {
    if (!driving || document.hidden) { setDriver(""); return; }
    session.input(run.lane + Math.sign(targetLane.current-run.lane));
  });
  useEffect(() => {
    if (!driving) return;
    const timer = window.setTimeout(tick, interval);
    return () => window.clearTimeout(timer);
  },[driving,interval,run.ticks]);

  const onKey = useEffectEvent((e:KeyboardEvent) => {
    if (session.paused || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const key = e.key.toLowerCase();
    const delta = key==="arrowleft" || key==="a" ? -1 : key==="arrowright" || key==="d" ? 1 : 0;
    if (delta && active) {
      e.preventDefault();
      if (!e.repeat) steer(delta);
    } else if (key===" " || key==="p" || (key==="escape" && driving)) {
      if (key===" " && e.target instanceof Element && e.target.closest("button:not(.rally-toggle,.rally-steer)")) return;
      e.preventDefault();
      if (!e.repeat) toggle();
    }
  });
  useEffect(() => {
    const press = (event:KeyboardEvent) => onKey(event);
    const pause = () => setDriver("");
    const hidden = () => { if (document.hidden) pause(); };
    window.addEventListener("keydown",press);
    window.addEventListener("blur",pause);
    window.addEventListener("pagehide",pause);
    document.addEventListener("visibilitychange",hidden);
    return () => {
      window.removeEventListener("keydown",press);
      window.removeEventListener("blur",pause);
      window.removeEventListener("pagehide",pause);
      document.removeEventListener("visibilitychange",hidden);
    };
  },[]);

  const previous = useRef({ key,stars:run.stars,lives:run.lives,won });
  useEffect(() => {
    const last = previous.current;
    if (!closed && won && !last.won) cue("win");
    else if (!closed && key===last.key) {
      if (run.stars>last.stars) cue("pop",1.02+run.streak*.11);
      else if (run.lives<last.lives) cue("chip",.65);
    }
    previous.current = { key,stars:run.stars,lives:run.lives,won };
  },[closed,key,run.stars,run.lives,run.streak,won]);

  const title = session.title && !(handoff && driving) ? session.title :
    done ? won ? "Finish line!" : "Out of hearts" : driving ? solo ? "On the road" : "Player " + seat + "’s run" :
    run.ticks ? "Paused" : "Ready to race?";
  const detail = session.detail && !(handoff && driving) ? session.detail :
    done ? run.stars + " stars in " + Math.floor(run.ticks/RALLY_STEPS) + " rows." :
    other.over ? run.score > other.score ? "You’re in the lead!" : "Score " + (other.score + 5) + " to win." :
    ready && run.ticks ? "Resume when you’re ready." :
    driving ? "Collect stars and dodge traffic." : "Tap either side, swipe or use A and D.";
  const label = closed || done ? "" : watching ? "Friend’s run" : !ready ? "" :
    run.ticks ? "Paused" : handoff ? "Player " + seat : "Tap to start";
  return <main className="strategy arcade rally-match">
    <StrategyTitle game="rally" code={room?.code} solo={solo} round={session.round} setting={speed}/>
    <div className="strategy-stage">
      <Road key={watching ? key+".guest" : key} live={watching ? other : run} ready={ready}
        driving={driving} watching={watching} label={label} start={start} steer={steer}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={title} detail={detail} win={won} offline={session.offline}/>
      {solo ? <div className="arcade-stats">
        <div><span><Star fill="#ffda65"/>Score</span><b>{run.score}</b></div>
        <div><span><Trophy fill="#ffda65"/>Best</span><b>{Math.max(session.best ?? 0,run.score)}</b></div>
      </div> : session.scoreboard}
      {!run.over && !closed && <div className="rally-pad" role="group" aria-label="Steering">
        {[-1,1].map(n=><button key={n} className="rally-steer light" disabled={!active || (handoff && !driving)}
          aria-label={n<0?"Steer left":"Steer right"}
          onPointerDown={e=>{if(e.button===0)steer(n);}} onClick={e=>{if(!e.detail)steer(n);}}>
          {n<0 ? <><ChevronLeft/>Left</> : <>Right<ChevronRight/></>}
        </button>)}
      </div>}
      <div className="strategy-tools">
        {!run.over && !closed && <button className="pill dark replay rally-toggle" onClick={toggle} disabled={!active}>
          {driving ? <><Pause size={17} fill="currentColor"/>Pause</> :
            <><Play size={17} fill="currentColor"/>{run.ticks ? "Resume" : "Start"}</>}
        </button>}
        {session.toolbar}
      </div>
    </div>
    {session.dialog}
  </main>;
}
