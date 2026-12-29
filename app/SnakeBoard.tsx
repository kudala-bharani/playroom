import { memo, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { SIDE, snakeTick, tickMs, type Direction, type SnakeRun } from "../lib/snake.js";

const CELL = 40;
const x = (n: number) => n % SIDE * CELL + CELL / 2;
const y = (n: number) => Math.floor(n / SIDE) * CELL + CELL / 2;
const point = (n: number) => x(n) + " " + y(n);
const mix = (a: number, b: number, t: number) => (x(a) + (x(b)-x(a))*t) + " " + (y(a) + (y(b)-y(a))*t);

function Fruit({ apple }: { apple: number }) {
  return <g transform={"translate(" + point(apple) + ")"}>
    <g className="snake-apple" stroke="var(--ink)" strokeLinecap="round" strokeWidth={2.6}>
      <ellipse cy="15" rx="14" ry="4" fill="#286144" stroke="none" opacity=".15"/>
      <path d="M1-7Q0-15-6-18" fill="none" strokeWidth="3"/>
      <path d="M0-13Q2-22 13-21Q11-11 0-13Z" fill="#46d06a" strokeWidth="2"/>
      <path d="M0-9C10-15 19-7 16 4Q12 21 0 16Q-13 21-16 4C-19-7-10-15 0-9" fill="#ff574d"/>
      <path d="M-7 15Q13 10 15-4Q15 18 0 15Z" fill="#d62d3d" stroke="none"/>
      <path d="M-11 0Q-11-4-7-5" stroke="white" strokeWidth={3.5}/>
    </g>
  </g>;
}

function Bite({ run }: { run: SnakeRun }) {
  const [bite, setBite] = useState({ score: run.score, cell: -1 });
  if (run.score !== bite.score) setBite({ score: run.score, cell: run.body[0] });
  if (bite.cell < 0) return null;
  const down = bite.cell < SIDE * 2;
  const cx = Math.max(35, Math.min(CELL * SIDE - 35, x(bite.cell)));
  return <g key={bite.score} transform={`translate(${cx} ${y(bite.cell) + (down ? 53 : -35)})`}>
    <g className="snake-bite" stroke="var(--ink)" strokeLinejoin="round" fill="#ffdc54">
      <path strokeWidth="2" d="M-24-20l2 6 5 2-5 2-2 6-2-6-6-2 6-2Z M24-14l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
      <text textAnchor="middle" fontSize={25} fontWeight={700} strokeWidth={5} paintOrder="stroke">+1</text>
    </g>
  </g>;
}

const Snake = memo(function Snake({ run, smooth, interval }: { run: SnakeRun; smooth: boolean; interval: number }) {
  const id = useId().replace(/:/g, "");
  const spine = useRef<SVGPathElement>(null);
  const head = useRef<SVGGElement>(null);
  const before = useRef(run);
  const { body, dir, won, over } = run;
  const angle = (dir - 1) * 90;
  const crashed = over && !won;
  // Only the head and the departing tail move along a tick. The intervening
  // corners stay fixed, so a fast turn never cuts diagonally through a cell.
  useLayoutEffect(() => {
    const previous = before.current;
    before.current = run;
    const neck = body.slice(1).map(point).join("L");
    const tail = body[body.length-1];
    const oldTail = previous.body[previous.body.length-1];
    const draw = (t: number) => {
      const pos = mix(body[1], body[0], t);
      const end = t < 1 && tail !== oldTail ? "L" + mix(oldTail, tail, t) : "";
      spine.current?.setAttribute("d", "M" + pos + "L" + neck + end);
      head.current?.setAttribute("transform", "translate(" + pos + ") rotate(" + angle + ")");
    };
    if (!smooth || previous.ticks + 1 !== run.ticks || crashed || body[1] !== previous.body[0] ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(1);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / (interval * .94)));
      draw(t);
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    animate(start);
    return () => cancelAnimationFrame(frame);
  }, [angle, body, crashed, run, smooth, interval]);

  return <g strokeLinecap="round" strokeLinejoin="round" stroke="var(--ink)">
    <defs><path id={id} ref={spine} /></defs>
    <g fill="none">
      <use href={"#" + id} stroke="#437353" strokeWidth={38} opacity={.2} y={4}/>
      <use href={"#" + id} strokeWidth={37}/>
      <use href={"#" + id} stroke="#26af69" strokeWidth={31}/>
      <use href={"#" + id} stroke="#88ed61" strokeWidth={26} y={-2}/>
      <use href={"#" + id} stroke="#29b562" strokeWidth={7} strokeDasharray="0.5 20" y={-1}/>
      <use href={"#" + id} stroke="#e2ffb6" strokeWidth={3} strokeDasharray="12 14" y={-9}/>
    </g>
    <g ref={head} strokeWidth="2.8">
      {!crashed && <path d="M16 0H25L32-4M25 0L31 5" fill="none" stroke="#e64657" strokeWidth="3" className="snake-tongue"/>}
      <rect x="-16" y="-18" width="36" height="36" rx={14} fill="#86ed61"/>
      <path d="M-11 11Q3 19 17 9Q11 21-11 15Z" stroke="none" fill="#38be65"/>
      {[-1, 1].map(sign => <g key={sign} transform={"translate(0 " + (sign * 10) + ")"}>
        <circle cx="-9" cy={sign * 4} r="4" fill="#ff978b" stroke="none"/>
        {crashed ? <path strokeWidth={4} d="M-1-5L8 4M-1 4L8-5"/> : <>
          <circle r="8.8" cx="2" fill="#fffdf8"/>
          <circle r="5.7" cx="5" fill="var(--ink)" stroke="none"/>
          <circle r="2" cx="6" cy="-2" fill="white" stroke="none"/>
        </>}
      </g>)}
      <path d="M14-3H15M14 3H15" strokeWidth="2.5"/>
    </g>
  </g>;
}, (prev, next) => {
  // Acknowledgements and presence changes needn't interrupt an animation.
  const a = prev.run, b = next.run;
  return prev.smooth === next.smooth && (a === b || (a.ticks === b.ticks && a.dir === b.dir &&
    a.over === b.over && a.score === b.score && a.body.every((cell, i) => cell === b.body[i])));
});

// The room sends a batch of turns at once. Play them out in order when
// watching a friend, catching up faster after a slow update. A very old
// frame (e.g. after switching tabs) can jump directly to the current state.
function useSpectator(live: SnakeRun, watching: boolean) {
  const [frame, setFrame] = useState(live);
  const gap = live.ticks - frame.ticks;
  const replay = watching && gap > 0 && gap <= 16;
  const interval = watching ? Math.max(32, Math.min(tickMs(frame), 560 / Math.max(gap, 4))) : tickMs(live);
  useEffect(() => {
    if (!watching || gap === 0) return;
    const next = replay && snakeTick(frame, Number(live.recent.at(-gap)) as Direction);
    const timeout = window.setTimeout(() => setFrame(next || live), next ? interval : 0);
    return () => window.clearTimeout(timeout);
  }, [watching, frame, gap, live, replay, interval]);
  return { run: replay ? frame : live, interval };
}

export function SnakeBoard({ run: live, running, ready, watching, steer, start, label }: {
  run: SnakeRun; running: boolean; ready: boolean; watching: boolean; steer: (dir: Direction) => void;
  start: () => void; label: string;
}) {
  const { run, interval } = useSpectator(live, watching);
  const pattern = useId().replace(/:/g, "");
  const gesture = useRef<{ id: number; x: number; y: number; turned: boolean } | null>(null);

  function follow(e: PointerEvent<HTMLDivElement>) {
    const anchor = gesture.current;
    if (!anchor || anchor.id !== e.pointerId) return;
    const dx = e.clientX - anchor.x;
    const dy = e.clientY - anchor.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 13) return;
    steer(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 1 : 3 : dy > 0 ? 2 : 0);
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, turned: true };
  }

  return <div className={"snake-frame" + (ready ? " ready" : "")}
    data-ticks={run.ticks} data-dir={run.dir} data-score={run.score}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0 || watching || run.over) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, turned: false };
    }}
    onPointerMove={follow} onPointerCancel={() => { gesture.current = null; }}
    onPointerUp={e => {
      if (gesture.current?.id !== e.pointerId) return;
      follow(e);
      if (!gesture.current?.turned && ready) start();
      gesture.current = null;
    }}>
    <svg viewBox={`0 0 ${CELL * SIDE} ${CELL * SIDE}`} role="img" aria-label={
      "Snake at row " + (Math.floor(run.body[0]/SIDE)+1) + ", column " + (run.body[0]%SIDE+1) +
      (run.apple >= 0 ? ". Apple at row " + (Math.floor(run.apple/SIDE)+1) + ", column " + (run.apple%SIDE+1) : ". Board full")}>
      <defs>
        <pattern id={pattern} patternUnits="userSpaceOnUse" width="80" height="80">
          <rect width="80" height="80" fill="#e9f9cb"/>
          <path d="M0 0h40v40H0ZM40 40h40v40H40Z" fill="#d7f1b7"/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={"url(#" + pattern + ")"}/>
      {ready && !run.ticks && <path d="M392 340H465" stroke="#80b06c" strokeWidth="6" strokeDasharray="1 16" strokeLinecap="round"/>}
      {run.apple >= 0 && <Fruit key={run.apple} apple={run.apple}/>}
      <Snake run={run} smooth={running || watching} interval={interval}/>
      <Bite run={run}/>
      {run.crash >= 0 && <circle cx={x(run.crash)} cy={y(run.crash)} r="18" fill="#ff67577d" stroke="#bf353e" strokeWidth={3}/>}
    </svg>
    {label && <div className={"snake-overlay" + (watching ? " watching" : "")}>{label}</div>}
  </div>;
}
