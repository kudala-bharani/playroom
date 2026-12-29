"use client";

import {
  memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent,
} from "react";
import { colorsFor, legalPawns, trackIndex, type LudoPosition } from "../lib/ludo.js";

const INK = "#201f2f";
const PAPER = "#fffdf6";
const colors = [
  { name: "Coral", face: "#ff6654", edge: "#ca3e40", light: "#ffb098", idle: "#f6c1b7" },
  { name: "Green", face: "#48c993", edge: "#198465", light: "#9ceec2", idle: "#bde6d4" },
  { name: "Blue", face: "#5588fa", edge: "#365ac2", light: "#accfff", idle: "#c2d2f8" },
  { name: "Yellow", face: "#ffcf46", edge: "#df8f1e", light: "#ffeb95", idle: "#f9e5af" },
];

export function ludoColor(index: number) {
  return colors[index].name;
}

type Point = { x: number; y: number };
type Pose = Point & { scale: number };
type Token = {
  id: number; seat: number; pawn: number; color: number; step: number; center: Point; pose: Pose;
};
type Props = { position: LudoPosition; disabled: boolean; onMove: (pawn: number) => void };

// The playable area is 750 × 750 in an 800 × 800 viewBox. Each of the four
// paths repeats the first 13 squares with a clockwise quarter turn.
const origin = { x: 25, y: 16 };
const corners = [{ x: 0, y: 0 }, { x: 450, y: 0 }, { x: 450, y: 450 }, { x: 0, y: 450 }];
const pockets = [{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 100, y: 200 }, { x: 200, y: 200 }];
const side = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4],
  [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0],
].map(([x, y]) => ({ x: 25 + 50 * x, y: 25 + 50 * y }));

function rotate(point: Point, color: number): Point {
  let { x, y } = point;
  for (let i = 0; i < color; i++) [x, y] = [750 - y, x];
  return { x, y };
}

function center(token: Pick<Token, "color" | "seat" | "pawn">, count: number, step: number): Point {
  const { seat, color, pawn } = token;
  if (step < 0) return { x: corners[color].x + pockets[pawn].x, y: corners[color].y + pockets[pawn].y };
  if (step >= 51) return rotate({ x: 75 + 50 * (step - 51), y: 375 }, color);
  const index = trackIndex(seat, count, step);
  return rotate(side[index % 13], Math.floor(index / 13));
}

function layout(position: LudoPosition) {
  const seats = colorsFor(position.count);
  const pieces: Token[] = [];
  const stacks = new Map<number, Token[]>();
  position.pawns.forEach((row, i) => row.forEach((step, pawn) => {
    const id = i * 4 + pawn;
    const identity = { id, pawn, seat: i + 1, color: seats[i] };
    const point = center(identity, position.count, step);
    const token = { ...identity, step, center: point, pose: { ...point, scale: step < 0 ? 1.44 : .9 } };
    const key = point.y * 750 + point.x;
    if (!stacks.has(key)) stacks.set(key, []);
    stacks.get(key)!.push(token);
    pieces.push(token);
  }));
  for (const stack of stacks.values()) {
    const size = stack.length;
    if (stack[0].step === 56) {
      // Use the wider edge of each home triangle for the back row.
      stack.forEach((token, i) => {
        const front = size === 4 && i === 3;
        const x = front ? 345 : size === 1 ? 325 : 317;
        const y = 375 + (front ? 0 : 34 * (i - (Math.min(3, size) - 1) / 2));
        token.pose = { ...rotate({ x, y }, token.color), scale: size < 3 ? .73 : .57 };
      });
    } else if (size > 1) {
      // Even sixteen pawns on a safe star fit in the bounds of one tile.
      const columns = Math.ceil(Math.sqrt(size));
      const rows = Math.ceil(size / columns);
      const pitch = 49 / columns;
      stack.forEach((token, i) => {
        const row = Math.floor(i / columns);
        const inRow = Math.min(columns, size - row * columns);
        token.pose = {
          x: token.center.x + pitch * (i % columns - (inRow - 1) / 2),
          y: token.center.y + pitch * (row - (rows - 1) / 2),
          scale: size === 2 ? .55 : .94 / columns,
        };
      });
    }
  }
  return pieces;
}

function Pawn({ color }: { color: number }) {
  const { face, edge, light } = colors[color];
  return (
    <g stroke={INK} strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M-20 10v6c0 10 40 10 40 0v-6Z" fill={edge} />
      <ellipse rx="20" ry="7.4" cy="10" fill={light} />
      <path d="M-6-6C-6 2-13 5-13 9c0 5.7 26 5.7 26 0C13 5 6 2 6-6Z" fill={face} />
      <path d="M0-3H5Q6 3 11 8Q10 11 3 11Q6 8 0-3" fill={edge} stroke="none" />
      <circle cy="-11.5" r="12.5" fill={edge} />
      <circle cx="-1.2" cy="-13" r="10" fill={face} stroke="none" />
      <path d="M-6.8-13.4Q-6-18-1.8-18.5" fill="none" stroke="#fff" strokeWidth="3.5" />
    </g>
  );
}

export function PawnIcon({ color }: { color: number }) {
  return (
    <svg viewBox="-27 -27 54 54" width="100%" height="100%" aria-hidden="true" focusable="false">
      <Pawn color={color} />
    </svg>
  );
}

function Star({ fill }: { fill: string }) {
  return (
    <path d="M0-17 5-6 17-5 8 3 10 15 0 9-10 15-8 3-17-5-5-6Z" fill={fill}
      stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
  );
}

function Yard({ color, active, inUse }: { color: number; active: boolean; inUse: boolean }) {
  const theme = colors[color];
  const face = inUse ? theme.face : theme.idle;
  const turn = `rotate(${90 * color} 150 150)`;
  return (
    <g transform={`translate(${corners[color].x} ${corners[color].y})`}>
      <g transform={turn}>
        <path d="M42 0H300V300H0V42Q0 0 42 0Z" fill={face} stroke={INK} strokeWidth="3.6" />
        {active ? (
          <g>
            <path d="M42 14H285V285H14V42Q14 14 42 14Z" fill="none" stroke={PAPER}
              strokeWidth="7.5" strokeLinejoin="round" />
            <path className="pr-ludo-spark" d="M35 10Q37 33 58 35Q37 37 35 60Q32 37 12 35Q32 32 35 10Z"
              fill={PAPER} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
          </g>
        ) : (
          <path d="M12 72V42Q12 12 42 12H135" fill="none" stroke="#fff" strokeWidth="7"
            strokeOpacity=".48" strokeLinecap="round" />
        )}
      </g>
      <rect x="45" y="51" width="210" height="210" rx="44" fill={inUse ? theme.edge : theme.idle}
        stroke={INK} strokeWidth="3.6" />
      <rect x="45" y="43" width="210" height="210" rx="44" fill={PAPER} stroke={INK} strokeWidth="3.6" />
      {pockets.map(({ x, y }, i) => (
        <g key={i} transform={`translate(${x} ${y})`} opacity={inUse ? 1 : .42}>
          <circle r="38.5" fill={theme.idle} stroke={INK} strokeWidth="3" />
          <path d="M-37 0a37 37 0 0 1 74 0Q28-30 0-30T-37 0Z" fill={theme.edge} opacity=".7" />
        </g>
      ))}
    </g>
  );
}

const PrintedBoard = memo(function PrintedBoard({ count, active }: { count: number; active: number }) {
  const seats = colorsFor(count);
  return (
    <>
      <rect x="1" y="12" width="798" height="788" rx="59" fill={INK} />
      <rect x="6" y="10" width="788" height="780" rx="54" fill="#d8ccba" />
      <rect x="3.5" y="3.5" width="793" height="775" rx="56" fill={PAPER} stroke={INK} strokeWidth="5.5" />
      <g transform={`translate(${origin.x} ${origin.y})`}>
        {colors.map((theme, color) => {
          const inUse = seats.includes(color);
          const face = inUse ? theme.face : theme.idle;
          return (
            <g key={color}>
              <Yard color={color} active={active === color} inUse={inUse} />
              <g transform={`rotate(${90 * color} 375 375)`}>
                {side.map(({ x, y }, index) => (
                  <g key={index} transform={`translate(${x} ${y})`}>
                    <rect x="-25" y="-25" width="50" height="50" fill={index === 0 ? face : PAPER}
                      stroke={INK} strokeWidth="2.8" />
                    {(index === 0 || index === 8) && <Star fill={index === 0 ? PAPER : "#ffda62"} />}
                    {(index === 2 || index === 7) && (
                      <path d="M-7-10 4 0-7 10" fill="none" transform={index === 7 ? "rotate(-90)" : undefined}
                        stroke="#b0a89a" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
                    )}
                  </g>
                ))}
                {Array.from({ length: 5 }, (_, i) => (
                  <rect key={i} x={50 + 50 * i} y="350" width="50" height="50"
                    fill={face} stroke={INK} strokeWidth="2.8" />
                ))}
                <path d="M300 300 375 375 300 450Z" fill={face} stroke={INK} strokeWidth="3.4" />
              </g>
            </g>
          );
        })}
        <g transform="translate(375 375) scale(.92)"><Star fill={PAPER} /></g>
      </g>
    </>
  );
});

const HOP = 80;
const LAUNCH = 240;
const RETURN = 230;

export function ludoMoveDuration({ last }: LudoPosition) {
  if (last?.reason !== "move") return 0;
  const travel = last.from === -1 ? LAUNCH : (last.to - last.from) * HOP;
  return travel + (last.to === 56 || last.captured.length > 0 ? RETURN : 0);
}

function frame({ x, y, scale }: Pose): Keyframe {
  return { transform: `translate(${x}px, ${y}px) scale(${scale})` };
}

function arc(source: Pose, target: Pose, lift: number): Keyframe {
  return frame({
    x: (source.x + target.x) / 2, y: Math.max(21, (source.y + target.y) / 2 - lift),
    scale: Math.max(.91, (source.scale + target.scale) / 2),
  });
}

// Keep the canonical position in React and let the browser interpolate each
// hop. Repeated online snapshots and newly mounted boards must not replay it.
function useHops(position: LudoPosition, pieces: Token[]) {
  const layer = useRef<SVGGElement>(null);
  const previous = useRef(pieces);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = pieces;
    const { last, count } = position;
    if (!layer.current || last?.reason !== "move" || old.length !== pieces.length) return;
    const moving = (last.seat - 1) * 4 + last.pawn;
    if (old[moving].step !== last.from || pieces[moving].step !== last.to) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const travel = last.from < 0 ? LAUNCH : HOP * (last.to - last.from);
    for (const token of pieces) {
      const before = old[token.id];
      const el = layer.current.querySelector<SVGGElement>(`[data-token="${token.id}"]`);
      if (!el?.animate) continue;
      if (token.id === moving) {
        let source = before.pose;
        const path = [frame(source)];
        for (let step = last.from + 1; step <= last.to; step++) {
          const target = step === last.to ? token.pose : { ...center(token, count, step), scale: .9 };
          path.push(arc(source, target, last.from < 0 ? 46 : 12), frame(target));
          source = target;
        }
        el.animate(path, { duration: travel });
        if (last.to === 56) {
          el.animate([frame(source), frame({ ...source, scale: 1, y: source.y - 7 }), frame(source)],
            { duration: RETURN, delay: travel });
        }
      } else if (before.step >= 0 && token.step < 0 && last.captured.includes(token.seat)) {
        el.animate([frame(before.pose), arc(before.pose, token.pose, 54), frame(token.pose)],
          { delay: travel, duration: RETURN, fill: "backwards" });
      } else if (before.step === token.step &&
        (before.pose.x !== token.pose.x || before.pose.y !== token.pose.y || before.pose.scale !== token.pose.scale)) {
        const arrival = token.center.x === pieces[moving].center.x && token.center.y === pieces[moving].center.y;
        el.animate([frame(before.pose), frame(token.pose)],
          { duration: HOP, delay: arrival ? travel - HOP : 0, fill: "backwards" });
      }
    }
  }, [pieces, position]);
  return layer;
}

function Halo({ token, selected }: { token: Token; selected: boolean }) {
  return (
    <g transform={`translate(${token.center.x} ${token.center.y}) scale(${token.step < 0 ? 1.54 : 1})`}>
      <g className="pr-ludo-halo">
        <circle r="28" fill={selected ? "#fff" : "#fff39b"} stroke={INK} strokeWidth="3" />
        <circle r="24" fill="none" stroke={selected ? "#6e50df" : "#ffb026"} strokeWidth="4.5" />
        <path d="M-23-23l-4-4M23-23l4-4M-23 23l-4 4M23 23l4 4" stroke={INK}
          strokeWidth="4" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Route({ token, position }: { token: Token; position: LudoPosition }) {
  const target = token.step < 0 ? 0 : token.step + position.die;
  const point = center(token, position.count, target);
  const preview = [];
  for (let step = token.step + 1; step < target; step++) {
    const { x, y } = center(token, position.count, step);
    preview.push(<circle key={step} cx={x} cy={y} r="5.5" fill={INK} stroke={PAPER} strokeWidth="2" />);
  }
  return (
    <g>
      {preview}
      <circle cx={point.x} cy={point.y} r="24" stroke={INK} strokeWidth="4" fill={colors[token.color].light} />
      <circle cx={point.x} cy={point.y} r="20" fill="none" stroke={PAPER} strokeWidth="3.6" strokeDasharray="9 5" />
    </g>
  );
}

function place(token: Token, count: number, step: number) {
  if (step < 0) return "the yard";
  if (step === 56) return "home";
  if (step >= 51) return `home lane ${step - 50}`;
  const square = trackIndex(token.seat, count, step);
  const safe = square % 13 === 0 || square % 13 === 8;
  return `${safe ? "safe " : ""}square ${square + 1}`;
}

// A 110-unit hit area gives 44 CSS pixels on a 320px board. Split any
// overlaps at the midpoint so adjacent choices remain independently tappable.
function bounds(token: Token, choices: Token[]): CSSProperties {
  const { x, y } = token.center;
  const cuts = [0, 0, 0, 0];
  for (const other of choices) {
    if (other === token) continue;
    const dx = other.center.x - x;
    const dy = other.center.y - y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    const edge = Math.abs(dx) >= Math.abs(dy) ? dx > 0 ? 1 : 3 : dy > 0 ? 2 : 0;
    cuts[edge] = Math.max(cuts[edge], (110 - dist) / 2.2);
  }
  return {
    left: `${(x + origin.x - 55) / 8}%`, top: `${(y + origin.y - 55) / 8}%`,
    width: "13.75%", height: "13.75%", clipPath: `inset(${cuts.join("% ")}%)`,
  };
}

function chooseKey(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const list = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[data-pawn]");
  if (!list?.length) return;
  const i = Array.from(list).indexOf(event.currentTarget);
  let target;
  switch (event.key) {
    case "ArrowRight": case "ArrowDown": target = (i + 1) % list.length; break;
    case "ArrowLeft": case "ArrowUp": target = (i + list.length - 1) % list.length; break;
    case "Home": target = 0; break;
    case "End": target = list.length - 1; break;
    default: return;
  }
  event.preventDefault();
  list[target].focus();
}

export function LudoBoard({ position, disabled, onMove }: Props) {
  const pieces = useMemo(() => layout(position), [position]);
  const layer = useHops(position, pieces);
  const [hover, setHover] = useState(-1);
  const active = colorsFor(position.count)[(position.winner || position.turn) - 1];
  const legal = disabled ? [] : legalPawns(position);
  const choices = pieces.filter(t => t.seat === position.turn && legal.includes(t.pawn) &&
    (t.step < 0 || !pieces.some(other => other.seat === t.seat && other.step === t.step &&
      other.pawn < t.pawn && legal.includes(other.pawn))));
  const selected = choices.find(t => t.id === hover);
  const last = position.last;
  const latest = last?.reason === "move" ? (last.seat - 1) * 4 + last.pawn : -1;
  const ordered = latest >= 0 ? [...pieces.filter(t => t.id !== latest), pieces[latest]] : pieces;
  return (
    <div className="pr-ludo" role="group" aria-label="Ludo board">
      <svg viewBox="0 0 800 800" aria-hidden="true" focusable="false">
        <PrintedBoard count={position.count} active={active} />
        <g transform={`translate(${origin.x} ${origin.y})`}>
          {selected && <Route token={selected} position={position} />}
          {choices.map(t => <Halo key={t.id} token={t} selected={selected === t} />)}
          <g ref={layer}>
            {ordered.map(({ id, color, pose }) => (
              <g key={id} data-token={id} transform={`translate(${pose.x} ${pose.y}) scale(${pose.scale})`}>
                <Pawn color={color} />
              </g>
            ))}
          </g>
        </g>
      </svg>
      <span className="sr-only">
        {position.pawns.map((_, i) => {
          const row = pieces.filter(p => p.seat === i + 1);
          return `${colors[row[0].color].name} pawns in order, ${row.map(t => place(t, position.count, t.step)).join(", ")}. `;
        })}
      </span>
      {choices.map(t => {
        const target = t.step < 0 ? 0 : t.step + position.die;
        const name = `${colors[t.color].name} pawn ${t.pawn + 1}`;
        return (
          <button type="button" key={t.id} data-pawn={t.pawn} style={bounds(t, choices)}
            aria-label={`${name}. Move from ${place(t, position.count, t.step)} to ${place(t, position.count, target)}.`}
            onKeyDown={chooseKey} onBlur={() => setHover(-1)} onFocus={() => setHover(t.id)}
            onPointerEnter={e => { if (e.pointerType !== "touch") setHover(t.id); }}
            onPointerLeave={() => setHover(-1)}
            onClick={() => { setHover(-1); if (!disabled) onMove(t.pawn); }}
          />
        );
      })}
    </div>
  );
}
