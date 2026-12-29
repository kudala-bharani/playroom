import { ScoresButton } from "./Strategy";
import { roomName } from "../lib/online";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Bot, CircleHelp, Globe2, LayoutGrid, RotateCcw, Trophy, Undo2, UsersRound } from "lucide-react";
import { Board, Piece } from "./Board";
import { games, rewind, type LocalMatch } from "../lib/local";
import type { ClassicRoom as Room } from "../lib/online";
import type { Position } from "../lib/rules.js";
import { cue } from "../lib/sounds";

function landingDelay(game: string, cell: number) {
  if (game !== "four" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
  return Math.round(Math.sqrt(84 + Math.floor(cell / 7) * 84) * 14);
}

function useFeedback(position: Position, lost: boolean) {
  const count = position.board.filter(Boolean).length;
  const previous = useRef(count);
  useEffect(() => {
    const added = count > previous.current;
    previous.current = count;
    if (!added) return;
    const { game, last, winner, board } = position;
    const delay = landingDelay(game, last);
    const hit = window.setTimeout(() => cue(game === "four" ? "chip" : "pop", board[last] === 1 ? 1 : .82), delay);
    const celebrate = winner && !lost ? window.setTimeout(() => cue("win"), delay + 180) : undefined;
    return () => { window.clearTimeout(hit); window.clearTimeout(celebrate); };
  }, [count, position, lost]);
}

export function Confetti() {
  const colors = ["#ff6856", "#ffcf46", "#a489ff", "#568cff", "#45c7a1"];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({length: 42}, (_, i) =>
        <i key={i} style={{
          left: (i%2 === 0 ? "8%" : "92%"), background: colors[i%colors.length],
          "--travel": (i % 2 === 0 ? -1 : 1) * ((i * 101 % 310) - 70) + "px",
          "--lift": -(i * 29 % 250 + 90) + "px",
          "--spin": 400 + (i*73%560) + "deg",
          animationDelay: 220 + (i * 23 % 300) + "ms",
          animationDuration: 1400 + (i * 71 % 800) + "ms",
        } as CSSProperties}/>)}
    </div>
  );
}

interface Props {
  local: LocalMatch | null;
  room: Room | null;
  pending: boolean;
  reconnecting: boolean;
  expired: boolean;
  error: string;
  move: (move: number) => void;
  again: () => void;
  undo: () => void;
  home: () => void;
  rules: () => void;
}

export function Match({ local, room, pending, reconnecting, expired, error, move, again, undo, home, rules }: Props) {
  const match = room || local!;
  const { round, scores } = match;
  const position = room ? room.position : local!.history.at(-1)!;
  const { game, turn, winner, draw } = position;
  const solo = local?.mode === "solo";
  const ended = !!winner || draw;
  const seat = room?.seat ?? 1;
  const closed = room?.status === "closed" || expired;
  const names = room ? [roomName(room,1),roomName(room,2)] :
    solo ? ["You", "Computer"] : ["Player 1", "Player 2"];
  const offline = room && !!seat && !room.online[2 - seat];
  const mine = !room && !solo || turn === seat;
  const voted = room?.rematch[seat-1];
  const otherVoted = room?.rematch[2-seat];
  const lost = (solo || !!room) && !!winner && winner !== seat;
  const celebrate = winner !== 0 && !lost;
  const myWin = winner === seat && (solo || !!room);
  const canUndo = local && rewind(local) !== local && !ended;
  const ModeIcon = room ? Globe2 : solo ? Bot : UsersRound;
  const mode = room ? "Room " + room.code : solo ? "Solo · " + local.difficulty : "Two players";
  let status = turn === seat && (solo || room) ? "Your turn" : names[turn - 1] + "’s turn";
  if (solo && turn === 2) status = "Computer is thinking…";
  if (winner) status = myWin ? "You win!" : names[winner - 1] + " wins!";
  if (draw) status = "It’s a draw!";
  if (room?.timedOut) status += " Time’s up.";
  if (room && pending && !ended) status = "Sending move…";
  if (reconnecting && !closed) status = "Reconnecting…";
  if (closed && !ended) status = expired ? "Room expired" : room?.left === seat ? "Room closed" : "Your friend left";
  useFeedback(position, lost);

  // On a shared screen a second tap while a piece is falling would otherwise
  // play on behalf of the next player. Undo stays available during the drop.
  const [falling, setFalling] = useState(false);
  const release = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(release.current), []);
  function place(value: number) {
    if (falling) return;
    if (local?.mode === "local" && game === "four") {
      const cell = position.board.findLastIndex((owner, i) => !owner && i % 7 === value);
      const delay = landingDelay(game, cell);
      if (delay) {
        setFalling(true);
        release.current = window.setTimeout(() => setFalling(false), delay);
      }
    }
    move(value);
  }

  return (
    <main className={`match match-${game}`}>
      <section className="match-title">
        <h1>{games[game].title}</h1>
        <p><ModeIcon size={18}/>{mode}</p>
      </section>
      <section className="scores" aria-label="Scoreboard">
        {([1,2] as const).map(player => {
          const active = !closed && !draw && (winner || turn) === player;
          return (
            <div key={player} className={`player player-${player}${active ? " active" : ""}`}>
              <span className="symbol"><Piece game={game} player={player}/></span>
              <span>{names[player-1]}<span className="sr-only"> as {games[game].pieces[player-1]} </span></span>
              <strong>{scores[player-1]}</strong>
            </div>
          );
        })}
        <div className="tally"><b>Round {round}</b><span>{scores[2]} {scores[2] === 1 ? "draw" : "draws"}</span></div>
      </section>
      <div className="match-body">
        {celebrate && <Confetti/>}
        <Board key={round} position={position} disabled={!mine || pending || reconnecting || closed || falling} onMove={place}/>
      </div>
      <div className={`turn${ended ? " result" : ""}`} role="status">
        {celebrate && <Trophy size={28} fill="#ffcf46"/>}
        {status}
      </div>
      {room && !expired && (
        <div className="other-status" aria-live="polite">
          {closed ? ended && "Room closed" :
            error || (offline ? "Your friend is offline. Their seat is saved." :
              voted ? "Waiting for your friend…" : otherVoted ? "Your friend wants a rematch!" : "")}
        </div>
      )}
      <div className="match-actions">
        {closed ? <button className="pill dark" onClick={home}><LayoutGrid size={19}/> All games</button>
        : ended ? room && (!seat || room.seriesOver || room.needsLineup) ? <ScoresButton room={room} open={again}/> : (
          <button className="pill dark" onClick={again} disabled={pending || voted || reconnecting}>
            <RotateCcw size={20}/>{room ? (voted ? "Rematch requested" : otherVoted ? "Accept rematch" : "Rematch") : "Play again"}
          </button>
        ) : <>
          {local && <button className="tool" disabled={!canUndo} onClick={undo}><Undo2/>Undo</button>}
          {local && <button className="tool" disabled={local.history.length === 1} onClick={again}><RotateCcw/>Restart</button>}
          <button className="tool" onClick={rules}><CircleHelp/>How to play</button>
        </>}
      </div>
    </main>
  );
}
