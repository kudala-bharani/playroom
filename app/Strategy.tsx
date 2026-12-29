import { useEffect, useRef } from "react";
import { UserRound, Bot, Check, Globe2, LayoutGrid, RotateCcw, Trophy, UsersRound, WifiOff } from "lucide-react";
import { cue } from "../lib/sounds";
import type { Session as Room } from "../lib/online";
import type { Difficulty } from "../lib/bot.js";
import { games, type ArcadeGame, type PackGame } from "../lib/local";

export interface MatchActions {
  pending:boolean;
  reconnecting:boolean;
  expired:boolean;
  error:string;
  again:()=>void;
  home:()=>void;
  undo:()=>void;
  rules:()=>void;
}

export function StrategyTitle({ game, code, solo, difficulty, round, setting }: {
  game:"chess"|"boxes"|"mancala"|"memory"|ArcadeGame|PackGame; setting?:string; code?:string; solo:boolean; difficulty?:Difficulty; round:number;
}) {
  const Icon = code ? Globe2 : solo ? (difficulty ? Bot : UserRound) : UsersRound;
  return <div className="strategy-title">
    <h1>{games[game].title}</h1>
    <p><Icon size={17}/>{code ? "Room " + code : solo ? "Solo" : "Same device"}
      {solo && difficulty && <><i/><span>{difficulty}</span></>}{setting && <><i/><span>{setting}</span></>}
      {(!solo || !setting) && <><i/>Round {round}</>}
    </p>
  </div>;
}

export function TurnNotice({ title, detail, win, offline }: {
  title:string; detail:string; win?:boolean; offline?:boolean;
}) {
  return <div className="strategy-notice" role="status" aria-atomic="true">
    <h2>{win && <Trophy fill="#ffda65" size={26}/>}{title}</h2>
    <p>{offline && <WifiOff size={16}/>}{detail}</p>
  </div>;
}

export function ScoresButton({room,open}:{room:Room;open:()=>void}) {
  const host=room.night?.me===room.night?.host;
  return <button className="pill dark replay night-next" onClick={open}
    aria-label={host?"Scores & next game":"Game night scores"}>
    <Trophy size={19}/>{host?"Next game":"Standings"}
  </button>;
}

export function ResultAction({ room, closed, actions }: {
  room:Room|null; closed:boolean; actions:Pick<MatchActions, "home"|"again"|"pending"|"reconnecting">;
}) {
  if (closed) return <button className="pill dark replay" onClick={actions.home}><LayoutGrid size={20}/>All games</button>;
  if (room && (!room.seat || room.seriesOver || room.needsLineup)) return <ScoresButton room={room} open={actions.again}/>;
  const ready = room?.rematch[room.seat-1];
  return <button className="pill dark replay" onClick={actions.again} disabled={actions.reconnecting || actions.pending || ready}>
    {ready ? <><Check size={21}/>Ready</> : <><RotateCcw size={20}/>Play again</>}
  </button>;
}

export function useMoveSound(moves:number, flourish:boolean, accent:boolean) {
  const before = useRef(moves);
  useEffect(() => {
    if (moves > before.current) cue(flourish ? "win" : accent ? "pop" : "chip",accent ? 1.12 : 1);
    before.current = moves;
  },[moves,flourish,accent]);
}
