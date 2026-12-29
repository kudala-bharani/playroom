import { roomName } from "../lib/online";
import { useEffect, useMemo, useState } from "react";
import { CircleHelp, Plus, RotateCcw, Undo2 } from "lucide-react";
import { previousDiscTurn } from "../lib/discLocal.js";
import { isBrainGame, readSession, writeSession, type Scores } from "../lib/local";
import { advanceBot, loadRound, localBots, newRound, playRound, publicBoard } from "../lib/packLocal";
import type { TurnLaunch } from "../lib/launch";
import type { TurnMove, TurnRoom } from "../lib/online";
import { seatName } from "../lib/seats.js";
import { Confirm, Dialog } from "./Dialogs";
import { ResultAction } from "./Strategy";
import type { ArcadeActions } from "./Arcade";
import { DiscMatch } from "./DiscMatch";
import { requestDiscMove } from "./discAdvice";
import { LinesMatch } from "./LinesMatch";
import { LaddersMatch } from "./LaddersMatch";
import { HangmanMatch } from "./HangmanMatch";
import { SecretHangman } from "./SecretHangman";
import { AngleMatch } from "./AngleMatch";
import { QuizMatch } from "./QuizMatch";

type Props = ArcadeActions & {
  options: TurnLaunch | null;
  room: TurnRoom | null;
  play: (move: TurnMove) => Promise<void>;
  progress: (started: boolean) => void;
};

export default function PackMatch({ options, room, play: send, progress, ...actions }: Props) {
  const [match, setMatch] = useState(() => {
    if (!options) return null;
    return (options.resume && loadRound(options, readSession(options.game))) || newRound(options);
  });
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const { round, scores } = room ?? match!;
  const view = useMemo(() => room?.position ?? publicBoard(match!.position), [room?.position, match]);
  const { winner, draw, moves, turn, game } = view;
  const id = room ? [room.code,room.night?.stage,room.seat,round].join(".") : match!.id;
  const puzzle = isBrainGame(game);
  const secret = view.game === "hangman" && "phase" in view ? view : null;
  const locked = !!secret && secret.phase !== "setting";
  const solo = options?.mode === "solo";
  const disc = view.game === "checkers" || view.game === "reversi" ? view : null;
  const undoTo = useMemo(() => !room && disc ? previousDiscTurn(disc, solo) : null, [room, disc, solo]);
  const difficulty = options && "difficulty" in options ? options.difficulty : options && "level" in options ? options.level : "medium";
  const botSeats = options ? localBots(options) : room?.game === "ladders" ? room.botSeats : [];
  const mine = room ? turn === room.seat : !botSeats.includes(turn);
  const closed = actions.expired || room?.status === "closed";
  const offline = !!room && room.online.some((online, i) => !online && i + 1 !== room.seat);
  const obscured = actions.obscured || confirm;
  const done = !!winner || draw;
  const won = !!winner && !closed && (room ? room.seat === winner : !botSeats.includes(winner));
  const active = mine && !obscured && !done && !closed && !actions.pending && !actions.reconnecting;
  const message = closed ? actions.expired ? "This room expired." : "A player left the room." :
    actions.reconnecting ? "Reconnecting…" : actions.error ||
    (offline ? room?.game === "ladders" || (secret && secret.count > 2) ? "A player is offline." : "Your friend is offline." :
      room?.rematch[room.seat-1] ? "Waiting for the other players…" :
      room?.rematch.some(Boolean) ? "Play again?" : "");
  function name(seat: number) {
    if (game === "ladders") return room && !botSeats.includes(seat) ? roomName(room,seat,true,"Player "+seat) : seatName(seat, room?.seat ?? (solo ? 1 : 0), botSeats);
    if (room) return roomName(room,seat);
    if (solo) return seat === 1 ? "You" : "Computer";
    return "Player " + seat;
  }
  const title = closed ? "Room closed" : done ?
    draw ? (solo && puzzle ? "Round over" : "It’s a tie!") :
      name(winner) === "You" ? "You win!" : name(winner) + " wins!" :
    name(turn) === "You" ? "Your turn" : name(turn) + "’s turn";

  useEffect(() => {
    if (match) writeSession(game, JSON.stringify(match));
  }, [game, match]);
  useEffect(() => {
    progress(!done && (moves.length > 0 || editing || locked));
  }, [done, editing, locked, moves.length, progress]);
  useEffect(() => {
    if (!match || done || obscured || mine) return;
    if (disc) return requestDiscMove(disc, difficulty, move => {
      const next = playRound(match, move, true);
      setMatch(old => old === match ? next : old);
    }, 610);
    const timer = window.setTimeout(() => {
      const next = advanceBot(match);
      setMatch(old => old === match ? next : old);
    }, game === "ladders" ? 1800 : 740);
    return () => window.clearTimeout(timer);
  }, [match, done, game, obscured, mine, disc, difficulty]);

  function play(move: TurnMove) {
    if (!active) return;
    if (room) void send(move);
    else if (match) {
      const next = playRound(match, move);
      setMatch(old => old === match ? next : old);
    }
  }
  function restart() {
    if (!match || !options) return;
    setConfirm(false);
    setEditing(false);
    setMatch(newRound(options, match));
  }
  const tools = <>
    {disc && match && !done && <button className="tool undo" disabled={!undoTo} onClick={() => {
      if (undoTo) setMatch({ ...match, position: undoTo });
    }}><Undo2/>Undo</button>}
    {done || closed ? <ResultAction room={room} closed={closed} actions={{ ...actions, again: room ? actions.again : restart }}/> :
      !room && (!secret || locked) && <button className="tool" onClick={() => setConfirm(true)}>
        {puzzle ? <><Plus/>{secret ? "New word" : "New puzzle"}</> : <><RotateCcw/>Restart</>}
      </button>}
    <button className="tool help" aria-label="How to play" onClick={actions.rules}><CircleHelp/></button>
  </>;
  const controls = {
    round, title, won, active, closed, done, message, offline: !closed && (offline || actions.reconnecting),
    pending: actions.pending, obscured, play, tools, editing: setEditing, id, solo,
    bots: botSeats.length, botSeats, difficulty,
  };
  const pair = { ...controls, scores: scores as Scores };
  return <>
    {view.game === "ladders" ? <LaddersMatch key={id} view={view} {...controls} scores={scores} room={room?.game === "ladders" ? room : null}/> :
     view.game === "checkers" || view.game === "reversi" ?
       <DiscMatch key={id} view={view} {...pair} room={room?.game === "checkers" || room?.game === "reversi" ? room : null}/> :
     view.game === "lines" ? <LinesMatch key={id} view={view} {...pair} room={room?.game === "lines" ? room : null}/> :
     view.game === "hangman" ? "phase" in view ?
       <SecretHangman key={id} {...controls} view={view} scores={scores} room={room?.game === "hangman" && "joined" in room ? room : null}/> :
       <HangmanMatch key={id} view={view} {...pair} room={room?.game === "hangman" && !("joined" in room) ? room : null}/> :
     view.game === "angle" ? <AngleMatch key={id} view={view} {...pair} room={room?.game === "angle" ? room : null}/> :
     <QuizMatch key={id} view={view} {...pair} room={room?.game === "quiz" ? room : null}/>}
    {confirm && <Dialog close={() => setConfirm(false)}>
      <Confirm online={false} secret={!!secret} puzzle={puzzle} restart close={() => setConfirm(false)} proceed={restart}/>
    </Dialog>}
  </>;
}
