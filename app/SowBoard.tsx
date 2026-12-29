import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Trophy, WifiOff } from "lucide-react";
import { legalMancala, sowPath, type MancalaPosition as Position } from "../lib/mancala.js";
import { stonePiles } from "../lib/mancalaStones";
import { cue } from "../lib/sounds";

const palette = ["#ff6c58", "#69c5ff", "#6beab3", "#ffdb4e", "#c99aff"];
const owner = (pit: number) => pit < 7 ? 1 : 2;
const store = (seat: number) => seat * 7 - 1;
const colorOf = (id: number) =>
  ((Math.floor(id / 4) + Number(id >= 24)) * 7 + (id % 4) * 3) % palette.length;

function Jewel({ color, x = 50, y = 50, r = 43 }: { color: number; x?: number; y?: number; r?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${r/20})`}>
    <circle r="20" cy="2" fill="#592d2d" opacity=".45"/>
    <circle r="19" stroke="#201f2f" strokeWidth="3.4" fill={palette[color]}/>
    <path d="M15-8C20 6 6 22-10 13C1 13 13 5 15-8Z" fill="#201f2f" opacity=".25"/>
    <path d="M-11-3Q-10-10-3-11" stroke="#fff" strokeWidth="5.4" strokeLinecap="round" fill="none"/>
    <circle cx="3" cy="-11" r="2" fill="#fff"/>
  </g>;
}

function cluster(count: number, seed: number) {
  if (count < 2) return count ? [[50,50,21]] : [];
  // A spiral fills a crowded store without piling every stone at its center.
  if (count >= 10) {
    const radius = 37 / Math.sqrt(count);
    return Array.from({length:count}, (_, i) => {
      const theta = i * 2.399963 + seed;
      const distance = (47 - radius) * Math.sqrt((i + .4) / (count - .6));
      return [50 + Math.cos(theta)*distance, 50 + Math.sin(theta)*distance, radius];
    });
  }
  const outer = count < 6 ? count : count - 1;
  const ring = count < 3 ? 21 : count < 5 ? 26 : count < 8 ? 30 : 32;
  const radius = Math.min(19.25, ring * Math.sin(Math.PI / outer) * .97);
  const points = Array.from({length:outer}, (_,i) => {
    const theta = 2 * Math.PI * i / outer + (count === 4 ? .78 : count === 2 ? -.37 : -1.55) + Math.sin(seed * .9) * .15;
    return [50 + Math.cos(theta) * ring, 50 + Math.sin(theta) * ring, radius];
  });
  if (count > outer) points.push([50, 50, Math.min(radius, ring-radius)]);
  return points;
}

function Stones({ pit, ids }: { pit: number; ids: number[] }) {
  return <svg viewBox="0 0 100 100" aria-hidden className="pit-stones">
    {cluster(ids.length, pit).map(([x,y,r], i) =>
      <Jewel key={ids[i]} x={x} y={y} r={r} color={colorOf(ids[i])}/>)}
  </svg>;
}

type Frame = { piles:number[][]; color:number; drop:number; next:number; turn:number; duration:number };

function sowingFrames(before: Position, after: Position) {
  const pit = after.last;
  const path = sowPath(before, pit);
  if (!path.length || after.moves.length !== before.moves.length + 1 ||
      !before.moves.every((move,i)=>after.moves[i] === move)) return [];
  const piles = stonePiles(before);
  const hand = piles[pit].splice(0);
  const duration = Math.min(145, Math.floor(760 / path.length));
  const frame = (i:number) => ({ piles:piles.slice(), color:colorOf(hand[i] ?? 0), turn:before.turn, duration,
    drop: i ? path[i-1] : pit, next:path[i] ?? -1 });
  const frames = [frame(0)];
  path.forEach((target,i) => {
    piles[target] = [...piles[target], hand[i]];
    frames.push(frame(i+1));
  });
  return frames;
}

// Presence updates can replace the whole position without changing a move.
// Only a new move should start an animation. Undo and resync cancel it.
export function useSowing(position: Position, round: number, celebrate: boolean) {
  const identity = round + "/" + position.moves.join(",");
  const [move, setMove] = useState({ identity, position, round, celebrate, reduce:false, frames:[] as Frame[] });
  const [step, setStep] = useState(0);
  if (move.identity !== identity) {
    const frames = move.round === round ? sowingFrames(move.position, position) : [];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setMove({ identity, position, round, celebrate, reduce, frames });
    setStep(0);
  }
  useLayoutEffect(() => {
    const { frames, position, celebrate, reduce } = move;
    if (!frames.length) return;
    const accent = position.captured || position.extra;
    if (reduce) {
      cue(celebrate ? "win" : accent ? "pop" : "chip");
      return;
    }
    const duration = frames[0].duration;
    const drops = frames.length - 1;
    const timers = frames.slice(1).map((_,i) => window.setTimeout(() => {
      if (duration >= 60 || i === drops-1) cue("chip", .85 + (i % 6)*.045);
      setStep(i+1);
    }, (i+1)*duration));
    timers.push(window.setTimeout(() => {
      if (celebrate || accent) cue(celebrate ? "win" : "pop");
      setStep(frames.length);
    }, drops*duration + (position.captured || position.swept ? 240 : 112)));
    return () => timers.forEach(window.clearTimeout);
  }, [move]);
  return move.reduce ? null : move.frames[step] ?? null;
}

function FlyingStone({ frame }: { frame: Frame }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const gem = ref.current;
    const board = gem?.parentElement;
    if (!gem || !board || frame.next < 0 || !gem.animate) return;
    const region = board.getBoundingClientRect();
    const center = (id:number) => {
      const rect = board.querySelector('[data-pit="'+id+'"]')!.getBoundingClientRect();
      return [rect.x-region.x+(rect.width-gem.clientWidth)/2, rect.y-region.y+(rect.height-gem.clientHeight)/2];
    };
    const [x,y] = center(frame.drop);
    const [toX,toY] = center(frame.next);
    const lift = Math.min(region.width*.039, 34);
    const motion = gem.animate([
      { transform:`translate(${x}px,${y}px)`, opacity:1 },
      { transform:`translate(${(x+toX)/2}px,${(y+toY)/2-lift}px) scale(1.18)`, opacity:1 },
      { transform:`translate(${toX}px,${toY}px)`, opacity:1 },
    ], { duration: frame.duration, easing:"ease-in-out" });
    return () => motion.cancel();
  }, [frame]);
  return <svg ref={ref} className="flying-stone" viewBox="0 0 100 100" aria-hidden>
    <Jewel color={frame.color}/>
  </svg>;
}

interface Props {
  position: Position;
  frame: Frame | null;
  enabled: boolean;
  near: number;
  names: string[];
  scores: number[];
  online?: boolean[];
  closed: boolean;
  play: (pit:number) => void;
  hovered: number;
  preview: (pit:number) => void;
}

export function SowBoard({ position, frame, enabled, near, names, scores, online, closed, play, hovered, preview }: Props) {
  const placed = useMemo(() => stonePiles(position), [position]);
  const piles = frame?.piles ?? placed;
  const turn = frame?.turn ?? position.turn;
  const far = 3-near;
  const legal = legalMancala(position);
  const path = enabled ? sowPath(position,hovered) : [];
  const first = turn === near ? legal[0] : legal.at(-1);
  const [focus, setFocus] = useState(-1);
  const stop = enabled && legal.includes(focus) ? focus : first;
  const ended = !frame && (position.draw || !!position.winner);
  const visual = [0,1,2,3,4,5].map(i=>turn===near ? store(near)-6+i : store(far)-1-i);
  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!enabled || !["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","End","Home"].includes(event.key)) return;
    event.preventDefault();
    const options = visual.filter(i => legal.includes(i));
    const diff = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    const next = !options.includes(index) || event.key === "Home" ? 0 : event.key === "End" ? options.length-1 :
      (options.indexOf(index) + diff + options.length) % options.length;
    event.currentTarget.parentElement!.querySelector<HTMLButtonElement>('[data-pit="'+options[next]+'"]')?.focus({ preventScroll:true });
  }
  function player(seat: number) {
    const current = !closed && (ended ? position.winner === seat : turn === seat);
    const side = seat === near ? "near" : "far";
    return <div className={"sow-side " + side + " player-" + seat} aria-current={current || undefined}>
      <span className="sow-name">
        <span className="pit-mark"/>{names[seat-1]}
        {online && !online[seat-1] && !closed && <WifiOff size={16} aria-label="Disconnected"/>}
        {!!scores[seat-1] && <span className="sow-wins"><Trophy size={16} fill="#ffe075"/>{scores[seat-1]}<span className="sr-only"> wins</span></span>}
      </span>
      {seat === near ? <ArrowRight/> : <ArrowLeft/>}
    </div>;
  }
  return <>
    {player(far)}
    <div className="sow-board" role="group" aria-label="Mancala board" data-turn={turn} aria-busy={!!frame}>
      {piles.map((ids, pit) => {
        const stones = ids.length;
        const seat = owner(pit);
        const isNear = seat === near;
        const bank = pit === store(seat);
        const start = store(seat)-6;
        const slot = isNear ? pit-start+1 : 6-(pit-start);
        const playable = enabled && legal.includes(pit);
        const marked = path.at(-1) === pit ? "landing" : path.includes(pit) ? "path" :
          frame?.drop === pit ? "drop" : !frame && !path.length && position.landing === pit ? "last" : undefined;
        const common = {
          "data-pit":pit, "data-trail":marked, "data-count":stones,
          className:(bank ? "sow-store" : "sow-pit") + (isNear ? " near" : " far") + " player-" + seat,
        };
        const amount = stones + (stones === 1 ? " stone" : " stones");
        const playerName = names[seat-1] === "You" ? "Your" : names[seat-1] + "’s";
        if (bank) return <div key={pit} {...common} role="img" aria-label={playerName+" store, "+amount}>
          <Stones pit={pit} ids={ids.filter((_,i)=>i%2===0)}/>
          <b className="pit-count">{stones}</b>
          <Stones pit={pit} ids={ids.filter((_,i)=>i%2===1)}/>
        </div>;
        return <button key={pit} {...common} style={{"--slot":slot} as CSSProperties}
          tabIndex={stop===pit ? 0 : -1} aria-disabled={!playable}
          aria-label={playerName + " pit " + slot + ", " + amount}
          onKeyDown={e => moveFocus(e,pit)}
          onPointerEnter={e => { if (playable && e.pointerType === "mouse") preview(pit); }}
          onPointerLeave={() => { if (hovered === pit) preview(-1); }}
          onFocus={e => { setFocus(pit); if (playable && e.target.matches(":focus-visible")) preview(pit); }}
          onBlur={() => { if (hovered === pit) preview(-1); }}
          onClick={() => { if (playable) { preview(-1); play(pit); } }}>
          <span className="pit-well"><Stones pit={pit} ids={ids}/></span>
          <b className="pit-count">{stones}</b>
        </button>;
      })}
      {frame && <FlyingStone frame={frame}/>}
    </div>
    {player(near)}
  </>;
}
