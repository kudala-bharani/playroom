import { useState } from "react";
import {
  Compass, Dice5, Gamepad2, Globe2, Heart, Lightbulb, MoveDiagonal, Play, Puzzle,
  Sparkles, Star, Trophy, UsersRound, type LucideIcon,
} from "lucide-react";
import { games, type BrainGame, type PackGame, type RaceGame, type TableMode } from "../lib/local";
import type { QuickOptions } from "../lib/online";
import type { Difficulty } from "../lib/bot.js";
import type { RallySpeed } from "../lib/rally.js";
import type { MergeTarget } from "../lib/merge.js";
import { Choice } from "./Dialogs";
import { Lineup } from "./TableSetup";

const descriptions = {
  hangman: ["Guess a computer-picked word", "Set a word and pass the device", "Challenge friends with your word"],
  angle: ["Estimate five angles", "Take turns measuring by eye", "Five guesses each"],
  quiz: ["Solve ten brain teasers", "Take five questions each", "Compare scores with a friend"],
  rally: ["Race for a high score", "Take turns on one road", "Race the same course live"],
  merge: ["Reach your target tile", "Two runs on the same layout", "Race for points in 48 moves"],
};

export function PackSetup({ game, start, join, busy, error }: {
  game: BrainGame | RaceGame;
  start: (options: QuickOptions, mode: TableMode) => void;
  join: () => void;
  busy: boolean;
  error: string;
}) {
  const [speed, setSpeed] = useState<RallySpeed>("classic");
  const [level, setLevel] = useState<Difficulty>("medium");
  const [target, setTarget] = useState<MergeTarget>(2048);
  const [seatsMode, setSeatsMode] = useState<"online" | "local" | null>(null);
  const [count, setCount] = useState(2);
  if (game === "hangman" && seatsMode) {
    const online = seatsMode === "online";
    return <>
      <h2 id="dialog-title">{online ? "Play online" : "Same device"}</h2>
      <p>{online ? "You choose" : "Player 1 chooses"} the first word. Everyone else guesses. Switch roles each round.</p>
      <div className="setup table-setup">
        <fieldset disabled={busy}>
          <legend>{online ? "People, including you" : "People playing"}</legend>
          <div className="segments">
            {[2, 3, 4].map(n =>
              <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
          </div>
        </fieldset>
        <Lineup game={game} mode={seatsMode} count={count} bots={0}/>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="pill dark wide" disabled={busy} onClick={() => start({ game, count }, seatsMode)}>
        {online ? <Globe2 size={20}/> : <Play size={18} fill="currentColor"/>}
        {busy ? "Creating room…" : online ? "Create room" : "Start game"}
      </button>
      <button className="text-button lower" onClick={() => setSeatsMode(null)} disabled={busy}>Change mode</button>
    </>;
  }
  function multiplayer(mode: "local" | "online") {
    if (game === "hangman") setSeatsMode(mode);
    else start(options, mode);
  }
  const options: QuickOptions = game === "rally" ? { game, speed } : game === "merge" ? { game, target } : { game, level };
  const [solo, local, online] = descriptions[game];
  return <>
    <h2 id="dialog-title">{games[game].title}</h2>
    <fieldset className="arcade-setting" disabled={busy}>
      <legend>{game === "rally" ? "Speed" : game === "merge" ? "Target tile" : game === "hangman" ? "Solo difficulty" : "Difficulty"}</legend>
      <div className="segments">
        {game === "merge" ? ([512, 1024, 2048] as const).map(n =>
          <button key={n} aria-pressed={target === n} onClick={() => setTarget(n)}>{n}</button>) :
          game === "rally" ? (["chill", "classic", "turbo"] as const).map(s =>
            <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s[0].toUpperCase() + s.slice(1)}</button>) :
          (["easy", "medium", "hard"] as const).map(l =>
            <button key={l} aria-pressed={level === l} onClick={() => setLevel(l)}>{l[0].toUpperCase() + l.slice(1)}</button>)}
      </div>
    </fieldset>
    <div className="choices">
      <Choice icon={Gamepad2} name="Play solo" hint={solo} action={() => start(options, "solo")} disabled={busy}/>
      <Choice icon={UsersRound} name="Same device" hint={local} action={() => multiplayer("local")} disabled={busy}/>
      <Choice icon={Globe2} name={busy ? "Creating room…" : "Play online"} hint={online}
        action={() => multiplayer("online")} disabled={busy}/>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="small-line">Have a room code? <button className="text-button" disabled={busy} onClick={join}>Join room</button></div>
  </>;
}

type Guide = { keys: string; steps: [LucideIcon, string][] };
const guides: Record<PackGame, Guide> = {
  ladders: {
    steps: [
      [Dice5, "Roll once per turn. Begin off the board and count from square 1."],
      [MoveDiagonal, "Land on the foot of a ladder to climb or a snake’s head to slide down."],
      [UsersRound, "You can share squares. A six passes the die just like any other roll."],
      [Trophy, "Land exactly on 100 to win. Roll too high and you stay put."],
    ],
    keys: "Press Space or Enter to roll.",
  },
  checkers: {
    steps: [
      [MoveDiagonal, "Select a piece, then a dot. Move one dark square diagonally forward, or drag to your destination."],
      [Sparkles, "If you can jump an opponent, you must. Keep jumping with that piece until there are no more captures."],
      [Star, "Reach the far edge to crown a king and end your turn. Kings can move and jump backwards too."],
      [Trophy, "Take or block all rival pieces to win. The same position three times or 40 quiet king moves each means a draw."],
    ],
    keys: "Use the arrows and Enter to play. Esc clears a selection.",
  },
  reversi: {
    steps: [
      [Puzzle, "Dark plays first. Place a disc on a dot to trap one or more opposing discs between two of yours."],
      [MoveDiagonal, "Flip every trapped line across, down and diagonally. Hover or hold a dot to preview the flips."],
      [UsersRound, "If you have no move, you pass automatically. Play ends when neither side can place a disc."],
      [Trophy, "The most discs wins. A corner can never be flipped, so fight for those four squares."],
    ],
    keys: "Use the arrows to preview a move and Enter to play it.",
  },
  lines: {
    steps: [
      [MoveDiagonal, "Make a straight line of four chips across, down or diagonally."],
      [Puzzle, "Claim a tile matching one of the three shared cards. Pick a card to see its tiles."],
      [Sparkles, "Each card you use is replaced. Play your one Wild to claim any other empty tile without changing the cards."],
      [Trophy, "The first line wins. A full board with no line is a tie."],
    ],
    keys: "Use arrows and Enter to play, 1–3 to filter, W for Wild and Esc to clear.",
  },
  hangman: {
    steps: [
      [Lightbulb, "Solo? The computer picks a word. Use the category to help you guess."],
      [UsersRound, "With friends, one player secretly picks a word and can add a clue. Take turns choosing each round."],
      [Heart, "Everyone else takes turns guessing. A hit reveals every matching letter. A miss pops one of six shared balloons."],
      [Trophy, "Find the word and each guesser wins a point. If all six balloons pop, the player who picked the word gets the point."],
    ],
    keys: "Tap a letter or type A–Z.",
  },
  angle: {
    steps: [
      [Compass, "Estimate the colored angle in whole degrees. A right angle is 90° and a straight line is 180°."],
      [Lightbulb, "Easy uses steps of 10°. Medium goes up to 180° in single degrees. Hard uses a full circle."],
      [Star, "Start at 100 points per guess. Lose two for each degree off, down to zero."],
      [Trophy, "Make five estimates each. Compare scores after the final reveal."],
    ],
    keys: "Use the number keys, Backspace and Enter.",
  },
  quiz: {
    steps: [
      [Puzzle, "Play ten quick puzzles in math, logic, shapes and patterns."],
      [Lightbulb, "Pick one of four answers. Read the explanation before continuing."],
      [UsersRound, "With a friend, alternate questions. Each player gets five turns."],
      [Trophy, "Score one point per correct answer. Try for a perfect round or beat your friend."],
    ],
    keys: "Use 1–4 to answer and Enter to continue.",
  },
  rally: {
    steps: [
      [Gamepad2, "Switch lanes to dodge traffic. Finish 40 rows before you lose your three hearts."],
      [Star, "Each clear row earns five points. Collect stars in a row for 10, then 20, then 30 points each."],
      [UsersRound, "Both players get the same road. Take turns on one device or drive at the same time online."],
      [Trophy, "The higher score wins. A star streak can make all the difference."],
    ],
    keys: "Tap or swipe to steer. Use A and D or the arrow keys. Space starts or pauses.",
  },
  merge: {
    steps: [
      [Gamepad2, "Slide all tiles together. Matching neighbors fuse once per move. Blocked slides cost nothing."],
      [Sparkles, "Merge on consecutive moves to multiply points up to ×5. Fill five charges to double the board and future drops."],
      [Puzzle, "Reach the target for a bonus. Your run ends when you reach it or no tile can move."],
      [Trophy, "In a duel, start on identical boards with 48 moves each. The higher score wins."],
    ],
    keys: "Swipe or use the arrow keys or WASD.",
  },
};

export function PackRules({ game, close }: { game: PackGame; close: () => void }) {
  const { steps, keys } = guides[game];
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>{games[game].title}</p>
    <ul className="rules boxes-rules word-rules">
      {steps.map(([Icon, text]) => <li key={text}><Icon/><span>{text}</span></li>)}
    </ul>
    <p className="keyboard-hint">{keys}</p>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}
