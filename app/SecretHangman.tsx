import { roomName } from "../lib/online";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Pencil, Trophy } from "lucide-react";
import { BALLOONS } from "../lib/hangman.js";
import { MAX_CLUE, MAX_WORD, secretWinners, wordProblem, type SecretView } from "../lib/secretWord.js";
import type { HangmanRoom, TurnMove } from "../lib/online";
import { useKeyboardViewport } from "./useKeyboardViewport";
import { GuessBoard } from "./HangmanMatch";
import { HangmanSky } from "./HangmanSky";
import { Confetti } from "./Match";
import type { PackControls } from "./PackControls";
import { StrategyTitle, TurnNotice, useMoveSound } from "./Strategy";

type Props = Omit<PackControls<"hangman">, "room" | "scores" | "play"> & {
  view: SecretView;
  room: HangmanRoom | null;
  scores: number[];
  play: (move: TurnMove) => void;
};

function WordEntry({ active, play, editing, pending }: Pick<Props, "active" | "play" | "editing" | "pending">) {
  // The draft only lives in this component. It disappears on the transition
  // to guessing, before the device can be passed to the next player.
  const [word, setWord] = useState("");
  const [clue, setClue] = useState("");
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState(false);
  const problem = checked ? wordProblem(word, clue) : "";
  const show = active && visible;
  useEffect(() => {
    function hide() { setVisible(false); }
    // A tapped button doesn't always take keyboard focus in WebKit.
    function hideOnEscape(event: KeyboardEvent) { if (event.key === "Escape") hide(); }
    function hideOutsideEntry(event: FocusEvent) {
      if (event.target instanceof Element && !event.target.closest(".secret-field")) hide();
    }
    window.addEventListener("keydown", hideOnEscape);
    document.addEventListener("focusin", hideOutsideEntry);
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", hideOnEscape);
      document.removeEventListener("focusin", hideOutsideEntry);
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  function submit() {
    if (!active) return;
    setChecked(true);
    if (wordProblem(word, clue)) return;
    setVisible(false);
    play({ word: word.trim(), clue: clue.trim() });
  }
  function handleKey(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || event.repeat || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  }
  return <div className="word-entry">
    <div>
      <label htmlFor="secret-word">Secret word <span id="word-limits">1–{MAX_WORD} letters, A–Z</span></label>
      <div className="secret-field">
        <input id="secret-word" type={show ? "text" : "password"} aria-label="Secret word"
          aria-describedby="word-limits" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          disabled={!active} value={word} onChange={event => {
            setWord(event.target.value);
            editing(!!(event.target.value || clue));
          }} onKeyDown={handleKey} enterKeyHint="done"/>
        <button type="button" aria-label={show ? "Hide word" : "Show word"} disabled={!active}
          onClick={() => setVisible(!show)}>{show ? <EyeOff/> : <Eye/>}</button>
      </div>
    </div>
    <div>
      <label htmlFor="word-clue">Clue <span id="word-clue-hint">Optional</span></label>
      <input id="word-clue" type="text" aria-label="Clue" aria-describedby="word-clue-hint" maxLength={MAX_CLUE} autoComplete="off"
        value={clue} disabled={!active} onKeyDown={handleKey} enterKeyHint="done"
        onChange={event => {
          setClue(event.target.value);
          editing(!!(word || event.target.value));
        }}/>
    </div>
    {problem && <p role="alert">{problem}</p>}
    <button className="pill dark wide" disabled={!active} onClick={submit}>
      <LockKeyhole size={19}/>{pending ? "Saving…" : "Lock in word"}
    </button>
  </div>;
}

export function SecretHangman({ view, room, round, scores, tools, closed, done, active, message, offline, ...props }: Props) {
  const [ready, setReady] = useState(false);
  const { phase, count, starter, turn, moves, misses, winner, letters } = view;
  const setting = phase === "setting";
  const choosing = setting && (!room || room.seat === starter);
  const board = useRef<HTMLElement>(null);
  useKeyboardViewport(board, choosing && !closed);
  const passing = !room && phase === "guessing" && !moves.length && !ready;
  const solved = done && winner !== starter;
  const winners = secretWinners(view);
  const won = done && !closed && (!room || winners.includes(room.seat));
  const left = BALLOONS - misses;
  const name = (seat: number) => room ? roomName(room,seat,true,count===2?"Friend":"Player "+seat) : "Player "+seat;
  const title = closed ? "Room closed" :
    done ? solved && count > 2 ? "Guessers win!" : room?.seat === winner ? "You win!" : name(winner) + " wins!" :
    choosing ? "Choose a word" : setting ? "Waiting for a word" :
    passing ? "Pass to " + name(turn) : room?.seat === turn ? "Your turn" : name(turn) + "’s turn";
  const detail = done ? solved ? "Word found!" : "Out of balloons" :
    choosing ? room ? "Only you can see what you type." : name(starter) + ", keep the screen to yourself." :
    setting ? (count === 2 ? "Your friend" : name(starter)) + " is choosing a secret word." :
    passing ? "The secret word is hidden." :
    left + (left === 1 ? " balloon left" : " balloons left");
  useMoveSound(moves.length, won, letters.includes(moves.at(-1) ?? "!"));

  return <main ref={board} className="strategy arcade word-match brain-match hangman-match secret-match">
    <StrategyTitle game="hangman" code={room?.code} round={round} solo={false}/>
    <div className="strategy-stage">
      <HangmanSky misses={misses} solved={solved}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={title} detail={message || detail} win={won} offline={offline}/>
      <div className="word-players" role="list" aria-label="Rounds won" data-players={count}>
        {scores.map((score, i) => {
          const seat = i + 1;
          const setter = seat === starter;
          return <div key={seat} role="listitem" aria-current={!closed && !done && seat === turn || undefined}
            data-won={winners.includes(seat) || undefined}>
            <span>{setter && <><Pencil aria-hidden/><span className="sr-only">Word setter, </span></>}{name(seat)}</span>
            <b><Trophy fill="#ffda65" aria-hidden/>{score}</b>
          </div>;
        })}
      </div>
      {setting ? choosing && !closed && <WordEntry active={active} {...props}/> :
        passing ? <button className="pill dark wide word-ready" disabled={!active} onClick={() => setReady(true)}>
          I’m ready <ArrowRight size={20}/>
        </button> :
        <GuessBoard view={view} active={active} play={props.play}/>}
      <div className="strategy-tools">{tools}</div>
    </div>
  </main>;
}
