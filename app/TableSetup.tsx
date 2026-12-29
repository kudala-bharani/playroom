import { useState } from "react";
import { Bot, Globe2, Play } from "lucide-react";
import { games, type TableGame, type TableMode } from "../lib/local";
import { botPositions, seatName } from "../lib/seats.js";
import { colorsFor } from "../lib/ludo.js";
import type { TableRoom, TableSeats } from "../lib/online";
import { ludoColor, PawnIcon } from "./LudoBoard";
import type { Difficulty } from "../lib/bot.js";
import { BoxMark } from "./BoxMark";
import { Runner } from "./LadderPieces";
import { LevelChoice } from "./StrategySetup";

const titles = { solo: "Solo game", local: "Same device", online: "Play online" };

export function Lineup({ game, count, bots, mode, room }: TableSeats & { game: TableGame | "hangman"; mode: TableMode; room?: TableRoom }) {
  const humans = count - bots;
  const botSeats = room?.botSeats ?? botPositions(count, bots);
  const you = room?.seat ?? (mode === "local" ? 0 : 1);
  return (
    <div className="lineup" aria-label={game === "ludo" ? "Player colors" : "Players"} role="list">
      {Array.from({length: count}, (_, i) => {
        const color = game === "ludo" ? colorsFor(count)[i] : null;
        const open = room && !room.occupied[i];
        const name = open ? "Open" : mode === "online" && !room && i > 0 && i < humans
          ? "Friend " + i : seatName(i + 1, you, botSeats);
        return <span key={i} role="listitem" className={open ? "vacant" : ""}>
          <span className="lineup-piece">
            {game === "ladders" ? <Runner seat={i+1}/> : color === null ? <BoxMark seat={i+1} tile/> : <PawnIcon color={color}/>}
          </span>
          <span>{name}{color !== null && <span className="sr-only">, {ludoColor(color)}</span>}</span>
        </span>;
      })}
    </div>
  );
}

export function TableSetup({ game, mode, start, back, busy, error }: {
  game: TableGame; mode: TableMode; start: (seats: TableSeats, difficulty?: Difficulty) => void; back: () => void; busy: boolean; error: string;
}) {
  const solo = mode === "solo";
  const online = mode === "online";
  const memory = game === "memory";
  const dice = game === "ludo" || game === "ladders";
  const [people, setPeople] = useState(solo ? 1 : 2);
  const [bots, setBots] = useState(solo && !memory ? 1 : 0);
  const [size, setSize] = useState(memory ? 8 : 4);
  const [level, setLevel] = useState<Difficulty>("medium");
  const count = people + bots;
  const invite = people === 2 ? "a friend" : (people - 1) + " friends";
  return <>
    <h2 id="dialog-title">{titles[mode]}</h2>
    <p>{solo && memory ? "Match the pairs in as few tries as you can." : solo ? "Play " + games[game].title + " against the computer." :
        online ? "Invite " + invite + " with a code or link." : "Take turns on this device."}</p>
    <div className={"setup table-setup " + game + "-setup"}>
      {!solo && <fieldset disabled={busy}>
        <legend>{online ? "People, including you" : "People playing"}</legend>
        <div className="segments">
          {[2, 3, 4].map(n =>
            <button key={n} aria-pressed={people === n} onClick={() => {
              setPeople(n);
              setBots(Math.min(bots, 4 - n));
            }}>{n}</button>)}
        </div>
      </fieldset>}
      <fieldset disabled={busy}>
        <legend>{solo ? "Opponents" : <>Add bots <span>4 players max</span></>}</legend>
        <div className="segments">
          {(solo && memory ? [0, 1, 2, 3] : solo ? [1, 2, 3] : [0, 1, 2]).map(n =>
            <button key={n} onClick={() => setBots(n)} aria-pressed={bots === n}
              disabled={people + n > 4 || busy}>{n ? n === 1 ? "1 bot" : n + " bots" : solo ? "Just me" : "None"}</button>)}
        </div>
      </fieldset>
      {game === "boxes" && <fieldset disabled={busy}>
        <legend>Grid size</legend>
        <div className="segments">
          {[3,4,5].map(n => <button key={n} onClick={() => setSize(n)} aria-pressed={n === size}>{n} × {n}</button>)}
        </div>
      </fieldset>}
      {memory && <fieldset disabled={busy}>
        <legend>Deck size</legend>
        <div className="segments">
          {[6,8,12].map(n => <button key={n} onClick={() => setSize(n)} aria-pressed={n === size}>{n} pairs</button>)}
        </div>
      </fieldset>}
      {!dice && !online && bots > 0 && <LevelChoice level={level} choose={setLevel}/>}
      {count > 1 && <Lineup game={game} mode={mode} count={count} bots={bots}/>}
    </div>
    {error && <p role="alert">{error}</p>}
    <button className="pill dark wide" disabled={busy} onClick={() => !dice ? start({ count, bots, size }, level) : start({ count, bots })}>
      {online ? <Globe2 size={20}/> : <Play size={18} fill="currentColor"/>}
      {busy ? "Creating room…" : online ? "Create room" : "Start game"}
    </button>
    <button className="text-button lower" onClick={back} disabled={busy}>Change mode</button>
  </>;
}

export function TableWaiting({ room, fill, busy }: { room: TableRoom; fill: () => void; busy: boolean }) {
  const canFill = room.game !== "hangman" && room.seat === 1 && room.joined >= 2;
  return <>
    {room.game === "memory" && <p>{room.position.size} pairs</p>}
    {room.game === "boxes" && <p>Grid size {room.position.size} × {room.position.size}</p>}
    <Lineup game={room.game} room={room} mode="online" count={room.count} bots={room.bots}/>
    {canFill && <button className="pill light wide fill-seats" disabled={busy} onClick={fill}>
      <Bot size={21}/>Fill open seats with bots
    </button>}
  </>;
}
