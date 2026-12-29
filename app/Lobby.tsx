import { seatLimit } from "../lib/gameOptions.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ALargeSmall, Clock3, Dices, DoorOpen, Heart, Joystick, LayoutGrid, PartyPopper, Play, Puzzle, Sparkles, UsersRound } from "lucide-react";
import { GameArt, TitleArt } from "./Art";
import { games, isDiscGame, isPackGame, isParty, type GameId } from "../lib/local";

const icons = { All: LayoutGrid, New: Sparkles, Party: PartyPopper, Board: Dices, Words: ALargeSmall, Puzzles: Puzzle, Arcade: Joystick };
export type Category = keyof typeof icons;
const categories = Object.keys(icons) as Category[];
export function categoryFromURL(params: URLSearchParams): Category {
  const requested = params.get("category")?.toLowerCase();
  return categories.find(name => name.toLowerCase() === requested) ?? "All";
}
export function categoryURL(selection: Category) {
  return import.meta.env.BASE_URL + (selection === "All" ? "" : "?category=" + selection.toLowerCase());
}

const catalog = Object.keys(games) as GameId[];
const classics = catalog.filter(game => !isParty(game));
const all = [...classics.slice(0,5), ...catalog.filter(isParty), ...classics.slice(5)];
const section = {
  sketch:"Party", trivia:"Party", signal:"Party", sync:"Party",
  tic: "Board", four: "Board", ludo: "Board", chess: "Board", boxes: "Board", mancala: "Board",
  memory: "Puzzles", snake: "Arcade", sudoku: "Puzzles", vault: "Words", trails: "Words",
  ladders: "Board", hangman: "Words", merge: "Puzzles", angle: "Puzzles", quiz: "Puzzles",
  lines: "Board", rally: "Arcade", checkers: "Board", reversi: "Board",
} satisfies Record<GameId, Exclude<Category, "New" | "All">>;

type Props = {
  category: Category;
  change: (category: Category) => void;
  choose: (game: GameId) => void;
  returnPoint: number;
  recent: string | null;
  rejoin: (code: string) => void;
};

export function Lobby({ category, change, choose, returnPoint, recent, rejoin }: Props) {
  const visible = category === "New"
    ? [...all.filter(isParty), ...all.filter(isDiscGame), ...all.filter(game => isPackGame(game) && !isDiscGame(game))]
    : all.filter(game => category === "All" || section[game] === category);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const changed = () => setOffline(!navigator.onLine);
    window.addEventListener("online", changed);
    window.addEventListener("offline", changed);
    return () => {
      window.removeEventListener("online", changed);
      window.removeEventListener("offline", changed);
    };
  }, []);
  const scroll = useRef(returnPoint);
  useLayoutEffect(() => {
    // Reopen a long collection where the player left it on a phone.
    if (scroll.current) window.scrollTo(0, scroll.current);
  }, []);
  return (
    <main className="lobby">
      <section className="welcome" aria-labelledby="welcome">
        <h1 id="welcome">Pick a game<TitleArt /></h1>
        {offline ? <p role="status">Offline · Play solo or on this device</p> : recent ?
          <button className="welcome-rejoin pill light" onClick={()=>rejoin(recent)}>
            <DoorOpen size={18}/>Rejoin room {recent}
          </button> :
          <p>Play solo, side by side, or online with friends.</p>}
      </section>
      <div className="game-filter" role="group" aria-label="Filter games">
        {categories.map(name => {
          const Icon = icons[name];
          return <button key={name} aria-pressed={name === category} onClick={() => change(name)}>
            <Icon aria-hidden/>{name}
          </button>;
        })}
      </div>
      <span role="status" className="sr-only">{visible.length} games shown</span>
      <section className={`game-grid group-${category.toLowerCase()}`} aria-label="Games">
        {visible.map(game =>
          <button className={"game-card card-" + game} onClick={() => choose(game)} key={game}
            aria-label={`Play ${games[game].title}`} aria-haspopup="dialog"
            aria-description={`1–${seatLimit(game)} players, ${games[game].time}`}>
            <span className="game-face">
              <GameArt game={game} />
              <span className="card-info">
                <span className="card-copy">
                  <strong>{games[game].title}</strong>
                  <span className="card-meta">
                    <UsersRound /> 1–{seatLimit(game)} players <i /> <Clock3 /> <span>{games[game].time}</span>
                  </span>
                </span>
                <span className="play-pill" aria-hidden><Play fill="currentColor" size={18}/></span>
              </span>
            </span>
          </button>
        )}
      </section>
      <footer className="promise">
        <Heart size={19} strokeWidth={2.4} fill="#ff6959" /> Free to play. Always ad-free.
      </footer>
    </main>
  );
}
