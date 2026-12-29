import { useEffect, useState } from "react";
import { Bot, CircleHelp, Globe2, Trophy, UsersRound } from "lucide-react";
import { games, readSession, writeSession } from "../lib/local";
import type { PartyLaunch } from "../lib/partyLaunch";
import type { PartyRoom } from "../lib/online";
import { validParty } from "../lib/gameOptions.js";
import { createParty, partyView, stepParty, tickParty } from "../lib/party.js";
import { Confetti } from "./Match";
import { ResultAction, type MatchActions } from "./Strategy";
import { CurlingGame } from "./CurlingGame";
import { BankGame } from "./BankGame";
import { ConquestGame } from "./ConquestGame";
import { AuctionGame } from "./AuctionGame";
import { SprintGame } from "./SprintGame";
import { EchoGame } from "./EchoGame";
import { SketchGame } from "./SketchGame";
import { SyncGame } from "./SyncGame";
import { SignalGame } from "./SignalGame";
import { TriviaGame } from "./TriviaGame";
import "./party.css";

type Board = ReturnType<typeof createParty>;
type View = PartyRoom["position"];
type Props = Omit<MatchActions,"undo"> & {
  options:PartyLaunch|null; room:PartyRoom|null; play:(move:unknown)=>Promise<void>;
  obscured:boolean; progress:(progress:boolean)=>void;
};

function initial(options:PartyLaunch):Board {
  const {game,resume,...settings}=options;
  if (resume) {
    try {
      const saved=JSON.parse(readSession("party."+game) || "null");
      if (saved && saved.game===game && validParty(game,saved) &&
          Object.entries(settings).every(([k,v])=>k==="starter" || JSON.stringify(saved[k])===JSON.stringify(v)) &&
          saved.points?.length===saved.count && Number.isInteger(saved.turn) && saved.turn>=0 && saved.turn<=saved.count) {
        partyView(saved,saved.turn);
        // Keep private handoffs private if a phone changes hands on reload.
        if (settings.mode==="local" && !["sketch","curling","conquest"].includes(game) && saved.phase!=="reveal") saved.covered=true;
        return tickParty(saved,Date.now()) ?? saved;
      }
    } catch { /* Discard unreadable local saves. */ }
  }
  return createParty(game,settings,Date.now());
}

export default function PartyMatch(props:Props) {
  const {room,options,progress,pending,obscured,reconnecting,expired,error,play} = props;
  const [board,setBoard]=useState<Board|null>(()=>options ? initial(options) : null);
  const [time,setTime]=useState(()=>Date.now());
  const [start,setStart]=useState(0);
  const seat = room?.seat ?? board!.turn;
  const view:View = room ? room.position : partyView(board,seat);
  const {mode,game,points,botSeats}=view;
  const closed = expired || room?.status==="closed";
  const done = !!view.winner || view.draw;
  const clock = view.game==="sketch" ? view.deadline : view.until;
  const stage=view.game==="sketch" ? view.page : view.stage;
  useEffect(()=>{
    if (window.scrollY>80) window.scrollTo(0,0);
  },[view.phase,stage,seat]);
  const names=points.map((_,i)=>{
    if (botSeats.includes(i+1)) return "Bot "+(botSeats.indexOf(i+1)+1);
    if (mode==="solo") return "You";
    if (room?.night) {
      const id=room.night.seats[i];
      return room.night.members.find(p=>p.id===id)?.name ?? "Player "+(i+1);
    }
    return "Player "+(i+1);
  });
  useEffect(()=>{
    if(board) writeSession("party."+board.game,JSON.stringify(board));
  },[board]);
  useEffect(()=>{progress(!done);},[done,progress]);
  useEffect(()=>{
    if (!clock || done || closed) return;
    const update = ()=>{
      const tick=Date.now();
      setTime(tick);
      if (!room && tick>=clock) setBoard(current=>current && (tickParty(current,tick) ?? current));
    };
    update();
    const timer=window.setInterval(update,230);
    return ()=>window.clearInterval(timer);
  },[clock,closed,done,!!room]);

  async function send(move:unknown) {
    if (room) return play(move);
    const now=Date.now();
    setBoard(previous=>previous && (tickParty(previous,now) ?? stepParty(previous,seat,move,now) ?? previous));
  }
  function again() {
    if (room) { props.again();return; }
    const {game,resume,...settings}=options!;
    let starter=board!.starter%settings.count+1;
    while (settings.botSeats.includes(starter)) starter=starter%settings.count+1;
    setBoard(createParty(game,{...settings,starter},Date.now()));
    setStart(v=>v+1);
  }
  const actions={mode,seat,names,send,now:time+(room?.offset ?? 0),pending,
    disabled:closed || done || reconnecting || obscured || !!room && !seat};
  const Icon=room?Globe2:mode==="solo"?Bot:UsersRound;
  const won=view.winner && (mode==="local" || view.winner===seat || mode==="solo" && view.winner===1);
  return <main className={"party-match "+game+"-match"}>
    <header className="party-title">
      <h1>{games[game].title}</h1>
      <p><Icon size={17}/>{room?"Room "+room.code:mode==="solo"?"Solo":"Same device"} <i/>{view.level}</p>
    </header>
    <section className="party-board" key={start}>
      {view.game==="curling"?<CurlingGame {...actions} view={view}/>:
        view.game==="bank"?<BankGame {...actions} view={view}/>:
        view.game==="conquest"?<ConquestGame {...actions} view={view}/>:
        view.game==="auction"?<AuctionGame {...actions} view={view}/>:
        view.game==="sprint"?<SprintGame {...actions} view={view}/>:
        view.game==="echo"?<EchoGame {...actions} view={view} offset={room?.offset ?? 0}/>:
        view.game==="sketch"?<SketchGame {...actions} view={view}/>:
        view.game==="signal"?<SignalGame {...actions} view={view}/>:
        view.game==="sync"?<SyncGame {...actions} view={view}/>:<TriviaGame {...actions} view={view}/>}
      {!!won && !closed && <Confetti/>}
    </section>
    <div className="party-scores" role="list" aria-label="Scores">
      {names.map((name,i)=><div key={i} role="listitem" data-seat={i+1} data-me={mode==="online" && i+1===seat}>
        <span title={name}>{name}{mode==="online" && i+1===seat?" (you)":""}</span>
        <b><Trophy size={14}/>{points[i]}</b>
      </div>)}
    </div>
    {room && <p role="status" className="party-message">{closed?expired?"Room expired":"Room closed":
        reconnecting?"Reconnecting…":error || (room.online.some(v=>!v)?"A player is offline.":
          room.rematch[seat-1]?"Waiting for the other players…":room.rematch.some(Boolean)?"Play again?":"")}</p>}
    <div className="party-tools">
      {(done || closed) && <ResultAction room={room} closed={closed} actions={{...props,again}}/>}
      {!closed && <button className="tool" onClick={props.rules}><CircleHelp/>How to play</button>}
    </div>
  </main>;
}
