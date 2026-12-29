import { useState } from "react";
import { Play, Shuffle } from "lucide-react";
import type { Difficulty } from "../lib/bot.js";
import type { Player } from "../lib/rules.js";
import { ChessPiece } from "./ClassicArt";

export function LevelChoice({ level, choose }: { level: Difficulty; choose: (level: Difficulty) => void }) {
  return (
    <fieldset>
      <legend>Difficulty</legend>
      <div className="segments">
        {(["easy","medium","hard"] as const).map(key =>
          <button key={key} aria-pressed={level === key} onClick={() => choose(key)}>
            {key[0].toUpperCase() + key.slice(1)}
          </button>)}
      </div>
    </fieldset>
  );
}

export function ChessSetup({ play, back }: {
  play: (level: Difficulty, starter: Player) => void; back: () => void;
}) {
  const [level, setLevel] = useState<Difficulty>("medium");
  const [choice, setChoice] = useState<"White" | "Black" | "Random">("White");
  return <>
    <h2 id="dialog-title">Solo chess</h2>
    <p>Pick a side. White moves first.</p>
    <div className="setup chess-setup">
      <LevelChoice level={level} choose={setLevel}/>
      <fieldset>
        <legend>Play as</legend>
        <div className="segments">
          {(["White","Black","Random"] as const).map(side =>
            <button key={side} aria-pressed={choice === side} onClick={() => setChoice(side)}>
              {side === "Random" ? <Shuffle size={19}/> : <span className="symbol"><ChessPiece piece={side === "White" ? "K" : "k"}/></span>}
              {side}
            </button>)}
        </div>
      </fieldset>
    </div>
    <button className="pill dark wide" onClick={() => play(level, choice === "Random" ? (Math.random()<.5 ? 1 : 2) : choice === "White" ? 1 : 2)}>
      <Play size={18} fill="currentColor"/>Start game
    </button>
    <button className="text-button lower" onClick={back}>Change mode</button>
  </>;
}
