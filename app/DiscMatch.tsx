import { roomName } from "../lib/online";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ArrowDown, ArrowUp, Crown, Lightbulb, Star, Trophy } from "lucide-react";
import { games, type DiscGame } from "../lib/local";
import { checkerOwner, isJump, legalCheckers } from "../lib/checkers.js";
import { discCounts, legalReversi } from "../lib/reversi.js";
import type { DiscPosition } from "../lib/discLocal.js";
import { Confetti } from "./Match";
import type { PackControls } from "./PackControls";
import { StrategyTitle, TurnNotice, useMoveSound } from "./Strategy";
import { requestDiscMove } from "./discAdvice";
import { DiscPiece } from "./DiscPiece";

type Props = PackControls<DiscGame> & { view: DiscPosition };
type Drag = { cell: number; dx: number; dy: number; over: number };
const cells = Array.from({length: 64}, (_, i) => i);
const reversed = cells.slice().reverse();
const column = (i: number) => i & 7;
const row = (i: number) => i >> 3;
const square = (i: number) => "ABCDEFGH"[column(i)] + (8 - row(i));
const quantity = (n: number, word: string) => n + " " + word + (n === 1 ? "" : "s");
const initial = (ply: number, board: number[]) => ({
  ply, board, animate: false, taken: 0, dragged: -1, landed: false, choice: -1, hover: -1, cursor: -1, advice: -1, thinking: false, drag: null as Drag | null,
});
function result(view: DiscPosition, counts: number[]) {
  if (view.game === "reversi") {
    const score = Math.max(...counts) + "–" + Math.min(...counts);
    return (view.reason === "full" ? "Board full" : "No moves left") + " · " + score;
  }
  if (view.reason === "blocked") return "No legal moves left.";
  if (view.reason === "repetition") return "Same position three times.";
  if (view.reason === "quiet") return "40 quiet king moves each.";
  return "All opposing pieces captured!";
}

export function DiscMatch(props: Props) {
  const { view, active, title, won, solo, done, closed, message, tools, room, round, difficulty, scores, play } = props;
  const { game, turn, starter, board, moves } = view;
  const ply = moves.length;
  const checkers = view.game === "checkers" ? view : null;
  const reversi = view.game === "reversi" ? view : null;
  const rotated = !!checkers && room?.seat === 2;
  const order = rotated ? reversed : cells;
  const grid = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: number; cell: number; x: number; y: number; ply: number; moved: boolean } | null>(null);
  const suppress = useRef(false);
  const [input, setInput] = useState(() => initial(ply, board));
  // Selections survive ordinary room refreshes. Only a new move (including
  // an undo) invalidates a hint, focus preview or pointer gesture.
  if (input.ply !== ply) {
    const captured = checkers?.last?.captured ?? -1;
    setInput({ ...initial(ply, board), animate: ply === input.ply + 1,
      taken: captured >= 0 ? input.board[captured] : 0,
      landed: input.dragged === moves[ply - 1],
    });
  }
  function patch(changes: Partial<typeof input>) {
    setInput(previous => previous.ply === ply ? { ...previous, ...changes } : previous);
  }
  const jumps = checkers ? legalCheckers(checkers) : [];
  const placements = reversi ? legalReversi(reversi) : [];
  const mustJump = jumps.length > 0 && isJump(jumps[0]);
  const chain = checkers?.chain ?? -1;
  const selected = chain >= 0 ? chain : input.choice;
  const origin = (cell: number) => jumps.some(m => (m >> 6) === cell);
  const landing = (cell: number) => jumps.includes(selected * 64 + cell);
  const advice = active ? input.advice : -1;
  const hinted = advice < 0 ? -1 : advice & 63;
  const preview = active && reversi ? placements.find(m => m.cell === input.hover) ??
    placements.find(m => m.cell === hinted) : undefined;
  const cursor = input.cursor >= 0 ? input.cursor : selected >= 0 ? selected :
    jumps.length ? jumps[0] >> 6 : placements[0]?.cell ?? 0;
  // Only follow keyboard focus between turns. Pointer users can leave the
  // board to use an action without having focus pulled back by a bot reply.
  useEffect(() => {
    const focused = document.activeElement;
    if (!active || !focused?.matches(":focus-visible") || !grid.current?.contains(focused)) return;
    grid.current.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({preventScroll:true});
  }, [active, ply]);
  const counts = discCounts(checkers ? board.map(checkerOwner) : board);
  const names = [1, 2].map(seat => room ? roomName(room,seat) :
    solo ? seat === 1 ? "You" : "Computer" : "Player " + seat);
  const color = (seat: number) => checkers ? seat === 1 ? "coral" : "blue" : seat === starter ? "dark" : "light";

  useMoveSound(ply, won, !!checkers?.last?.crowned || (reversi?.last?.flips.length ?? 0) >= 4);
  useEffect(() => {
    if (room || !active || !input.thinking || input.ply !== ply) return;
    return requestDiscMove(view, "hard", move => {
      setInput(previous => previous.ply === ply && previous.thinking ? {
        ...previous, thinking: false, advice: move, hover: -1,
        choice: view.game === "checkers" ? move >> 6 : -1,
        cursor: move & 63,
      } : previous);
    }, 160);
  }, [active, input.thinking, input.ply, ply, room, view]);

  useEffect(() => {
    const focused = document.activeElement;
    if (hinted >= 0 && focused?.matches(":focus-visible") && grid.current?.contains(focused)) {
      grid.current.querySelector<HTMLButtonElement>('[data-cell="' + hinted + '"]')?.focus({preventScroll:true});
    }
  }, [hinted]);

  function clear() {
    if (pointer.current) {
      pointer.current = null;
      suppress.current = true;
    }
    patch({ choice: -1, hover: -1, thinking: false, advice: -1, drag: null });
  }
  function hint() {
    if (room || !active) return;
    if (input.thinking || advice >= 0) clear();
    else patch({ choice: -1, thinking: true, hover: -1, drag: null });
  }
  function take(cell: number) {
    if (!active) return;
    if (reversi) {
      if (placements.some(m => m.cell === cell)) play(cell);
    } else if (landing(cell)) {
      play(selected * 64 + cell);
    } else if (origin(cell)) {
      patch({ choice: selected === cell ? -1 : cell, thinking: false, advice: -1, drag: null });
    } else if (chain < 0) clear();
  }
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (!active || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === "escape" || (k === "h" && !room)) {
      e.preventDefault();
      if (!e.repeat) { if (k === "escape") clear(); else hint(); }
      return;
    }
    const x = k === "arrowright" ? 1 : k === "arrowleft" ? -1 : 0;
    const y = k === "arrowdown" ? 1 : k === "arrowup" ? -1 : 0;
    if (x || y) {
      e.preventDefault();
      const i = order[cursor];
      const cell = order[((row(i) + 8 + y) % 8) * 8 + (column(i) + 8 + x) % 8];
      patch({ cursor: cell, hover: cell });
      grid.current?.querySelector<HTMLButtonElement>('[data-cell="' + cell + '"]')?.focus({preventScroll:true});
    } else if ((k === "enter" || k === " ") &&
        (e.target === document.body || grid.current?.contains(e.target as Node))) {
      e.preventDefault();
      if (!e.repeat) take(cursor);
    }
  });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => key(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  function press(e: PointerEvent<HTMLButtonElement>, cell: number) {
    if (!e.isPrimary || e.button !== 0) return;
    pointer.current = null;
    suppress.current = false;
    if (!active) return;
    if (reversi) { patch({hover:cell}); return; }
    if (!origin(cell)) return;
    pointer.current = { id: e.pointerId, cell, x: e.clientX, y: e.clientY, ply, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function cellUnder(e: PointerEvent) {
    const rect = grid.current!.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) * 8 / rect.width);
    const y = Math.floor((e.clientY - rect.top) * 8 / rect.height);
    return x < 0 || y < 0 || x >= 8 || y >= 8 ? -1 : order[y * 8 + x];
  }
  function drag(e: PointerEvent) {
    const start = pointer.current;
    if (!start || e.pointerId !== start.id || start.ply !== ply || !active) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 6) return;
    start.moved = true;
    patch({ choice: start.cell, drag: { cell: start.cell, dx, dy, over: cellUnder(e) }, thinking: false, advice: -1 });
  }
  function release(e: PointerEvent, cancel = false) {
    const start = pointer.current;
    if (!start || start.id !== e.pointerId) return;
    pointer.current = null;
    if (!start.moved) return;
    suppress.current = true;
    patch({ drag: null });
    if (cancel || !active || start.ply !== ply) return;
    const cell = cellUnder(e);
    const move = start.cell * 64 + cell;
    if (cell >= 0 && jumps.includes(move)) {
      patch({ dragged: move });
      play(move);
    }
  }

  function detail() {
    if (message) return message;
    if (room?.timedOut) return "Time’s up";
    if (done) return result(view, counts);
    if (props.pending) return "Playing…";
    if (input.thinking) return "Looking for a move…";
    if (!active && !props.obscured) {
      if (reversi?.passed) return "No legal move. You pass.";
      if (chain >= 0) return "Another jump with the same piece.";
      return solo ? "Thinking…" : "Waiting for your friend…";
    }
    if (reversi) {
      if (preview) {
        if (preview.cell === hinted && [0,7,56,63].includes(hinted)) return "Take the corner. It can’t be flipped.";
        return "Flip " + quantity(preview.flips.length, "disc") + " with this move.";
      }
      if (reversi.passed) return names[reversi.passed - 1] + " must pass. Play again.";
      return "Place a " + color(turn) + " disc on a dot.";
    }
    if (advice >= 0) {
      if (board[advice >> 6] <= 2 && (hinted < 8 || hinted >= 56)) return "Reach the star to crown a king!";
      return mustJump ? "Jump to the star." : "Try moving to the star.";
    }
    if (chain >= 0) return "Jump again with the same piece.";
    if (mustJump) return selected < 0 ? "Jump required! Pick a marked piece." : "Jump to a marked square.";
    if (selected >= 0) return "Move to a marked square.";
    return "Choose a " + color(turn) + " piece.";
  }

  const last = checkers?.last;
  const placed = reversi?.last;
  return <main className={"strategy disc-match " + game + "-match"}>
    <StrategyTitle game={game} code={room?.code} solo={solo} difficulty={difficulty} round={round}/>
    <div className="strategy-stage">
      <div className="disc-frame">
        <div role="group" aria-label={games[game].title + " board"} ref={grid}
          className="disc-grid" data-turn={turn} data-moves={ply} data-active={active}
          data-starter={starter} data-rotated={rotated} onPointerMove={drag}
          onPointerUp={e => release(e)} onPointerCancel={e => release(e, true)} onLostPointerCapture={e => release(e, true)}
          onPointerLeave={() => { if (input.hover >= 0) patch({hover:-1}); }}>
          {order.map(i => {
            const piece = board[i], seat = checkerOwner(piece);
            const source = active && origin(i);
            const option = placements.find(m => m.cell === i);
            const target = active && (landing(i) || !!option);
            const chosen = active && i === selected;
            const latest = last?.to === i || placed?.cell === i;
            const flips = placed?.flips.includes(i);
            const over = !!preview?.flips.includes(i);
            const suggested = i === hinted && target;
            const held = input.drag?.cell === i ? input.drag : null;
            const classes = ["disc-cell", (row(i) + column(i)) % 2 ? "shade" : "",
              source ? "source" : "", source && mustJump ? "forced" : "", target ? "target" : "",
              chosen ? "chosen" : "", latest ? "latest" : "", last?.from === i ? "departed" : "",
              over ? "preview" : "", suggested ? "suggested" : "", held ? "held" : "",
              target && (i === input.drag?.over || i === preview?.cell) ? "aim" : "",
            ].filter(Boolean).join(" ");
            const subject = !piece ? "empty" : names[seat - 1] + ", " + color(seat) +
              (piece > 2 ? " king" : checkers ? " checker" : " disc");
            const action = chosen ? ", selected" : source ? mustJump ? ", must capture" : ", can move" :
              target ? option ? ", flips " + quantity(option.flips.length, "disc") :
              mustJump ? ", jump here" : ", move here" : "";
            const style: CSSProperties & Record<string, string> = {};
            if (held) style.transform = "translate(" + held.dx + "px," + held.dy + "px) scale(1.12)";
            else if (last?.to === i) {
              const direction = rotated ? -100 : 100;
              style["--from-x"] = (column(last.from) - column(i)) * direction + "%";
              style["--from-y"] = (row(last.from) - row(i)) * direction + "%";
            } else if (placed && flips) {
              const distance = Math.max(Math.abs(row(i) - row(placed.cell)), Math.abs(column(i) - column(placed.cell)));
              style["--flip-delay"] = (40 + distance * 46) + "ms";
            }
            const effect = !input.animate ? "" : flips ? " turning" : latest ?
              checkers ? (input.landed ? " dropping" : " sliding") + (last?.crowned ? " crowned" : "") : " dropping" : "";
            return <button key={i} className={classes} data-cell={i} data-piece={piece}
              tabIndex={active && i === cursor ? 0 : -1} aria-disabled={!source && !target}
              aria-pressed={source ? chosen : undefined}
              aria-label={square(i) + ", " + subject + action + (latest ? ", last move" : "") + (suggested ? ", hint" : "")}
              onPointerDown={e => press(e, i)}
              onPointerEnter={e => { if (active && reversi && e.pointerType !== "touch") patch({hover:i}); }}
              onFocus={() => patch({cursor:i, hover:i})}
              onBlur={() => { if (input.hover === i) patch({hover:-1}); }}
              onClick={e => { if (!suppress.current || !e.detail) take(i); }}>
              {piece > 0 && <span key={latest || flips ? ply : "still"} className={"disc-token" + effect} style={style}>
                {flips && input.animate && <span className="disc-before">
                  <DiscPiece game={game} seat={3 - seat} starter={starter}/>
                </span>}
                <DiscPiece game={game} seat={seat} starter={starter} king={piece > 2}/>
              </span>}
              {last?.captured === i && input.animate && input.taken > 0 && <span className="disc-token taken">
                <DiscPiece game={game} seat={checkerOwner(input.taken)} starter={starter} king={input.taken > 2}/>
              </span>}
              {target && (preview?.cell === i ? <span className="disc-token disc-ghost">
                <DiscPiece game={game} seat={turn} starter={starter}/>
              </span> : suggested ? <Star className="disc-star" aria-hidden fill="#fff" strokeWidth={2.4}/> :
                <span className="disc-dot" aria-hidden/> )}
            </button>;
          })}
          {reversi && [1,2,3,4].map(n => <i className={"disc-pin pin-" + n} aria-hidden key={n}/>)}
        </div>
      </div>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <section className="disc-scores" aria-label="Players">
        {names.map((name,i) => {
          const seat = i + 1;
          const kings = checkers ? board.filter(p => p === seat + 2).length : 0;
          const up = rotated ? seat === 2 : seat === 1;
          const Direction = up ? ArrowUp : ArrowDown;
          return <div key={seat} className="disc-player"
            aria-current={!closed && (done ? view.winner : turn) === seat || undefined}>
            <DiscPiece game={game} seat={seat} starter={starter}/>
            <div className="disc-name">
              <strong>{name}<span className="sr-only">, {color(seat)}</span>
                {checkers && <Direction aria-label={up ? "Moves up" : "Moves down"} strokeWidth={3}/>}</strong>
              <span><Trophy size={14}/>{quantity(scores[i], "win")}
                {kings > 0 && <><Crown size={15} fill="#ffd854"/>{kings}<span className="sr-only">{kings === 1 ? " king" : " kings"}</span></>}
              </span>
            </div>
            <b key={counts[i]}>{counts[i]}<span className="sr-only">{checkers ? " piece" : " disc"}{counts[i] === 1 ? "" : "s"}</span></b>
          </div>;
        })}
      </section>
      <TurnNotice title={title} detail={detail()} win={won} offline={props.offline}/>
      <div className="strategy-tools">
        {!room && !closed && !done && <button className="tool hint" onClick={hint}
          aria-pressed={input.thinking || advice >= 0} title="Show a suggested move (H)" disabled={!active}>
          <Lightbulb fill={input.thinking || advice >= 0 ? "#ffda62" : "none"}/>Hint
        </button>}
        {tools}
      </div>
    </div>
  </main>;
}
