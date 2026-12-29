import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Play } from "lucide-react";
import type { TrailsView } from "../lib/trails.js";
import { extendTrail, traceTrail, readTrail, spelling } from "../lib/trailInput";

type Gesture = {
  id: number; x: number; y: number; cell: number; moved: boolean;
  path: number[]; before: number[]; rect: DOMRect;
};
type Props = {
  view: TrailsView;
  active: boolean;
  paused: boolean;
  resume: () => void;
  path: number[];
  hint: number[];
  select: (path: number[]) => void;
  submit: (path: number[]) => void;
};

export function tileLabel(view: TrailsView, cell: number) {
  return view.board[cell] + ", row " + (Math.floor(cell / view.size) + 1) + ", column " + (cell % view.size + 1);
}

export function trailColor(view: TrailsView, index: number) {
  if (!view.solo) return view.owners[index] === 1 ? "#8bc4ff" : "#ff9a9b";
  return ["#7ae4b0", "#ffbc88", "#a8caff", "#ff9fba", "#dbb3fc", "#86e1e4", "#ffdb77", "#bbdf73"][index];
}

function Trail({ path, size, color, active }: { path: number[]; size: number; color: string; active?: boolean }) {
  if (!path.length) return null;
  const points = path.map(cell => [cell % size * 100 + 50, Math.floor(cell/size)*100 + 50]);
  return <g className={active ? "tracing" : "found"} fill={color} strokeLinejoin="round" strokeLinecap="round">
    {["#201f2f", color].map((stroke, i) =>
      <g key={i} fill={stroke} stroke={stroke}>
        {path.length > 1 && <polyline points={points.map(p => p.join(",")).join(" ")}
          fill="none" strokeWidth={i ? 39 : 46}/>}
        {points.map(([x,y], j) => <circle key={j} cx={x} cy={y} r={i ? 32 : 35.5} stroke="none"/>)}
      </g>)}
  </g>;
}

export function TrailsBoard({ view, active, paused, resume, path, hint, select, submit }: Props) {
  const { board, size, moves, words } = view;
  const gesture = useRef<Gesture | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(0);
  const { wrong } = readTrail(view,path);

  function begin(cell: number) {
    const update = extendTrail(size, path, cell, false);
    if (wrong && !path.includes(cell)) return [cell];
    return update;
  }
  function tap(cell: number) {
    if (!active) return;
    setCursor(cell);
    submit(path.at(-1) === cell ? path.slice(0,-1) : begin(cell));
  }
  function down(event: PointerEvent<HTMLDivElement>) {
    if (!active || !event.isPrimary || event.button !== 0 || gesture.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = size * (event.clientX - rect.left) / rect.width;
    const y = size * (event.clientY - rect.top) / rect.height;
    const cell = Math.floor(y)*size + Math.floor(x);
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = begin(cell);
    gesture.current = { id: event.pointerId, x, y, cell, moved: false, path: start, before: path, rect };
    select(start);
    setCursor(cell);
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId || !active) return;
    const x = size * (event.clientX - g.rect.left) / g.rect.width;
    const y = size * (event.clientY - g.rect.top) / g.rect.height;
    const result = traceTrail(size,g.path,g.x,g.y,x,y);
    g.x=x; g.y=y;
    if (result === g.path) return;
    g.moved = true;
    g.path = result;
    select(result);
    setCursor(result.at(-1) ?? g.cell);
  }
  function finish(event: PointerEvent<HTMLDivElement>, cancel: boolean) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    if (!cancel) drag(event);
    gesture.current = null;
    if (cancel || !active) select(g.before);
    else if (!g.moved && g.before.at(-1) === g.cell) submit(g.before.slice(0,-1));
    else submit(g.path);
  }
  const key = useEffectEvent((event: KeyboardEvent) => {
    if (!active || event.metaKey || event.altKey || event.ctrlKey || event.defaultPrevented) return;
    if (event.key === "Backspace" || event.key === "Escape") {
      event.preventDefault();
      select(event.key === "Escape" ? [] : path.slice(0,-1));
      return;
    }
    const cell = event.key === "ArrowUp" ? (cursor - size + size*size) % (size*size) :
      event.key === "ArrowDown" ? (cursor + size) % (size*size) :
      event.key === "ArrowLeft" ? cursor - (cursor%size ? 1 : 1-size) :
      event.key === "ArrowRight" ? cursor + (cursor%size === size-1 ? 1-size : 1) : -1;
    if (cell >= 0) {
      event.preventDefault();
      setCursor(cell);
      grid.current?.querySelectorAll("button")[cell]?.focus({preventScroll:true});
    } else if ((event.key === " " || event.key === "Enter") && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      if (!event.repeat) tap(cursor);
    }
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => key(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return <div className="trail-frame" style={{ "--size": size } as CSSProperties}>
    {paused ? <button className="pill light" onClick={resume}><Play size={19} fill="currentColor"/>Resume</button> :
      <div ref={grid} className="trail-grid" role="group" aria-label="Letter board"
        onPointerDown={down} onPointerMove={drag} onPointerUp={event => finish(event,false)}
        onPointerCancel={event => finish(event,true)} onLostPointerCapture={event => finish(event,true)}>
        {board.map((letter, i) =>
          <button key={i} data-cell={i} aria-label={tileLabel(view, i)}
            aria-description={hint.includes(i) ? "Hint step " + (hint.indexOf(i) + 1) : undefined}
            className={"trail-tile" + (hint.includes(i) ? " hint" : "")}
            data-hint={hint.includes(i) ? hint.indexOf(i) + 1 : undefined}
            aria-pressed={path.includes(i)} tabIndex={i === cursor ? 0 : -1}
            onFocus={() => setCursor(i)} aria-disabled={!active}
            onClick={event => { if (!event.detail) tap(i); }}><span>{letter}</span></button>)}
        <svg viewBox={"0 0 " + size*100 + " " + size*100} aria-hidden>
          {moves.map(move => {
            const cells = move.split(".").map(Number);
            const index = words.indexOf(spelling(view,cells));
            return <Trail key={move} path={cells} size={size} color={trailColor(view,index)}/>;
          })}
          <Trail path={path} size={size} color={wrong ? "#ffabac" : "#ffdb52"} active/>
        </svg>
      </div>}
  </div>;
}
