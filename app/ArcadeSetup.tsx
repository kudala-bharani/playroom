import { useState } from "react";
import { Apple, ArrowRightLeft, Gamepad2, Globe2, Grid3X3, KeyRound, Lightbulb, LockKeyhole, Pencil, Route, Trophy, UsersRound } from "lucide-react";
import type { ArcadeGame, TableMode } from "../lib/local";
import { games } from "../lib/local";
import type { ArcadeOptions } from "../lib/online";
import type { SnakeSpeed } from "../lib/snake.js";
import type { SudokuLevel } from "../lib/sudoku.js";
import { Choice } from "./Dialogs";

export function ArcadeSetup({ game, start, join, error, busy }: {
  game: ArcadeGame; start: (options: ArcadeOptions, mode: TableMode) => void;
  join: () => void; error: string; busy: boolean;
}) {
  const [speed, setSpeed] = useState<SnakeSpeed>("classic");
  const [level, setLevel] = useState<SudokuLevel>("easy");
  const [size, setSize] = useState<4 | 5 | 6>(5);
  const snake = game === "snake";
  const sudoku = game === "sudoku";
  const vault = game === "vault";
  const options: ArcadeOptions = snake ? { game, speed } : sudoku ? { game, level } : { game, size };
  return <>
    <h2 id="dialog-title">{games[game].title}</h2>
    <fieldset className={"arcade-setting" + ("size" in options ? " word-setting" : "")} disabled={busy}>
      <legend>{snake ? "Speed" : sudoku ? "Difficulty" : vault ? "Word length" : "Grid size"}</legend>
      <div className="segments">
        {snake ? (["chill", "classic", "turbo"] as const).map(value =>
          <button key={value} onClick={() => setSpeed(value)} aria-pressed={speed === value}>{value}</button>) :
          sudoku ? (["easy", "medium", "hard"] as const).map(value =>
          <button key={value} onClick={() => setLevel(value)} aria-pressed={level === value}>{value}</button>) :
          ([4, 5, 6] as const).map(value =>
          <button key={value} onClick={() => setSize(value)} aria-pressed={size === value}>
            {vault ? value + " letters" : value + " × " + value}
          </button>)}
      </div>
    </fieldset>
    <div className="choices">
      <Choice icon={Gamepad2} name="Play solo" hint={snake ? "Beat your high score" : sudoku ? "Solve a puzzle at your pace" :
        vault ? "Crack the word in six guesses" : "Find every word at your pace"}
        action={() => start(options, "solo")} disabled={busy}/>
      <Choice icon={UsersRound} name="Same device" hint={snake ? "Take turns on the same course" :
        vault ? "Take turns cracking the word" : game === "trails" ? "Take turns tracing words" : "Take turns and score points"}
        action={() => start(options, "local")} disabled={busy}/>
      <Choice icon={Globe2} name={busy ? "Creating room…" : "Play online"} hint={snake ? "Play at the same time" :
        vault ? "Share six guesses with a friend" : "Challenge a friend on one grid"}
        action={() => start(options, "online")} disabled={busy}/>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="small-line">Have a room code? <button className="text-button" onClick={join} disabled={busy}>Join room</button></div>
  </>;
}

export function ArcadeRules({ game, close }: { game: ArcadeGame; close: () => void }) {
  const snake = game === "snake";
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>{games[game].title}</p>
    <ul className={"rules boxes-rules" + (game === "vault" || game === "trails" ? " word-rules" : "")}>
      {game === "vault" ? <>
        <li><KeyRound/><span>Open the vault in six guesses. Try a different English word each time.</span></li>
        <li><LockKeyhole/><span>Mint means exact. Gold means right letter, wrong spot. Gray means no copy left to match.</span></li>
        <li><Lightbulb/><span>Try any letters, even after a lock. Use a clue solo or get one after three shared guesses.</span></li>
        <li><Trophy/><span>Take turns. Each new exact match earns one point. Opening the vault adds three. Most points wins.</span></li>
      </> : game === "trails" ? <>
        <li><Route/><span>Drag or tap through a listed word. You can move diagonally or backwards.</span></li>
        <li><Grid3X3/><span>Join neighboring tiles. Each tile can appear once per word.</span></li>
        <li><Lightbulb/><span>Tap the last tile to undo. In solo play, a hint shows where to start.</span></li>
        <li><Trophy/><span>Take turns. Score one per letter, plus three for using the last letter of the previous word. Most points wins.</span></li>
      </> : snake ? <>
        <li><Gamepad2/><span>Use the arrows, WASD or a swipe to steer. You can’t double back.</span></li>
        <li><Apple/><span>Eat apples to grow and speed up. Hitting a wall or your own body ends the run.</span></li>
        <li><ArrowRightLeft/><span>On one device, take turns. Online, start whenever you’re ready and play at the same time.</span></li>
        <li><Trophy/><span>Each apple is worth one point. Both players get the same course. The highest score wins.</span></li>
      </> : <>
        <li><Grid3X3/><span>Use the digits 1 to 9 once in each row, column and 3 × 3 box. Select a square, then a number.</span></li>
        <li><Pencil/><span>The small numbers show how many of each digit are left. Use Notes to pencil in possibilities. Tap again to remove a note.</span></li>
        <li><ArrowRightLeft/><span>With a friend, alternate after every guess. A wrong guess scores nothing and leaves the square open.</span></li>
        <li><Trophy/><span>Earn one point for a correct digit and one extra for each row, column or box you finish. Most points wins.</span></li>
      </>}
    </ul>
    <p className="keyboard-hint">{game === "vault" ? "Type a word and press Enter to try it." :
      game === "trails" ? "Use the arrow keys to move, Space to pick a tile and Esc to clear." :
      snake ? "Press Space to start, pause or resume." : "Use the arrow keys to move, 1–9 to enter a digit and N for notes."}</p>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}
