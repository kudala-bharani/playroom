import { useRecord } from "./useRecord";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Apple, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CircleHelp, Pause, Play, RotateCcw, Trophy } from "lucide-react";
import type { LocalSnake } from "../lib/arcadeLocal";
import type { SnakeRoom } from "../lib/online";
import { tickMs, type SnakeSeat, type Direction } from "../lib/snake.js";
import { cue } from "../lib/sounds";
import { Confetti } from "./Match";
import { ResultAction, StrategyTitle, TurnNotice } from "./Strategy";
import { DuelScores, playerName, roomStatus, type ArcadeActions } from "./Arcade";
import { SnakeBoard } from "./SnakeBoard";
import { useSnakeRun } from "./useSnakeRun";

const keys: Record<string, Direction> = {
  arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3,
};
const arrows = [ArrowUp, ArrowRight, ArrowDown, ArrowLeft];

type Props = ArcadeActions & {
  local: LocalSnake | null;
  room: SnakeRoom | null;
  tick: (seat: SnakeSeat, clock: number, dir: Direction) => void;
  send: (command: string) => Promise<void>;
};

export function SnakeMatch({ local, room, tick, send, ...actions }: Props) {
  const { position, round, scores } = room ?? local!;
  const { runs, speed, winner, draw } = position;
  const solo = local?.mode === "solo";
  const seat = room?.seat ?? (solo ? 1 : position.turn);
  const other = runs[2 - seat];
  const [active, setActive] = useState<SnakeSeat | null>(null);
  const queue = useRef<Direction[]>([]);
  const { closed, offline, message } = roomStatus(room, actions);
  const { run, advance, backlog } = useSnakeRun(runs[seat-1], room, active === seat, send,
    actions.pending || actions.reconnecting, actions.error, closed);
  const best = useRecord("playroom.snake.best." + speed, solo && run.over ? run.score : null);
  const finished = solo ? run.over : !!winner || draw;
  const watching = !!room && run.over && !other.over && other.ticks > 0 && !closed;
  const blocked = closed || run.over || actions.obscured || actions.reconnecting || !!actions.error || backlog >= 64;
  const running = !blocked && active === seat;
  const ready = !blocked && !running;
  const pace = tickMs(run);
  const won = solo ? run.won : !!winner && (!room || winner === seat);
  // A modal, a disconnect or a handoff always requires a fresh start gesture.
  if (active && !running) setActive(null);

  function start() {
    if (!ready) return;
    queue.current = [];
    setActive(seat);
  }

  function steer(dir: Direction) {
    if (blocked) return;
    const prev = running ? queue.current.at(-1) ?? run.dir : run.dir;
    if (Math.abs(prev - dir) === 2) return;
    if (!running) start();
    if (prev !== dir && queue.current.length < 2) queue.current.push(dir);
  }

  function toggle() {
    if (running) setActive(null);
    else start();
  }

  // The clock depends on this player's ticks, never the other player's
  // polling updates. Inputs buffer two legal turns between adjacent ticks.
  const step = useEffectEvent(() => {
    if (!running || document.hidden) { setActive(null); return; }
    const dir = queue.current.shift() ?? run.dir;
    const safe = Math.abs(run.dir - dir) === 2 ? run.dir : dir;
    if (room) advance(safe);
    else tick(seat, run.ticks, safe);
  });
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => step(), pace);
    return () => window.clearTimeout(id);
  }, [running, run.ticks, pace]);

  const key = useEffectEvent((e: KeyboardEvent) => {
    if (actions.obscured || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
    if (e.key === " " || e.key === "Escape" && running) {
      if (e.key === " " && e.target instanceof Element && e.target.closest("button:not(.snake-toggle,.steer)")) return;
      e.preventDefault();
      if (!e.repeat) toggle();
    } else {
      const dir = keys[e.key.toLowerCase()];
      if (dir === undefined || blocked) return;
      e.preventDefault();
      if (!e.repeat) steer(dir);
    }
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => key(event);
    const pause = () => setActive(null);
    const hidden = () => { if (document.hidden) pause(); };
    window.addEventListener("keydown", press);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);

  const previous = useRef({ seat, score: run.score, over: run.over, finished });
  useEffect(() => {
    const last = previous.current;
    if (finished && !last.finished && won) cue("win");
    else if ((last.seat !== seat || !last.over && run.over) && !closed) cue("chip", .67);
    else if (last.seat === seat && run.score > last.score) cue("pop", 1.15);
    previous.current = { seat, score: run.score, over: run.over, finished };
  }, [run.score, run.over, seat, finished, won, closed]);

  const handoff = !!local && !solo && other.over && !run.ticks;
  const title = closed ? "Room closed" : finished ?
    solo ? run.won ? "Board cleared!" : "Game over" : draw ? "It’s a tie!" : room && won ? "You win!" : playerName(winner, room) + " wins!" :
    run.over ? "Run complete" : handoff ? "Player " + seat + " is up" : ready && run.ticks ? "Paused" :
    solo ? running ? "Keep going!" : "Ready to play?" : room ? running ? "Your run" : "Ready to race?" : "Player " + seat + "’s run";
  const detail = message || (finished ? solo ? run.won ? "You ate every apple." : run.crash >= 0 ? "You bumped into your tail." : "You hit the wall." :
    draw ? "Both players scored " + run.score + "." : "Final score  " + runs[0].score + " – " + runs[1].score :
    run.over ? backlog ? "Saving your score…" : watching ? "Watching your friend’s run." : "Waiting for your friend…" :
    handoff ? "Pass the device to Player " + seat + "." : ready && run.ticks ? "Resume when you’re ready." :
    !solo && other.over ? "Score " + (other.score + 1) + " to win." : "Use arrow keys, WASD or swipe.");
  const label = closed || finished ? "" : watching ? "Friend’s run" : run.over ? "Run complete" :
    !ready ? "" : run.ticks ? "Paused" : handoff ? "Player " + seat : "Tap or press Space to start";
  const points: [number, number] = [runs[0].score, runs[1].score];
  points[seat-1] = run.score;
  const done = runs.map(r => r.over);
  done[seat-1] = run.over;

  return <main className="strategy arcade snake-match">
    <StrategyTitle game="snake" code={room?.code} solo={solo} round={round} setting={speed}/>
    <div className="strategy-stage">
      <SnakeBoard key={watching ? "friend" : seat} run={watching ? other : run} running={running} ready={ready}
        watching={watching} steer={steer} start={start} label={label}/>
      {won && !closed && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={title} detail={detail} win={won && !closed} offline={!closed && (offline || actions.reconnecting)}/>
      {solo ? <div className="arcade-stats">
        <div><span><Apple fill="#ff7263"/>Score</span><b>{run.score}</b></div>
        <div><span><Trophy fill="#ffda65"/>Best</span><b>{Math.max(best ?? 0, run.score)}</b></div>
      </div> : <DuelScores points={points} scores={scores} room={room} active={closed || finished || run.over ? undefined : seat} finished={done}/>}
      {!closed && !finished && !run.over && <div className="steer-pad" aria-label="Steer" role="group">
        {arrows.map((Icon, i) => <button key={i} className={"steer light steer-" + i}
          aria-label={["Up", "Right", "Down", "Left"][i]} disabled={blocked}
          onPointerDown={e => { if (e.button === 0) steer(i as Direction); }}
          onClick={e => { if (!e.detail) steer(i as Direction); }}><Icon/></button>)}
      </div>}
      <div className="strategy-tools">
        {closed || finished ? <ResultAction room={room} closed={closed} actions={actions}/> : !run.over && <>
          <button className="pill dark replay snake-toggle" onClick={toggle} disabled={blocked}>
            {running ? <><Pause size={17} fill="currentColor"/>Pause</> :
              <><Play size={16} fill="currentColor"/>{run.ticks ? "Resume" : "Start"}</>}
          </button>
          {!room && <button className="tool" onClick={actions.again} disabled={!run.ticks && !other.ticks}>
            <RotateCcw/>Restart</button>}
        </>}
        <button className="tool help" aria-label="How to play" onClick={actions.rules}><CircleHelp/></button>
      </div>
    </div>
  </main>;
}
