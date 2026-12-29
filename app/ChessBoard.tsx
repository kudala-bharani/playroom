import {
  useLayoutEffect, useMemo, useRef, useState,
  type KeyboardEvent, type PointerEvent,
} from "react";
import { legalChess, type ChessPosition } from "../lib/chess.js";
import { ChessPiece } from "./ClassicArt";
import { Dialog } from "./Dialogs";

const files = "abcdefgh";
const types: Record<string,string> = { p:"pawn", r:"rook", n:"knight", b:"bishop", q:"queen", k:"king" };
const square = (i:number) => files[i%8] + (8-Math.floor(i/8));
const indexOf = (name:string) => (8-Number(name[1]))*8 + files.indexOf(name[0]);
const isWhite = (piece:string) => piece === piece.toUpperCase();
const location = (slot:number, flipped:boolean) => flipped ? 63-slot : slot;

function Promotion({ white, choose, cancel }: { white:boolean; choose:(piece:string)=>void; cancel:()=>void }) {
  return <Dialog close={cancel}>
    <h2 id="dialog-title">Promote pawn</h2>
    <p>Choose a new piece.</p>
    <div className="chess-promote">
      {["q","r","b","n"].map(piece => <button key={piece} onClick={() => choose(piece)} className="light">
        <span><ChessPiece piece={white ? piece.toUpperCase() : piece}/></span>{types[piece]}
      </button>)}
    </div>
  </Dialog>;
}

type Point = { x:number; y:number };
type Drag = Point & { source:number; over:number };
type Gesture = Point & { source:number; id:number; dragging:boolean };
interface BoardProps {
  position: ChessPosition;
  enabled:boolean;
  flipped:boolean;
  move:(uci:string)=>void;
}

export function ChessBoard({ position, enabled, flipped, move }: BoardProps) {
  const { board, turn, starter, moves } = position;
  const grid = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(flipped ? 11 : 52);
  const [from, setFrom] = useState(-1);
  const [promote, setPromote] = useState("");
  const [drag, setDrag] = useState<Drag|null>(null);
  const pointer = useRef<Gesture|null>(null);
  const ignoreClick = useRef(false);
  const fromDrop = useRef("");
  const previousPly = useRef(moves.length);
  const nextWhite = turn === starter;
  const options = useMemo(() => enabled ? legalChess(position) : [],[position,enabled]);
  const last = moves.at(-1) || "";
  const origin = last.slice(0,2);
  const destination = last.slice(2,4);
  const active = drag?.source ?? from;
  const targets = new Set(options.filter(m => m.startsWith(square(active))).map(m => m.slice(2,4)));
  const canSelect = (i:number) => i >= 0 && enabled && options.some(m => m.startsWith(square(i)));
  function reset() {
    pointer.current = null;
    setFrom(-1);
    setDrag(null);
    setPromote("");
  }
  // Clear the old selection before displaying the next board or seat.
  const interaction = [moves.length, starter, enabled, flipped].join("/");
  const [selection, setSelection] = useState(interaction);
  if (selection !== interaction) {
    setSelection(interaction);
    setFrom(-1);
    setDrag(null);
    setPromote("");
  }
  useLayoutEffect(() => { pointer.current = null; }, [interaction]);
  // The board always represents the latest server position. Animations are
  // decorative and skipped on reload, drag/drop and nonconsecutive updates.
  useLayoutEffect(() => {
    const count = previousPly.current;
    previousPly.current = moves.length;
    const dropped = fromDrop.current;
    fromDrop.current = "";
    if (!last || moves.length !== count+1 || dropped === last ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    function glide(start:string, end:string) {
      const a = location(indexOf(start),flipped);
      const b = location(indexOf(end),flipped);
      const dx = (a%8 - b%8)*100;
      const dy = (Math.floor(a/8)-Math.floor(b/8))*100;
      const piece = grid.current?.querySelector<HTMLElement>('[data-square="'+end+'"] .chess-man');
      piece?.animate([{transform:`translate(${dx}%,${dy}%)`, zIndex:5},{transform:"none",zIndex:5}],
        {duration:195, easing:"cubic-bezier(.2,.76,.33,1)"});
    }
    glide(origin,destination);
    if (board[indexOf(destination)]?.toLowerCase() === "k" && Math.abs(indexOf(origin)-indexOf(destination)) === 2) {
      const short = destination[0] === "g";
      glide((short ? "h" : "a")+origin[1],(short ? "f" : "d")+origin[1]);
    }
  },[board,origin,destination,flipped,last,moves.length]);

  function play(uci:string) {
    if (!enabled || !options.includes(uci)) return;
    reset();
    move(uci);
  }
  function tryMove(a:number,b:number,drop = false) {
    if (a < 0 || b < 0 || a === b) return false;
    const route = square(a)+square(b);
    if (options.includes(route)) {
      if (drop) fromDrop.current = route;
      play(route);
      return true;
    }
    if (options.includes(route+"q")) {
      setFrom(a);
      setPromote(route);
      return true;
    }
    return false;
  }
  function tap(i:number) {
    if (!enabled || tryMove(from,i)) return;
    setFrom(i === from || !canSelect(i) ? -1 : i);
  }
  function start(e:PointerEvent<HTMLButtonElement>, i:number) {
    if (!e.isPrimary || e.button !== 0) return;
    ignoreClick.current = false;
    if (!canSelect(i)) return;
    pointer.current = { source:i, x:e.clientX, y:e.clientY, id:e.pointerId, dragging:false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function coords(e:PointerEvent, source:number): Drag {
    const rect = grid.current!.getBoundingClientRect();
    const x = (e.clientX - rect.left)/rect.width;
    const y = (e.clientY - rect.top)/rect.height;
    const over = x<0 || x>=1 || y<0 || y>=1 ? -1 : location(Math.floor(x*8)+Math.floor(y*8)*8,flipped);
    return { x:x*100, y:y*100, over, source };
  }
  function slide(e:PointerEvent) {
    const g = pointer.current;
    if (!g || g.id !== e.pointerId || !enabled) return;
    if (!g.dragging && Math.hypot(e.clientX-g.x,e.clientY-g.y)<6) return;
    ignoreClick.current = g.dragging = true;
    setDrag(coords(e,g.source));
  }
  function end(e:PointerEvent) {
    const g = pointer.current;
    if (!g || g.id !== e.pointerId) return;
    pointer.current = null;
    setDrag(null);
    if (!g.dragging || e.type !== "pointerup" || !enabled) return;
    const { over } = coords(e,g.source);
    if (!tryMove(g.source,over,true)) setFrom(g.source);
  }
  function key(e:KeyboardEvent<HTMLButtonElement>, i:number) {
    if (e.key === "Escape") { reset(); return; }
    const n = location(i,flipped);
    const delta: Record<string,number> = { ArrowRight:1, ArrowLeft:-1, ArrowDown:8, ArrowUp:-8 };
    const d = delta[e.key];
    if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if ((n%8===0 && d===-1) || (n%8===7 && d===1) || n+d<0 || n+d>63) return;
    grid.current?.querySelector<HTMLButtonElement>('[data-square="'+square(location(n+d,flipped))+'"]')?.focus();
  }

  return <>
    <div className="chess-grid" ref={grid} role="group" aria-label="Chessboard" onPointerMove={slide}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      {Array.from({length:64},(_,slot) => {
        const i = location(slot,flipped);
        const name = square(i);
        const piece = board[i];
        const occupied = piece !== ".";
        const color = isWhite(piece) ? "White" : "Black";
        const target = targets.has(name);
        const isCapture = target && (occupied || i === position.ep && board[active]?.toLowerCase()==="p");
        const check = position.check && piece === (nextWhite ? "K" : "k");
        const classes = [
          "chess-square", (Math.floor(i/8)+i%8)%2 ? "dark-cell" : "light-cell",
          (name===origin || name===destination) && "last-move", check && "in-check",
          canSelect(i) && "selectable", target && (isCapture ? "capture" : "legal"),
          drag?.over === i && target && "drop-target", drag?.source === i && "picked-up",
        ].filter(Boolean).join(" ");
        return <button key={name} data-square={name} className={classes}
          aria-label={name + (occupied ? ", "+color+" "+types[piece.toLowerCase()] : ", empty") +
            (check ? ", in check" : "") + (target ? isCapture ? ", capture" : ", legal move" : "")}
          aria-pressed={enabled && active === i} tabIndex={focus === i ? 0 : -1}
          onPointerDown={e => start(e,i)} onFocus={() => setFocus(i)} onKeyDown={e => key(e,i)}
          onClick={e => {
            if (!ignoreClick.current || e.detail === 0) tap(i);
            ignoreClick.current = false;
          }}>
          {slot%8 === 0 && <span className="chess-rank" aria-hidden>{name[1]}</span>}
          {slot>=56 && <span className="chess-file" aria-hidden>{name[0]}</span>}
          {occupied && <span className="chess-man"><ChessPiece piece={piece}/></span>}
        </button>;
      })}
      {drag && <span aria-hidden="true" className="flying-piece" style={{left:drag.x+"%",top:drag.y+"%"}}>
        <ChessPiece piece={board[drag.source]}/>
      </span>}
    </div>
    {promote && enabled && <Promotion white={nextWhite} choose={piece => play(promote+piece)} cancel={reset}/>}
  </>;
}
