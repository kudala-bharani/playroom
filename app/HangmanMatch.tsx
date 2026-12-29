import type { HangmanView } from "../lib/hangman.js";
import { BALLOONS } from "../lib/hangman.js";
import { DuelScores } from "./Arcade";
import { HangmanSky } from "./HangmanSky";
import { Confetti } from "./Match";
import type { PackControls } from "./PackControls";
import { BrainScore, levelName, useBrainKeys } from "./QuizControls";
import { StrategyTitle, TurnNotice, useMoveSound } from "./Strategy";
import { useRecord } from "./useRecord";

const rows = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

type WordState = Pick<HangmanView, "category" | "letters" | "moves" | "answer">;

export function GuessBoard({view, active, play}: {view: WordState; active: boolean; play: (letter: string) => void}) {
  const {moves, letters} = view;
  useBrainKeys(active, key=>{
    if (!/^[a-z]$/i.test(key)) return false;
    const letter = key.toUpperCase();
    if (!moves.includes(letter)) play(letter);
    return true;
  });
  return <>
    <Word view={view}/>
    <div className="hang-keys" role="group" aria-label="Choose a letter">
      {rows.map(row=><div key={row}>{[...row].map(letter=>{
        const state = moves.includes(letter) ? letters.includes(letter) ? "hit" : "miss" : undefined;
        return <button key={letter} className="brain-key" data-state={state}
          aria-label={state ? letter+", "+state : letter}
          disabled={!active || !!state} onClick={()=>play(letter)}>{letter}</button>;
      })}</div>)}
    </div>
  </>;
}

function Word({view}: {view: WordState}) {
  const {category, answer, letters, moves} = view;
  const display = [...(answer || letters)];
  const label = answer ? "The word is " + answer :
    letters.length + (letters.length === 1 ? " letter. " : " letters. ") + display.map(letter=>letter === "_" ? "blank" : letter).join(", ");
  return <div className="hang-word" aria-live="polite" aria-atomic="true">
    <h3 dir="auto">{category || letters.length + (letters.length === 1 ? " letter" : " letters")}</h3>
    <div role="img" aria-label={label} data-long={letters.length >= 8 || undefined}
      data-split={letters.length > 10 || undefined}
      style={letters.length > 10 ? {gridTemplateColumns: "repeat(" + Math.ceil(letters.length / 2) + ", minmax(0,1fr))"} : undefined}>
      {display.map((letter,i)=>
        <span key={i} data-state={letter === "_" ? "hidden" : letters[i] === "_" ? "reveal" : "hit"}>
          {letter !== "_" && <b className={moves.at(-1) === letter ? "hang-new" : ""}>{letter}</b>}
        </span>)}
    </div>
  </div>;
}

export function HangmanMatch({view, room, round, solo, active, done, closed, won, message,
  title, offline, scores, tools, play}: PackControls<"hangman"> & {view: HangmanView}) {
  const {letters, misses, moves, points, turn, level} = view;
  const solved = !letters.includes("_");
  const left = BALLOONS - misses;
  const last = moves.at(-1);
  const hits = last ? letters.split(last).length - 1 : 0;
  const best = useRecord("playroom.hangman.best."+level,solo && solved ? left : null);
  const heading = !solo ? title : solved ? "Word found!" : done ? "Out of balloons" : "Find the word";
  const detail = done ? solved ? (solo ? (misses ? "Safe and sound!" : "A perfect flight!") : "Word found! +3 bonus") :
    "The word was "+view.answer+"." :
    !solo ? left+(left===1?" balloon left":" balloons left") :
    !last ? "Choose a letter." : hits ? last+" revealed "+hits+(hits===1?" letter.":" letters.") :
      "No "+last+" this time.";
  useMoveSound(moves.length, won, hits>0);

  return <main className="strategy arcade word-match brain-match hangman-match">
    <StrategyTitle game={view.game} code={room?.code} round={round} solo={solo} setting={levelName(level)}/>
    <div className="strategy-stage">
      <HangmanSky misses={misses} solved={solved}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <TurnNotice title={heading} detail={message || detail} win={won} offline={offline}/>
      {solo ? <BrainScore label="Balloons" value={left} max={BALLOONS} best={best}/> :
        <DuelScores points={points} room={room && !("joined" in room) ? room : null} scores={scores} active={done||closed ? undefined : turn}/>}
      <GuessBoard view={view} active={active} play={play}/>
      <div className="strategy-tools">{tools}</div>
    </div>
  </main>;
}
