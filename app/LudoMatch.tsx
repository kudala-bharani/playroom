import { ScoresButton } from "./Strategy";
import { roomName } from "../lib/online";
import { useEffect, useRef, useState } from "react";
import {
  Bot, Check, CircleHelp, Globe2, House, LayoutGrid, LoaderCircle, MousePointerClick,
  RotateCcw, Trophy, UsersRound, WifiOff,
} from "lucide-react";
import { colorsFor, type LudoPosition } from "../lib/ludo.js";
import type { LocalLudo, LudoAction } from "../lib/ludoLocal";
import type { LudoRoom } from "../lib/online";
import { cue } from "../lib/sounds";
import { LudoBoard, PawnIcon, ludoColor, ludoMoveDuration } from "./LudoBoard";
import { botPositions, seatName } from "../lib/seats.js";
import { Confetti } from "./Match";

type Phase = "ready" | "rolling" | "moving";
type Playback = { latest: LudoPosition; before: LudoPosition; phase: Phase };

// The room stays authoritative even while the die tumbles. A new server
// snapshot can skip a missed animation without re-playing a roll or a move.
function usePlayback(position: LudoPosition) {
  const [frame, setFrame] = useState<Playback>({ latest: position, before: position, phase: "ready" });
  const { latest, before, phase } = frame;
  if (latest.rolls !== position.rolls || latest.die !== position.die) {
    const rolled = position.rolls > latest.rolls;
    setFrame({ latest: position, before: latest, phase: rolled ? "rolling" : position.rolls ? "moving" : "ready" });
  }
  useEffect(() => {
    if (frame.phase === "ready") return;
    const rolling = frame.phase === "rolling";
    const travel = ludoMoveDuration(frame.latest);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      const next = rolling && travel && !reduced ? "moving" : "ready";
      if (rolling) cue("pop", 1.1);
      if (next === "ready" && travel) cue(frame.latest.winner ? "win" : "chip");
      setFrame({ ...frame, phase: next });
    }, reduced ? 0 : rolling ? 240 : travel);
    return () => window.clearTimeout(timer);
  }, [frame]);
  return { phase, board: phase === "rolling" ? before : latest };
}

const faces = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function Die({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 72 76" className={"ludo-die" + (rolling ? " tumbling" : "")}>
      <rect x="3" y="8" width="66" height="65" rx="15" fill="#c6c0e2" stroke="#201f2f" strokeWidth="3.2"/>
      <rect x="3" y="2" width="66" height="65" rx="15" fill="#fffefa" stroke="#201f2f" strokeWidth="3.2"/>
      {faces[value].map(i => <circle key={i} cx={19+(i%3)*17} cy={17+Math.floor(i/3)*17}
        r={value === 1 ? 8.5 : 5.6} fill={value === 1 ? "#f55445" : "#201f2f"}/>)}
    </svg>
  );
}

function describe(position: LudoPosition, names: string[], myTurn: boolean) {
  const { last, winner } = position;
  if (winner) return "All four pawns are home!";
  if (!last) return "Roll a six to leave the yard";
  const who = names[last.seat - 1];
  const roll = who + " rolled a " + last.die;
  if (last.reason === "choose") return myTurn ? "Rolled " + last.die + " · Tap a glowing pawn" : roll + " · Choosing…";
  if (last.reason === "triple") return "Three sixes! Turn skipped";
  if (last.reason === "pass") return roll + " · No move";
  if (last.captured.length) return last.captured.length === 1 ?
    "Capture! One extra roll" : last.captured.length + " captured! One extra roll";
  if (last.to === 56) return "Pawn home! One extra roll";
  if (last.die === 6) return roll + " · Extra roll";
  return roll;
}

interface Props {
  local: LocalLudo | null;
  room: LudoRoom | null;
  pending: boolean;
  reconnecting: boolean;
  expired: boolean;
  error: string;
  act: (action: LudoAction) => void;
  again: () => void;
  home: () => void;
  rules: () => void;
}

export function LudoMatch({ local, room, pending, reconnecting, expired, error, act, again, home, rules }: Props) {
  const { position, bots, scores, round } = room || local!;
  const { count, last, die } = position;
  const { board, phase } = usePlayback(position);
  const ready = phase === "ready";
  const winner = ready && position.winner;
  const closed = room?.status === "closed" || expired;
  const solo = local?.mode === "solo";
  const humans = count - bots;
  const you = room?.seat ?? (solo ? 1 : 0);
  const colors = colorsFor(count);
  const botSeats = room?.botSeats ?? botPositions(count, bots);
  const names = colors.map((_, i) =>room && !botSeats.includes(i+1) ? roomName(room,i+1,true,"Player "+(i+1)) : seatName(i+1, you, botSeats));
  const turn = ready ? position.turn : last?.seat ?? position.turn;
  const bot = botSeats.includes(turn);
  const mine = !bot && (!room || turn === you);
  const canAct = ready && mine && !winner && !closed && !pending && !reconnecting;
  const yourVote = room?.rematch[you - 1];
  const votes = room?.rematch.filter(Boolean).length ?? 0;
  const mode = room ? "Room " + room.code : solo ? "Solo" : "Same device";
  const ModeIcon = room ? Globe2 : solo ? Bot : UsersRound;
  const name = names[turn - 1];
  const turnText = name === "You" ? "Your turn" : name + "’s turn";
  const title = closed ? expired ? "Room expired" : "Room closed" :
    winner ? winner === you ? "You win!" : names[winner - 1] + " wins!" : turnText;
  const detail = closed ? expired ? "Start a new room to play again." :
    (room?.left ? names[room.left - 1] + " left the game." : "This game has ended.") :
    reconnecting ? "Reconnecting…" : winner && votes ? votes + " of " + humans + " ready to play again" :
    phase === "rolling" ? "Rolling…" : describe(position, names, mine);
  const controls = useRef<HTMLDivElement>(null);
  const dice = useRef<HTMLButtonElement>(null);

  // Keep repeated keyboard play easy after a move removes its own button.
  useEffect(() => {
    if (!canAct) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          document.querySelector("dialog[open]")) return;
      if (die && ["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key) &&
          !document.activeElement?.hasAttribute("data-pawn")) {
        event.preventDefault();
        controls.current?.querySelector<HTMLButtonElement>("[data-pawn]")?.focus();
      } else if (!die && event.code === "Space" && document.activeElement === document.body) {
        event.preventDefault();
        dice.current?.click();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [die, canAct]);

  return (
    <main className="ludo-match" ref={controls}>
      <div className="ludo-title">
        <h1>Ludo</h1>
        <p><ModeIcon size={17}/>{mode}<i/>Round {round}</p>
      </div>
      <div className="ludo-field">
        <LudoBoard position={board} disabled={!canAct || !die} onMove={act}/>
        {!!winner && !closed && <Confetti/>}
      </div>
      <section className="ludo-players" aria-label="Players">
        {names.map((player, i) => {
          const active = !closed && turn === i + 1;
          const homeCount = board.pawns[i].filter(step => step === 56).length;
          return <div key={i} className={`ludo-player color-${colors[i]}${active ? " active" : ""}`}
            aria-current={active ? "true" : undefined}>
            <span className="ludo-avatar"><PawnIcon color={colors[i]}/></span>
            <strong>{player}<span className="sr-only">, {ludoColor(colors[i])}</span></strong>
            {room && !closed && !room.online[i] && <WifiOff className="is-away" size={16} aria-label="Disconnected"/>}
            {!!scores[i] && <span className="ludo-wins"><Trophy size={16} fill="#ffda65"/>{scores[i]}<span className="sr-only"> wins</span></span>}
            <span className="ludo-home"><House size={16}/>{homeCount}/4<span className="sr-only"> home</span></span>
          </div>;
        })}
      </section>
      <div className="ludo-controls">
        <div className="ludo-status" role="status" aria-atomic="true">
          <h2>{!!winner && !closed && <Trophy size={26} fill="#ffda65"/>}{title}</h2>
          <p>{detail}</p>
        </div>
        {closed ? <button className="pill dark wide" onClick={home}><LayoutGrid size={20}/>All games</button> :
          winner ? room && (!room.seat || room.seriesOver || room.needsLineup) ? <ScoresButton room={room} open={again}/> : <button className="pill dark wide" onClick={again} disabled={reconnecting || pending || yourVote}>
            {yourVote ? <><Check size={22}/>Ready</> : <><RotateCcw size={20}/>Play again</>}
          </button> :
          <button className="ludo-roll" ref={dice} disabled={!canAct || !!die} onClick={() => act("roll")}>
            <Die value={last?.die ?? 5} rolling={phase === "rolling"}/>
            <span>
              {!mine && ready ? <><LoaderCircle className="spin" size={20}/>{bot ? "Thinking…" : "Waiting…"}</> :
                !ready || pending ? phase === "moving" || die && pending ? "Moving…" : "Rolling…" :
                die ? <><MousePointerClick size={21}/>Pick a pawn</> : "Roll dice"}
            </span>
          </button>}
        {error && !closed && <p role="alert">{error}</p>}
      </div>
      <div className="ludo-tools">
        {!room && !winner && <button className="tool" onClick={again}><RotateCcw/>Restart</button>}
        <button className="tool" onClick={rules}><CircleHelp/>How to play</button>
      </div>
    </main>
  );
}
