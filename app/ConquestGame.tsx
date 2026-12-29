import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { ArrowRight, Bot, Crown, Hexagon, Hourglass, Layers, Trophy } from "lucide-react";
import type { ConquestView } from "../lib/conquest.js";
import { conquestMap, conquestChoices } from "../lib/conquestBoard.js";
import type { PartyProps } from "../lib/partyTypes";
import { ConquestStone, stones } from "./ConquestArt";
import "./conquest.css";

const playerColors = ["#ff8978","#74bdff","#ffda68","#71ddb0","#c6a2ff","#ff9dcc","#ffaf64","#54d7d7"];
const center = 64;
const h = center/Math.sqrt(3);
const corners = [[32,-h/2],[32,h/2],[0,h],[-32,h/2],[-32,-h/2],[0,-h]];
const outline = corners.map(p=>p.join()).join(" ");
const edges = corners.map((p,i)=>"M"+p.join()+"L"+corners[(i+1)%6].join());
type Props = PartyProps<ConquestView>;
type Moves = ReturnType<typeof conquestChoices>;

function MapBoard({view,moves,active,preview,choose,hover}:{
  view:ConquestView; moves:Moves; active:boolean; preview:number;
  choose:(color:number)=>void; hover:(color:number)=>void;
}) {
  const {radius,owners,turn,gems,homes,last}=view;
  const map=conquestMap(radius);
  const width=center*(radius+.5)+6;
  const height=center*radius*Math.sqrt(3)/2+h+6;
  const highlights = new Set<number>(active?moves[preview]?.claimed:[]);
  const legal = new Set<number>(moves.flatMap(choice=>choice?.tiles??[]));
  const playing=view.phase==="play";
  return <div className="conquest-map">
    <svg viewBox={[-width,-height,width*2,height*2+4].join(" ")}
      aria-hidden className="conquest-land" onMouseLeave={()=>hover(-1)}>
      {/* The hit area for each gem is the whole hex. A separate set of large
          buttons provides identical moves for keyboard and small screens. */}
      {map.map(({index,x,y}:{index:number;x:number;y:number})=>{
        const owner=owners[index], color=gems[index];
        const home=owner && homes[owner-1]===index;
        const highlighted=highlights.has(index);
        const live=active && legal.has(index);
        const recent=owner && last?.claimed.includes(index);
        const position=`translate(${x*center} ${y*center})`;
        return <g key={index} transform={position} data-cell={index} data-owner={owner}
          data-pick={live?color:undefined} data-preview={highlighted||undefined}
          onClick={live?()=>choose(color):undefined}
          onMouseEnter={()=>hover(live ? color : -1)}>
          <polygon points={outline}
            fill={owner?playerColors[owner-1]:highlighted?playerColors[turn-1]:stones[color].tint}
            stroke={owner?"#201f2f44":"#201f2f"} strokeWidth={owner?1.8:2.2} />
          {owner ? <g key={owner+"."+view.board} className={recent?"conquest-planted":undefined}>
            {home && <circle fill="#fffefa" stroke="#201f2f" strokeWidth="3" r="21"/>}
            <text y={home?"10":"7"} textAnchor="middle" fontSize={home?"29":"21"}
              fill="#201f2f" opacity={home?1:.68}>{owner}</text>
            {home && <path stroke="#201f2f" strokeWidth="2.5" transform="translate(0 2)" strokeLinejoin="round" fill="#ffcd39"
              d="M-11-16l-4-13 9 5 6-8 6 8 9-5-4 13Z"/>}
          </g> : <g opacity={!playing || legal.has(index) || highlighted?1:.62}>
            <g transform={highlighted?"scale(1.22)":legal.has(index)?"scale(1.08)":"scale(.84)"}>
              <ConquestStone color={color}/>
            </g>
          </g>}
        </g>;
      })}
      <g fill="none" pointerEvents="none" strokeLinecap="round">
        {map.map(({index,neighbors,x,y}:{index:number;neighbors:number[];x:number;y:number})=>{
          const owner=owners[index];
          const contour=edges.filter((_,i)=>neighbors[i]<0 || owner && owners[neighbors[i]]!==owner).join("");
          if (!contour) return null;
          return <g key={index} transform={`translate(${x*center} ${y*center})`}>
            <path d={contour} stroke="#201f2f" strokeWidth={owner?6:4}/>
            {owner===turn && playing && <path d={contour} stroke="white" strokeWidth="2.6"
              strokeDasharray="7 5" className="conquest-dash"/>}
          </g>;
        })}
      </g>
    </svg>
  </div>;
}

function standings(view:ConquestView,names:string[]) {
  const totals = view.points.map((_,i)=>view.owners.filter(n=>n===i+1).length);
  const best = Math.max(...totals);
  const leaders = names.filter((_,i)=>totals[i]===best);
  const line=leaders.length===1?leaders[0]+" took":"Tied at";
  return line+" "+best+" hexes this board";
}

export function ConquestGame({view,names,seat,mode,now,pending,disabled,send}:Props) {
  const {stage,phase,turn,board,rounds,owners,last,winner,draw}=view;
  const [hovered, setHovered]=useState({stage:0,color:-1});
  const preview=hovered.stage===stage?hovered.color:-1;
  const revealing=phase==="reveal";
  const bot=view.botSeats.includes(turn);
  const active=!disabled && !pending && !revealing && !bot && turn===seat;
  const moves:Moves=useMemo(()=>revealing?[]:conquestChoices(view),[view,revealing]);
  const remaining=owners.filter(n=>!n).length;
  const countDown=Math.max(0,Math.ceil((view.until-now)/1000));
  const yourTurn=mode!=="local" && turn===seat && !bot;
  const final=!!winner || draw;
  const nextName=names[turn-1];
  const turnText=yourTurn?"Your turn":nextName+"’s turn";
  const title=draw?"It’s a tie!":winner ? names[winner-1]+(names[winner-1]==="You"?" win!":" wins!") :
    revealing?"Board complete":turnText;
  const instruction=active?"Pick a gem touching your land.":
    bot?"Choosing a gem…":"Waiting for a gem choice.";
  const repeat=last?.seat===turn && !revealing;
  function choose(color:number) {
    if (active && moves[color]) void send({kind:"pick",phase,stage,color});
  }
  function hover(color:number) {
    if (active) setHovered({stage,color});
  }
  const press=useEffectEvent((e:KeyboardEvent)=>{
    if (e.defaultPrevented || e.repeat || e.metaKey || e.altKey || e.ctrlKey || !/^[1-6]$/.test(e.key)) return;
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("input,textarea,select"))) return;
    choose(Number(e.key)-1);
  });
  useEffect(()=>{
    if (!active) return;
    window.addEventListener("keydown",press);
    return ()=>window.removeEventListener("keydown",press);
  },[active]);
  return <div className="conquest-panel" data-stage={stage} data-turn={turn} data-phase={phase}>
    <div className="conquest-strip">
      <span><Layers/>Board {board} of {rounds}</span>
      {!revealing && view.seconds>0 && !bot && <span className="conquest-time" role="timer" data-low={countDown<=5}>
        <Hourglass/>{countDown}s</span>}
      <span><Hexagon/>{remaining} open</span>
    </div>
    <MapBoard {...{view,moves,active,preview,choose,hover}}/>
    <div className="conquest-head">
      <div role="status" aria-atomic="true" className="conquest-turn">
        {last && <span className="sr-only">{names[last.seat-1]} gained {last.gain}. </span>}
        {revealing?<Trophy fill="#ffce45"/>:
          <i aria-hidden style={{background:playerColors[turn-1]}}>{bot?<Bot/>:turn}</i>}
        <h2>{title}</h2>
        {active && <span className="sr-only">. Available keys, {moves.map((move,i)=>
          move && (i+1)+" for "+stones[i].name+", plus "+move.gain).filter(Boolean).join(". ")}</span>}
      </div>
      <p>{revealing ? final ? (draw?"Shared first place":Math.max(...view.points)+" total points") :
        standings(view,names) : instruction}</p>
    </div>
    {revealing ?
      <div className="conquest-summary">
        {!final && <strong className="conquest-total">Total points</strong>}
        <div className="conquest-ranks" role="list" aria-label="Total points">{names.map((name,i)=>({name,i,value:view.points[i]}))
          .sort((a,b)=>b.value-a.value).map(({name,i,value})=>
            <div key={i} role="listitem"><i style={{background:playerColors[i]}}>{i+1}</i>
              <span>{name}{mode==="online" && i+1===seat?" (you)":""}</span>
              {value===Math.max(...view.points) && <Crown size={18} fill="#ffce45"/>}<b>{value}</b></div>)}</div>
        {!final && (seat ? <button className="pill dark" disabled={pending || disabled}
          onClick={()=>void send({kind:"next",phase,stage})}>Next board <ArrowRight size={18}/></button>
          : <p>Waiting for the next board…</p>)}
      </div> :
      <div className="conquest-controls">
        <div className="conquest-colors" role="group" aria-label="Claim a gem">
          {moves.map((choice,i)=>{
            const {name,tint}=stones[i];
            return <button key={i} disabled={!choice || !active} className="conquest-gem"
              aria-keyshortcuts={String(i+1)}
              aria-label={name+(choice?" +"+choice.gain:" unavailable")}
              title={name+" ("+(i+1)+")"} data-option={i} data-available={!!choice}
              style={{background:choice ? tint : undefined}} onClick={()=>choose(i)}
              onFocus={()=>hover(i)} onBlur={()=>hover(-1)}
              onMouseEnter={()=>hover(i)} onMouseLeave={()=>hover(-1)}>
              <svg viewBox="-24 -24 48 48" aria-hidden><ConquestStone color={i}/></svg>
              <b>{choice?"+"+choice.gain:"–"}</b><kbd>{i+1}</kbd>
            </button>;
          })}
        </div>
        <div className="conquest-note">
          {last ? <>
            {last.timedOut && <Hourglass size={15} aria-label="Timed out"/>}
            <span>{names[last.seat-1]}</span>
            <svg viewBox="-23 -23 46 46" aria-label={stones[last.color].name}>
              <ConquestStone color={last.color}/></svg>
            <b>+{last.gain}</b>
            {repeat && <em>{active?"Go again":"Goes again"}</em>}
          </> : <>Each hex scores a point</>}
        </div>
      </div>}
  </div>;
}
