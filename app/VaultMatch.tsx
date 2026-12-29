import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Delete, Lightbulb, Trophy } from "lucide-react";
import { readSession, writeSession } from "../lib/local";
import { VAULT_LIMIT, vaultError, type VaultView } from "../lib/vault.js";
import { DuelScores } from "./Arcade";
import { Confetti } from "./Match";
import { TurnNotice } from "./Strategy";
import { guessesLeft, markIcons, markNames, VaultDoor } from "./VaultDoor";
import { useRecord } from "./useRecord";
import type { WordControls } from "./WordControls";

type Props = WordControls & { view: VaultView };

function draftFor(id: string, view: VaultView) {
  let word = "", hinted = false;
  try {
    const slot = JSON.parse(readSession("vault.draft") ?? "null");
    if (slot?.id === id) {
      hinted = view.solo && slot.hinted === true;
      if (slot.at === view.moves.length && typeof slot.word === "string" && /^[A-Z]{0,6}$/.test(slot.word) &&
          slot.word.length <= view.size) word = slot.word;
    }
  } catch {}
  return { word, hinted };
}

function Guess({ view, id, tools, room, available, play, editing, message }: Props) {
  const { solo, moves, marks, size, clue } = view;
  const [initial] = useState(() => draftFor(id, view));
  const [word, setWord] = useState(initial.word);
  const [hinted, setHinted] = useState(initial.hinted);
  const [error, setError] = useState("");
  const [bump, setBump] = useState(0);
  const entry = useRef<HTMLDivElement>(null);
  const keyboard: Record<string, number> = {};
  moves.forEach((guess, i) => guess.split("").forEach((letter, j) => {
    keyboard[letter] = Math.max(keyboard[letter] ?? 0, marks[i][j]);
  }));
  useEffect(() => {
    editing(!!word || hinted);
    writeSession("vault.draft", JSON.stringify({ id, at: moves.length, word, hinted }));
  }, [editing, id, moves.length, word, hinted]);

  function press(value: string) {
    if (!available) return;
    if (value === "Enter") {
      const problem = vaultError(view, word);
      if (problem) {
        setError(problem);
        setBump(v => v+1);
      } else play(word);
      return;
    }
    if (value === "Backspace") setWord(word.slice(0,-1));
    else if (value === "Escape") setWord("");
    else if (word.length < size) setWord(word + value);
    else if (error) setWord(value);
    else return;
    setError("");
  }
  const key = useEffectEvent((event: KeyboardEvent) => {
    if (!available || event.metaKey || event.altKey || event.ctrlKey || event.isComposing || event.defaultPrevented) return;
    const letter = /^[a-z]$/i.test(event.key);
    if (!letter && !["Enter", "Backspace", "Escape"].includes(event.key)) return;
    // Enter on a tab-focused button activates that button. A pointer tap on
    // a letter returns focus to the entry, where Enter submits the word.
    if (event.key === "Enter" && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (event.repeat && event.key !== "Backspace") return;
    if (letter) entry.current?.focus({preventScroll:true});
    press(letter ? event.key.toUpperCase() : event.key);
  });
  const paste = useEffectEvent((event: ClipboardEvent) => {
    if (!available || event.defaultPrevented) return;
    const value = event.clipboardData?.getData("text").trim();
    if (value && /^[a-z]+$/i.test(value) && value.length <= size) {
      event.preventDefault();
      setWord(value.toUpperCase());
      setError("");
    }
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => key(event);
    const onPaste = (event: ClipboardEvent) => paste(event);
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, []);

  const showingClue = !!clue && (hinted || !solo);
  const instruction = room && room.seat !== view.turn ? "Waiting for your friend…" :
    !solo && !moves.length ? "Earn a point for each new lock." :
    "Type a " + size + "-letter word.";
  return <>
    <div className="vault-entry">
      <div className={"vault-input" + (error ? " invalid" : "")} tabIndex={available ? 0 : -1}
        role="textbox" aria-label="Your guess" aria-disabled={!available} aria-invalid={!!error} aria-describedby="vault-instructions"
        aria-live="polite" aria-atomic="true"
        ref={entry} onClick={() => entry.current?.focus({ preventScroll:true })}>
        <div key={bump}>
          {Array.from({length:size}, (_, i) =>
            <span key={i} className={i === word.length && available ? "cursor" : ""}>
              {word[i] && <b>{word[i]}</b>}
            </span>)}
        </div>
      </div>
      <div id="vault-instructions" role={error ? "alert" : "status"} className={"vault-message" + (error ? " invalid" : showingClue ? " clue" : "")}>
        {error || message || (showingClue ? <><Lightbulb size={18} fill="#ffda65"/>{clue}</> : instruction)}
      </div>
    </div>
    <div className="vault-keyboard" role="group" aria-label="Letter keys"
      onClick={event => { if (event.detail) entry.current?.focus({preventScroll:true}); }}>
      {["QWERTYUIOP","ASDFGHJKL","ZXCVBNM"].map((row, i) =>
        <div key={row}>
          {i === 2 && <button className="vault-enter" onClick={() => press("Enter")} disabled={!available}>Enter</button>}
          {row.split("").map(letter => <button key={letter} aria-label={letter} disabled={!available}
            data-mark={keyboard[letter]} aria-description={markNames[keyboard[letter]]}
            onClick={() => press(letter)}>{letter}</button>)}
          {i === 2 && <button className="vault-delete" aria-label="Backspace" disabled={!available || !word}
            onClick={() => press("Backspace")}><Delete/></button>}
        </div>)}
    </div>
    <div className="strategy-tools">
      {solo && <button className="tool" aria-pressed={hinted} onClick={() => {
        setHinted(!hinted); setError("");
      }}><Lightbulb fill={hinted ? "#ffcf46" : "none"}/>{hinted ? "Hide clue" : "Clue"}</button>}
      {tools}
    </div>
  </>;
}

export function VaultMatch(props: Props) {
  const { view, done, room, scores, title, message, offline, won, closed, tools } = props;
  const { size, solo, moves, points, turn, answer } = view;
  const remaining = guessesLeft(VAULT_LIMIT - moves.length);
  const best = useRecord("playroom.vault.best." + size, solo && won ? moves.length : null, true, 1);
  const result = solo && won ? answer + " in " + moves.length + (moves.length === 1 ? " guess!" : " guesses.") :
    "The word was " + answer + ".";
  const detail = done ? (message || result) : closed ? message : solo ? "" : remaining;

  return <>
    <div className="strategy-stage">
      <VaultDoor view={view}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={solo && !done ? remaining : title} detail={detail} win={won} offline={offline}/>
      {!solo && <DuelScores points={points} scores={scores} room={room} active={done || closed ? undefined : turn}/>}
      <div className="vault-legend">
        {[2, 1, 0].map(mark => {
          const Icon = markIcons[mark];
          return <span key={mark}><i data-mark={mark}><Icon/></i>{markNames[mark]}</span>;
        })}
      </div>
      {done || closed ? <>
        {done && solo && best !== null && <div className="vault-best">
          <span><Trophy fill="#ffda65" size={19}/>Best in {best} {best === 1 ? "guess" : "guesses"}</span>
        </div>}
        <div className="strategy-tools">{tools}</div>
      </> : <Guess key={moves.length} {...props}/>}
    </div>
  </>;
}
