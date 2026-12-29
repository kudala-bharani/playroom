import { useTimer } from "./useTimer";
import { useRecord } from "./useRecord";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { CircleHelp, Clock3, Eraser, Lightbulb, Pause, Pencil, Plus, Trophy, XCircle } from "lucide-react";
import { readSession, writeSession } from "../lib/local";
import { candidates, sudokuHint, sudokuView, type SudokuHint } from "../lib/sudoku.js";
import { formatTime, pencil, prune, readBook } from "../lib/pencil";
import type { LocalSudoku } from "../lib/arcadeLocal";
import type { SudokuRoom } from "../lib/online";
import { Confetti } from "./Match";
import { DuelScores, playerName, roomStatus, type ArcadeActions } from "./Arcade";
import { ResultAction, StrategyTitle, TurnNotice, useMoveSound } from "./Strategy";
import { SudokuBoard, digits } from "./SudokuBoard";

type Props = ArcadeActions & {
  local: LocalSudoku | null;
  room: SudokuRoom | null;
  act: (move: number) => void;
  notesChanged: (marked: boolean) => void;
};

export function SudokuMatch({ local, room, act, notesChanged, ...actions }: Props) {
  const { scores, round } = room ?? local!;
  const view = useMemo(() => room?.position ?? sudokuView(local!.position), [local, room?.position]);
  const { board, level, solo, turn, winner, draw, attempts, wrong, mistakes, bonus, points } = view;
  const finished = !!winner || draw;
  const won = !!winner && (!room || winner === room.seat);
  const { closed, offline, message } = roomStatus(room, actions);
  const id = (room ? room.code + "." + round + "." + room.seat : local!.mode) + "." + view.givens.join("");
  const [initial] = useState(() => readBook(readSession("sudoku.notes"), id, board));
  const [pencils, setPencils] = useState(initial.marks);
  const marks = useMemo(() => prune(board, pencils), [board, pencils]);
  const [selected, setSelected] = useState(initial.selected);
  const [noting, setNoting] = useState(0);
  const [hint, setHint] = useState<SudokuHint | null>(null);
  const [paused, setPaused] = useState(solo && !finished && initial.paused);
  const field = useRef<HTMLDivElement>(null);
  const player = room?.seat || turn;
  const noteMode = noting === player;
  const mine = !room || turn === room.seat;
  const disabled = paused || actions.obscured || finished || closed;
  const available = !disabled && !actions.pending && !actions.reconnecting && mine;
  const editable = available && board[selected] === 0;
  const page = marks[player - 1];
  const seconds = useTimer(initial.seconds, solo && !disabled);
  const best = useRecord("playroom.sudoku.best." + level, solo && finished ? seconds : null, true);
  const allowed = candidates(board, selected);
  const remaining = board.filter(n => !n).length;

  useMoveSound(attempts, won, !!bonus || !wrong);
  useEffect(() => { notesChanged(marks.some(page => page.some(Boolean))); }, [marks, notesChanged]);
  useEffect(() => {
    writeSession("sudoku.notes", JSON.stringify({ id, marks, selected, seconds, paused }));
  }, [id, marks, selected, seconds, paused]);

  function select(i: number) {
    if (disabled) return;
    setSelected(i);
    setHint(null);
  }
  function toggleNotes() {
    if (!available) return;
    setHint(null);
    setNoting(noteMode ? 0 : player);
  }
  function enter(digit: number) {
    if (!editable) return;
    if (!digit || noteMode) {
      if (digit && !allowed.includes(digit)) return;
      setPencils(pencil(marks, player, selected, digit));
    } else if (board.filter(n => n === digit).length < 9) {
      act(selected * 10 + digit);
      setNoting(0);
    }
    setHint(null);
  }
  function showHint() {
    if (!local || !solo || !available) return;
    const next = sudokuHint(local.position);
    if (next) {
      setNoting(0);
      setHint(next);
      setSelected(next.index);
    }
  }
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || actions.obscured) return;
    if (solo && e.key.toLowerCase() === "p" && !finished && !e.repeat) {
      setPaused(!paused);
      return;
    }
    if (disabled) return;
    const offsets: Record<string, number> = { ArrowUp: -9, ArrowRight: 1, ArrowDown: 9, ArrowLeft: -1 };
    const offset = offsets[e.key];
    if (offset) {
      const next = (selected + 81 + offset) % 81;
      select(next);
      field.current?.querySelector<HTMLButtonElement>('[data-cell="' + next + '"]')?.focus({ preventScroll: true });
    } else if (e.repeat) return;
    else if (/^[1-9]$/.test(e.key)) enter(Number(e.key));
    else if (e.key === "Delete" || e.key === "Backspace") enter(0);
    else if (e.key.toLowerCase() === "n") toggleNotes();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => key(event);
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  const title = closed ? "Room closed" : finished ?
    solo ? "Puzzle solved!" : draw ? "It’s a tie!" : won && room ? "You win!" : playerName(winner, room) + " wins!" :
    room ? mine ? "Your turn" : playerName(turn,room)+"’s turn" : "Player " + turn + "’s turn";
  const prior = playerName(3 - turn, room);
  const detail = message || (finished ? solo ? "You filled every square in " + formatTime(seconds) + "." :
    "Final score  " + points[0] + " – " + points[1] :
    wrong ? prior + " missed. Turn passed." : bonus ? prior + " scored " + (bonus+1) + " points (" + bonus + " bonus)." :
    attempts ? remaining + (remaining === 1 ? " square left" : " squares left") : "Earn a point for each correct digit.");
  const feedback = hint ? hint.reason : paused ? "Your timer is paused." :
    noteMode ? "Tap a number to add or remove a note." :
    wrong && selected === view.last ? "Try another digit." : remaining + (remaining === 1 ? " square left" : " squares left");

  return <main className="strategy arcade sudoku-match">
    <StrategyTitle game="sudoku" solo={solo} code={room?.code} round={round} setting={level}/>
    <div className="strategy-stage" ref={field}>
      <SudokuBoard view={view} selected={selected} select={select} page={page} paused={paused}
        resume={() => setPaused(false)} hint={hint?.digit ?? 0}/>
      {won && !closed && <Confetti/>}
    </div>
    <div className="strategy-rail">
      {(!solo || finished || closed) && <TurnNotice title={title} detail={detail} win={won && !closed} offline={!closed && (offline || actions.reconnecting)}/>}
      {solo ? <div className="arcade-stats sudoku-stats">
        <div><span><Clock3 fill="#b5e5ff"/>Time</span><b>{formatTime(seconds)}</b></div>
        <div><span><XCircle fill="#ffb1bb"/>Mistakes</span><b>{mistakes[0]}</b></div>
        <div><span><Trophy fill="#ffda65"/>Best</span><b>{best === null ? "–" : formatTime(best)}</b></div>
      </div> : <DuelScores points={points} scores={scores} room={room} active={finished || closed ? undefined : turn}/>}
      {solo && !finished && <p role="status" className={"puzzle-status" + (hint ? " explaining" : "")}>{feedback}</p>}
      {!closed && !finished && <>
        <div className="sudoku-keys" role="group" aria-label="Numbers">
          {digits.map(n => {
            const left = 9 - board.filter(d => d === n).length;
            return <button key={n} aria-label={String(n)} className={"digit-key light" +
              (!left ? " complete" : "") + (hint?.digit === n ? " suggested" : "")}
              disabled={!editable || !left || noteMode && !allowed.includes(n)}
              aria-pressed={noteMode ? !!(page[selected] & (1 << n)) : undefined}
              onClick={() => enter(n)}>{n}<small aria-hidden>{left}</small></button>;
          })}
        </div>
        <div className="strategy-tools pencil-tools">
          <button className="tool" aria-pressed={noteMode} onClick={toggleNotes} disabled={!available}><Pencil/>Notes</button>
          <button className="tool" onClick={() => enter(0)} disabled={!editable || !page[selected]}><Eraser/>Erase</button>
          {solo && <button className="tool" onClick={showHint} disabled={!available}><Lightbulb/>Hint</button>}
          {!solo && !room && <button className="tool" onClick={actions.again}><Plus/>New puzzle</button>}
          {!solo && <button className="tool help" aria-label="How to play" onClick={actions.rules}><CircleHelp/></button>}
        </div>
      </>}
      {(finished || closed || solo) && <div className="strategy-tools">
        {closed || finished ? <ResultAction room={room} closed={closed} actions={actions}/> : <>
          <button className="tool" onClick={() => setPaused(true)} disabled={paused}><Pause/>Pause</button>
          <button className="tool" onClick={actions.again}><Plus/>New puzzle</button>
        </>}
        <button className="tool help" aria-label="How to play" onClick={actions.rules}><CircleHelp/></button>
      </div>}
    </div>
  </main>;
}
