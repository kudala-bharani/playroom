import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bot, DoorOpen, Eye, Globe2, LoaderCircle, PartyPopper, Play, SlidersHorizontal,
  RotateCcw, UsersRound, X, type LucideIcon,
} from "lucide-react";
import { games, isTableGame, isParty, type DiscGame, type GameId } from "../lib/local";
import { canTimeTurn } from "../lib/gameOptions.js";
import { Invite } from "./Invite";
import { TableWaiting } from "./TableSetup";
import { normalizeCode, roomName, type Room, type PartyRoom, type NightCommand } from "../lib/online";
import type { Difficulty } from "../lib/bot.js";
import type { Game, Player } from "../lib/rules.js";
import { Piece } from "./Board";
import { DiscPiece } from "./DiscPiece";
import { LineChip } from "./LinesPieces";

export function Dialog({ children, close, busy = false }: {
  children: ReactNode; close: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current!;
    element.showModal();
    element.querySelector<HTMLInputElement>("input")?.focus();
    return () => { element.close(); };
  }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="dialog-title"
      onCancel={e => { e.preventDefault(); if (!busy) close(); }}
      onClick={e => { if (e.target === e.currentTarget && !busy) close(); }}>
      <div className="dialog-inner">
        <button onClick={close} className="close" disabled={busy} aria-label="Close"><X size={22}/></button>
        {children}
      </div>
    </dialog>
  );
}

export function Choice({ icon: Icon, name, hint, action, disabled = false }: {
  icon: LucideIcon; name: string; hint: string; action: () => void; disabled?: boolean;
}) {
  return (
    <button className="mode" onClick={action} disabled={disabled}>
      <span className="mode-icon"><Icon size={28} /></span>
      <span><strong>{name}</strong><span>{hint}</span></span>
    </button>
  );
}

export function ModeDialog({ game, online, local, solo, join, error, busy }: {
  game: GameId; online: () => void; local: () => void; solo: () => void; join: () => void;
  error: string; busy: boolean;
}) {
  return <>
    <h2 id="dialog-title">{games[game].title}</h2>
    <p>How do you want to play?</p>
    <div className="choices">
      <Choice icon={Bot} name="Solo" hint={game === "memory" ? "Beat your best or face 1–3 bots" : isTableGame(game) ? "Play against 1–3 bots" : "Play against the computer"} action={solo} disabled={busy}/>
      <Choice icon={UsersRound} name={isTableGame(game) ? "Same device" : "Two players"} hint={isTableGame(game) ? "Take turns with 2–4 players" : "Take turns on this device"} action={local} disabled={busy}/>
      <Choice icon={Globe2} name={busy ? "Creating room…" : "Play online"} hint={isTableGame(game) ? "Invite friends or add bots" : "Create a room for a friend"} action={online} disabled={busy}/>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="small-line">Have a room code? <button className="text-button" onClick={join} disabled={busy}>Join room</button></div>
  </>;
}

export function SoloDialog({ game, play, back }: {
  game: Game | "mancala" | "lines" | DiscGame; play: (difficulty: Difficulty, starter: Player) => void; back: () => void;
}) {
  const [level, setLevel] = useState<Difficulty>("medium");
  const [first, setFirst] = useState<Player>(1);
  return <>
    <h2 id="dialog-title">Solo game</h2>
    <p>{games[game].title} against the computer</p>
    <div className="setup">
      <fieldset>
        <legend>Difficulty</legend>
        <div className="segments">
          {(["easy","medium","hard"] as const).map(key =>
            <button key={key} aria-pressed={level === key} onClick={() => setLevel(key)}>{key}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>Who starts?</legend>
        <div className="segments">
          {([1,2] as const).map(player =>
            <button key={player} aria-pressed={first === player} onClick={() => setFirst(player)}>
              <span className="symbol">
                {game === "checkers" || game === "reversi" ? <DiscPiece game={game} seat={player} starter={first}/> :
                  game === "lines" ? <LineChip seat={player}/> :
                  game === "mancala" ? <span className={"pit-mark player-" + player}/> : <Piece game={game} player={player}/>}
              </span>
              {player === 1 ? "You" : "Computer"}
            </button>)}
        </div>
      </fieldset>
    </div>
    <button className="pill dark wide" onClick={() => play(level, first)}><Play size={18} fill="currentColor" />Start game</button>
    <button className="text-button lower" onClick={back}>Change mode</button>
  </>;
}

export function JoinDialog({ code, change, busy, error, submit, watch }: {
  code: string; change: (value: string) => void; busy: boolean; error: string; submit: (name:string) => void; watch:(name:string)=>void;
}) {
  const [name,setName]=useState("");
  const valid = code.length === 6;
  return (
    <><form className="join-form" onSubmit={e => { e.preventDefault(); if (valid && !busy) submit(name); }}>
      <h2 id="dialog-title">Join room</h2>
      <label htmlFor="invite-code">Enter the code your friend shared.</label>
      <input id="invite-code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
        placeholder="ABC234" value={code} aria-label="Room code" enterKeyHint="go" readOnly={busy}
        aria-invalid={!!error} onChange={e => change(normalizeCode(e.target.value))}
        onPaste={e => { e.preventDefault(); change(normalizeCode(e.clipboardData.getData("text"))); }} />
      <input className="join-name" value={name} maxLength={14} autoComplete="off" readOnly={busy}
        placeholder="Your name (optional)" aria-label="Your name" onChange={e=>setName(e.target.value)}/>
      {error && <p role="alert">{error}</p>}
      <button disabled={!valid || busy} type="submit" className="pill dark wide">
        {busy ? <LoaderCircle className="spin" size={20}/> : <DoorOpen size={20}/>}
        {busy ? "Connecting…" : "Join room"}
      </button>
    </form>
    <button className="text-button lower watch-instead" disabled={!valid || busy} onClick={()=>watch(name)}><Eye size={18}/>Watch instead</button></>
  );
}

export function Confirm({ restart, online, proceed, close, puzzle, secret, keep, viewer }: {
  restart: boolean; online: boolean; keep?:boolean; viewer?:boolean; puzzle?: boolean; secret?: boolean; proceed: () => void; close: () => void;
}) {
  return <>
    <h2 id="dialog-title">{secret ? "Choose a new word?" : restart ? puzzle ? "New puzzle?" : "Restart round?" : online ? "Leave room?" : "Leave game?"}</h2>
    <p>{secret ? "The same player will choose again. Your scores stay the same." : restart && puzzle ? "Your current puzzle will be replaced. Your scores stay the same." : restart ? "The board will reset. Your scores stay the same." : online ?
      keep ? viewer ? "Everyone else can stay in the room." : "The others will return to the room lobby. The group keeps its scores." : "This will close the room for everyone." : "Your board and scores will be cleared."}</p>
    <div className="confirm-row">
      <button className="pill light" onClick={close}>Keep playing</button>
      <button className="pill dark" onClick={proceed}>
        {restart && <RotateCcw size={18}/>}
        {secret ? "New word" : restart ? puzzle ? "New puzzle" : "Restart" : "Leave"}
      </button>
    </div>
  </>;
}

export function Rules({ game, close }: { game: Game; close: () => void }) {
  const tic = game === "tic";
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>{games[game].title}</p>
    <ul className="rules">
      <li><span className="symbol"><Piece game={game} player={1}/></span>
        <span>{tic ? "Take turns placing an X or an O in an empty square." : "Choose a column to drop a piece into the lowest open space."}</span></li>
      <li><span className="symbol"><Piece game={game} player={2}/></span>
        <span>Line up {tic ? "three" : "four"} of your pieces across, down, or diagonally to win.</span></li>
      <li><PartyPopper size={28}/><span>A full board with no winner is a draw. The starting player switches each round.</span></li>
    </ul>
    <p className="keyboard-hint">Use the arrow keys to move and Enter to play.</p>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}

function WaitingRules({room,manage,disabled}:{room:Room|PartyRoom;manage:(cmd:NightCommand)=>Promise<boolean>;disabled:boolean}) {
  const {clock=0,limit=0}=room.rules ?? {};
  const choice=(label:string,key:"clock"|"limit",options:number[])=>(
    <fieldset disabled={disabled}>
      <legend>{label}</legend>
      <div className="segments">
        {options.map(n=><button key={n} aria-pressed={room.rules?.[key]===n}
          onClick={()=>void manage({action:"rules",clock,limit,[key]:n})}>
          {key==="clock"?n?n+"s":"Off":n || "Open"}
        </button>)}
      </div>
    </fieldset>
  );
  return <details className="waiting-rules">
    <summary><SlidersHorizontal size={17}/>Game rules
      <span>{clock?clock+"s · ":""}{limit?limit+" round"+(limit===1?"":"s"):"Open rounds"}</span>
    </summary>
    <div className="setup">
      {canTimeTurn(room.game) && choice("Turn clock","clock",[0,15,30,60])}
      {!!clock && <small className="rule-note">Running out of time loses the round.</small>}
      {choice("Rounds","limit",[0,1,3,5])}
    </div>
  </details>;
}

export function Waiting({ room, cancel, reconnecting, fill, pending, error, manage }: {
  manage:(cmd:NightCommand)=>Promise<boolean>;
  room: Room|PartyRoom; cancel: () => void; reconnecting: boolean; fill: () => void; pending: boolean; error: string;
}) {
  const table = "joined" in room;
  const remaining = table ? room.count - room.bots - room.joined : 1;
  return (
    <main className={table ? "waiting table-waiting" : "waiting"}>
      <section className="invite panel">
        <span className="waiting-icon"><UsersRound size={34}/></span>
        <h1>{table && room.count - room.bots > 2 ? "Invite friends" : "Invite a friend"}</h1>
        <p>Share this code or link to play {games[room.game].title}{room.game === "snake" || room.game === "rally" ? " at " + room.position.speed + " speed" :
          room.game === "merge" ? " with a target of " + room.position.target :
          room.game === "sudoku" || room.game === "angle" || room.game === "quiz" ? " on " + room.position.level :
          room.game === "vault" ? " with a " + room.position.size + "-letter word" :
          room.game === "trails" ? " on a " + room.position.size + " × " + room.position.size + " grid" : ""}.</p>
        <Invite code={room.code}/>
        {table && (isParty(room.game) ? <div className="party-lineup">
          <div className="lineup">{room.occupied.map((taken,i)=>
            <span key={i} className={taken?"":"vacant"}>{room.botSeats.includes(i+1)?"Bot":taken?roomName(room,i+1,true,"Player "+(i+1)):"Open"}</span>)}</div>
          {room.game!=="sketch" && room.joined>=2 && room.count-room.joined<=3 && room.seat===1 &&
            <button className="pill light wide fill-seats" onClick={fill} disabled={pending || reconnecting}><Bot size={19}/>Fill open seats with bots</button>}
        </div> : <TableWaiting room={room as import("../lib/online").TableRoom} fill={fill} busy={pending || reconnecting}/>)}
        {room.night?.host===room.night?.me && room.night && !isParty(room.game) &&
          <WaitingRules room={room} manage={manage} disabled={pending || reconnecting}/>}
        <div className="wait-label" role="status">
          <LoaderCircle className="spin" size={19}/>
          {reconnecting ? "Reconnecting…" : table ?
            "Waiting for " + remaining + (remaining === 1 ? " player…" : " players…") : "Waiting for your friend…"}
        </div>
        {!room.seat && room.night && <button className="pill light wide join-game"
          disabled={pending || reconnecting} onClick={()=>void manage({action:"role",watch:false})}>
          <DoorOpen size={18}/>Join game
        </button>}
        {error && <p role="alert">{error}</p>}
        <button className="text-button" onClick={cancel} disabled={pending}>
          {room.seat === 1 ? "Close room" : "Leave room"}
        </button>
      </section>
    </main>
  );
}
