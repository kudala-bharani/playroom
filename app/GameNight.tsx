import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, ArrowRight, CircleCheck, Crown, Dices, Eye, ListOrdered, LogOut, Heart,
  Pencil, Play, Shuffle, Sparkles, Trophy, UsersRound, WifiOff, UserMinus,
} from "lucide-react";
import { canAddBots, canSeatFour, seatLimit } from "../lib/gameOptions.js";
import { games, isParty, type GameId } from "../lib/local";
import type { GameRules, Member, Night, NightCommand, Session } from "../lib/online";
import { Invite } from "./Invite";
import { GameArt, Spark } from "./Art";
import { RulePicker, Segments, partyText, ruleDefaults } from "./PartySetup";

type Props = {
  room:Session; pending:boolean; error:string; reconnecting:boolean;
  manage:(command:NightCommand)=>Promise<boolean>;
  leave:()=>void;
};

function NightArt() {
  return <svg className="night-art" viewBox="0 0 210 114" fill="none" aria-hidden>
    <Spark x={36} y={44} color="#ffda65" s={.8}/>
    <Spark x={175} y={74} color="#c0adff" s={.7} angle={12}/>
    <g stroke="#201f2f" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M24 76l11 -5m-1 17 11-10m118-39 11-13m-6 22 16-6"/>
      <g transform="rotate(-11 91 58)">
        <path d="M57 17h72v33q0 17-24 28l3 10h16v13H62V88h16l3-10Q57 67 57 50z" fill="#ffda65"/>
        <path d="M57 29H44q0 32 21 32m64-32h13q0 32-21 32m-40 19h24M74 88h38"/>
        <path d="M68 29v16" stroke="#fff9de" strokeWidth={6}/>
        <path d="M93 29l5 11 13 1-10 9 3 13-11-7-11 7 3-13-10-9 13-1z" strokeWidth={3} fill="#ff7165"/>
      </g>
      <g transform="rotate(15 140 77)">
        <rect x="118" y="58" width="40" height="43" rx="9" fill="#a98ef1"/>
        <rect x="118" y="54" width="40" height="41" rx="9" fill="#d1bcff"/>
        <path d="M129 65h.1m18 0h.1m-9 9h.1m-9 10h.1m18 0h.1" strokeWidth={6}/>
      </g>
    </g>
  </svg>;
}

export function CreateNight({create,busy,error}:{create:(name:string)=>void;busy:boolean;error:string}) {
  const [name,setName]=useState("");
  return <form className="night-create" onSubmit={e=>{e.preventDefault(); if (!busy) create(name);}}>
    <NightArt/>
    <h2 id="dialog-title">Game night</h2>
    <p>Invite friends once, switch games together and keep score all night.</p>
    <label>Your name <small>Optional</small>
      <input className="night-input" value={name} placeholder="Player 1" autoComplete="off" maxLength={14}
        onChange={e=>setName(e.target.value)} readOnly={busy}/>
    </label>
    {error && <p role="alert">{error}</p>}
    <button className="pill dark wide" disabled={busy}><Sparkles size={20}/>{busy?"Creating…":"Create room"}</button>
    <p className="night-size">Up to 8 people · One room link</p>
  </form>;
}

export function NightButton({room,open}:{room:Session;open:()=>void}) {
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{
    if (!room.deadline) return;
    setNow(Date.now());
    const interval=window.setInterval(()=>setNow(Date.now()),250);
    return ()=>window.clearInterval(interval);
  },[room.deadline]);
  const left=room.deadline ? Math.max(0,Math.ceil((room.deadline-now-(room.offset??0))/1000)) : null;
  const Icon=room.seat ? Trophy : Eye;
  return <button className="pill light night-button" onClick={open} title="Room, scores and games"
    aria-label="Room and scores" aria-haspopup="dialog" data-low={left!==null && left<=5}>
    {left===null?<><Icon size={20}/><span>{room.seat?"Room":"Watching"}</span></>:
      <><span>{room.seat?"Room":"Watching"}</span><Icon size={18}/><b role="timer">{left}s</b></>}
  </button>;
}

function Scorebook({night,pending,manage}:{night:Night} & Pick<Props,"pending"|"manage">) {
  const [remove,setRemove]=useState<number|null>(null);
  const ranking=night.members.toSorted((a,b)=>b.wins-a.wins || a.id-b.id);
  return <section className="night-roster" aria-label="Game night standings">
    <div className="night-heading"><h3><Trophy/>Standings</h3><small>{night.completed} played</small></div>
    <ol>{ranking.map(m=>{
      const seat=night.seats.indexOf(m.id)+1;
      const role=seat?"Seat "+seat+(m.watch?" · Sitting out next":""):m.watch?"Watching":night.lobby?"Ready":"Up next";
      return <li key={m.id} data-you={m.id===night.me}>
        <span className={"night-avatar ink-"+((m.id-1)%8)} aria-hidden>{Array.from(m.name)[0].toUpperCase()}</span>
        <div><strong>{m.name} {m.id===night.me && <small>(you)</small>}
            {m.id===night.host && <Crown aria-label="Host" fill="#ffda65"/>}</strong>
          <small>{m.online?role:<><WifiOff size={13}/> Offline</>}{m.draws>0?" · "+m.draws+" tied":""}</small>
          {night.lobby && night.me===night.host && !m.online && m.id!==night.host &&
            (remove===m.id ? <div className="night-remove">
              <button disabled={pending} onClick={()=>void manage({action:"remove",member:m.id})}>Remove</button>
              <button onClick={()=>setRemove(null)}>Cancel</button>
            </div> : <button className="night-clear" onClick={()=>setRemove(m.id)}><UserMinus size={14}/>Clear spot</button>)}
        </div>
        <b>{m.wins}<small>{m.wins===1?"win":"wins"}</small></b>
      </li>;
    })}</ol>
    {night.history.length>0 && <details>
      <summary><ListOrdered size={17}/>Recent games</summary>
      {night.history.map(h=><div key={h.number} className="night-history">
        <span>{games[h.game].title}{h.timeout?" · time":""}</span>
        <b>{h.names.join(" + ") || "Draw"}</b>
      </div>)}
    </details>}
  </section>;
}

function Membership({room,manage,pending,error,reconnecting}:Props) {
  const n=room.night!;
  const me=n.members.find(m=>m.id===n.me)!;
  const host=n.members.find(m=>m.id===n.host);
  const [editing,setEditing]=useState(false);
  const [name,setName]=useState(me.name);
  async function rename(e:FormEvent) {
    e.preventDefault();
    if (!pending && name.trim() && await manage({action:"name",name})) setEditing(false);
  }
  return <div className="night-members">
    <Invite code={room.code} compact/>
    <Scorebook night={n} pending={pending} manage={manage}/>
    {editing ? <form className="night-rename" onSubmit={rename}>
      <input aria-label="Your name" className="night-input" maxLength={14} autoFocus value={name}
        onChange={e=>setName(e.target.value)} onFocus={e=>e.target.select()} onKeyDown={e=>{
          if(e.key==="Escape") {e.preventDefault();setEditing(false);}
        }}/>
      <button className="pill dark" disabled={pending || !name.trim()}>Save</button>
    </form> : <div className="night-links">
      <button onClick={()=>{setName(me.name);setEditing(true);}}><Pencil/>Rename</button>
      <button onClick={()=>void manage({action:"role",watch:!me.watch})} disabled={pending}>
        {me.watch?<><Play/>{!n.lobby && room.status==="waiting"?"Join game":"Play next"}</>:<><Eye/>{n.lobby?"Watch only":"Sit out next"}</>}
      </button>
    </div>}
    {host && !host.online && !me.watch && host.id!==me.id && <button className="pill light wide" disabled={pending}
      onClick={()=>void manage({action:"claim"})}><Crown size={18}/>Take over as host</button>}
    {reconnecting?<p role="status">Reconnecting…</p>:error && <p role="alert">{error}</p>}
  </div>;
}

const list=(Object.keys(games) as GameId[]).sort((a,b)=>Number(isParty(b))-Number(isParty(a)));
function Picker({choose,night,pending}:{choose:(id:GameId)=>void;night:Night;pending:boolean}) {
  const host=night.me===night.host;
  const own=night.members.find(m=>m.id===night.me)?.suggestion;
  const suggested=list.map(game=>({game,count:night.members.filter(m=>m.suggestion===game).length}))
    .filter(v=>v.count>0).sort((a,b)=>b.count-a.count);
  const count=night.members.filter(p=>p.online && !p.watch).length;
  const [filter,setFilter]=useState(count>4?"Party":count>2?"Group":"All");
  const visible=list.filter(id=>filter==="All" || (filter==="Party"?isParty(id):canSeatFour(id)));
  return <section className="night-picker">
    <div className="night-heading">
      <h3>{host?"Pick a game":"Suggest a game"}</h3>
      <button className="shuffle-night" disabled={pending} onClick={()=>choose(visible[Math.floor(Math.random()*visible.length)])}>
        <Shuffle/>{host?"Surprise me":"Random"}
      </button>
    </div>
    {suggested.length>0 && <div className="night-suggestions" aria-label="Group picks">
      {suggested.map(({game,count})=>
        <button key={game} disabled={pending} onClick={()=>choose(game)}
          aria-label={(host?"Set up ":own===game?"Withdraw ":"Suggest ")+games[game].title}
          data-mine={own===game}><Heart size={15}/>{games[game].title} · {count}</button>)}
    </div>}
    {!host && <small className="night-hint" role="status">{own?"You picked "+games[own].title+". Tap again to undo.":"Tap your pick to share it with the host."}</small>}
    <div className="night-filter" role="group" aria-label="Room games">
      {["All","Group","Party"].map(tab=><button key={tab} aria-pressed={filter===tab} onClick={()=>setFilter(tab)}>
        {tab==="Group"?"3+ players":tab}
      </button>)}
    </div>
    <div className="night-catalog">
      {visible.map(id=><button key={id} disabled={pending} className="night-pick" onClick={()=>choose(id)}
        aria-pressed={host?undefined:id===own} aria-label={(host?"Choose ":"Pick ")+games[id].title}>
        <GameArt game={id}/>
        <span><strong>{games[id].title}</strong>
          <small><UsersRound/>{canSeatFour(id)?(id==="signal"?"3–":"2–")+seatLimit(id):"2"} · {games[id].time}</small>
        </span>
      </button>)}
    </div>
  </section>;
}

function chooseSeats(members:Member[],max:number) {
  const ready=members.filter(p=>!p.watch && p.online);
  // Let friends who sat out catch up without changing the colors of a full lineup.
  if (ready.length>max) ready.sort((a,b)=>a.played-b.played);
  return ready.slice(0,max).sort((a,b)=>a.id-b.id).map(p=>p.id);
}
function Lineup({game,room,pending,reconnecting,manage,back,error}:Props & {game:GameId;back:()=>void}) {
  const night=room.night!;
  const max=seatLimit(game);
  const [selection,select]=useState<number[]|null>(null);
  const [rules,update]=useState<GameRules>(()=>ruleDefaults(game));
  const [extras,setExtras]=useState(0);
  const players=selection?.filter(id=>night.members.some(m=>m.id===id && !m.watch && m.online)) ?? chooseSeats(night.members,max);
  const options=[0,1,2,3].filter(n=>n+players.length<=max && (game!=="signal" || n+Math.max(players.length,2)>=3));
  const bots=canAddBots(game)?Math.max(options[0],Math.min(extras,options[options.length-1])):0;
  const busy=pending || reconnecting;
  const abandon=room.status==="playing";
  return <section className="night-lineup">
    <button className="night-back" onClick={back} disabled={busy}><ArrowLeft size={17}/>Other games</button>
    <div className="night-selection">
      <GameArt game={game}/><div><h3>{games[game].title}</h3>
      <p>{isParty(game)?partyText[game].hint:max===4?"2–4 players":"Two players"}</p></div>
    </div>
    <div className="setup party-settings">
      <fieldset disabled={busy}>
        <legend>Who’s playing? <small>{players.length}/{max}</small></legend>
        <div className="night-seats">
          {night.members.map(m=>{
            const picked=players.includes(m.id);
            return <button key={m.id} disabled={m.watch || !m.online} aria-pressed={picked}
              onClick={()=>select(picked?players.filter(id=>id!==m.id):players.length===max?[...players.slice(0,-1),m.id]:[...players,m.id])}>
              {picked?<CircleCheck size={17}/>:<Eye size={17}/>}
              {m.name}{!m.online && <WifiOff size={15}/>}
            </button>;
          })}
        </div>
        <small className="rule-note">{players.length<2?"Invite a friend or ask a watcher to select Play next.":
          players.length<night.members.length?"Unselected friends watch this game.":"Everyone is playing."}</small>
      </fieldset>
      {canAddBots(game) && players.length<max && <Segments disabled={busy} label="Add bots" items={options}
        value={bots} choose={setExtras} format={n=>n?n+" bot"+(n>1?"s":""):"None"}/>}
      <RulePicker game={game} rules={rules} change={update} bots={bots} busy={busy}/>
    </div>
    {error && <p role="alert">{error}</p>}
    {abandon && <p className="night-warn">Switching ends this unfinished round without a score.</p>}
    <button className="pill dark wide" onClick={()=>void manage({action:"switch",game,players,bots,...rules})}
      disabled={busy || players.length<2}><Play size={18} fill="currentColor"/>{abandon?"Switch game":"Start game"}</button>
  </section>;
}

export function NightHub(props:Props) {
  const {room,leave,manage,pending}=props;
  const n=room.night!;
  const host=n.host===n.me;
  const owner=n.members.find(m=>m.id===n.host);
  const [browse,setBrowse]=useState(false);
  const [game,choose]=useState<GameId|null>(null);
  const [confirm,setConfirm]=useState(false);
  const holder=useRef<HTMLDivElement>(null);
  const choosing=n.lobby || host && browse;
  async function suggest(id:GameId) {
    const chosen=n.members.find(m=>m.id===n.me)?.suggestion;
    if (await manage({action:"suggest",game:chosen===id?null:id})) {
      holder.current?.querySelector(".night-picker")?.scrollIntoView({block:"start"});
    }
  }
  useEffect(()=>{
    const dialog=holder.current?.closest("dialog");
    if (dialog) dialog.scrollTop=0;
    else if (game && window.innerWidth<791) holder.current?.querySelector(".night-lineup")?.scrollIntoView({block:"start"});
  },[game,choosing]);
  return <div ref={holder} className={"night-hub"+(n.lobby?" standalone":"")+(choosing?" choosing":"")}>
    {n.lobby?<h1>Game night</h1>:<h2 id="dialog-title">Game night</h2>}
    <p className="night-kicker">{n.lobby?host?"Invite your friends. One link lasts all night.":(owner?.name??"The host")+" is picking a game.":
      !room.seat?"You’re watching "+(room.game==="lobby"?"the room":games[room.game].title)+".":
      room.needsLineup ? host?"Someone is sitting out. Choose the next lineup.":"Someone is sitting out. The host can choose a new lineup." :
      room.seriesOver?"Series complete · "+room.round+" played":room.rules?.limit?"Round "+room.round+" of "+room.rules.limit:"Same room, different games. Wins carry over."}</p>
    {n.lobby && n.members.length>3 && <button className="night-jump" onClick={()=>
      holder.current?.querySelector(".night-picker, .night-lineup")?.scrollIntoView({block:"start"})}>
      <Dices size={18}/>{game?"Game setup":host?"Pick a game":"Suggest a game"}
    </button>}
    <div className="night-layout">
      <section className="night-left">
        <Membership {...props}/>
        {host && !n.lobby && !browse && <>
          <button className="pill dark wide" onClick={()=>setBrowse(true)}><Dices size={20}/>Change game<ArrowRight size={18}/></button>
          {confirm ? <div className="night-warn">
            <p>End this round for everyone? Unfinished games won’t count.</p>
            <div className="night-links">
              <button onClick={()=>setConfirm(false)}>Cancel</button>
              <button disabled={pending} onClick={()=>void manage({action:"lobby"})}>Return to lobby</button>
            </div>
          </div> : <button className="text-button lower" disabled={pending}
            onClick={()=>room.status==="playing"?setConfirm(true):void manage({action:"lobby"})}>Back to room lobby</button>}
        </>}
        {(!host || !choosing) && !n.lobby && <button className="night-exit" onClick={leave}><LogOut size={16}/>Leave room</button>}
        {n.lobby && <p className="night-size">Up to 8 people · One room link</p>}
      </section>
      {choosing && (host && game?<Lineup {...props} key={game} game={game} back={()=>choose(null)}/>:
        <Picker night={n} pending={pending} choose={host?choose:suggest}/>)}
    </div>
  </div>;
}
