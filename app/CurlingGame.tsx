import {
  useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState,
  type PointerEvent,
} from "react";
import { ArrowRight, Clock3, Crosshair, Flag, Star, Trophy } from "lucide-react";
import type { PartyProps } from "../lib/partyTypes";
import { FLIGHT_MS, type CurlingView } from "../lib/curling.js";
import {
  RINGS, RINK, aimAt, distanceToHouse, guide, simulate, type Aim, type Point, type Stone,
} from "../lib/curlingPhysics.js";
import "./curling.css";

type Props = PartyProps<CurlingView>;
const { width, height, house, middle, start, radius } = RINK;
const colors = ["#ff7965","#70bbff","#ffd654","#68dbab","#cf9cff","#ff95cc","#ffa655","#5ee5df"];
const ice = "#dcf6ff";
const ink = "#201f2f";
const portraitQuery = "(max-width: 610px) and (orientation: portrait)";
const namesOfBends = ["Curl left","Straight","Curl right"];
const range = (n:number) => Array.from({length:n},(_,i)=>i);
const clamp = (n:number) => Math.max(0,Math.min(1,n));

function positionLabel({x,y}:Point,portrait:boolean) {
  const across=Math.round(portrait?y-middle:x-house);
  const vertical=Math.round(portrait?house-x:y-middle);
  const parts=[];
  if (across) parts.push(Math.abs(across)+(across>0?" right of":" left of"));
  if (vertical) parts.push(Math.abs(vertical)+(vertical>0?" below":" above"));
  return parts.length ? parts.join(" and ")+" center" : "at center";
}

function Ice({portrait}:{portrait:boolean}) {
  const texture=useId();
  return <>
    <defs>
      <pattern id={texture} width="89" height="79" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)">
        <path d="M4 32h24m8 0h9M18 18h14M53 63h31" stroke="#fffeff" strokeWidth="3" strokeLinecap="round"/>
        <path d="M4 48h19m37-38h27" stroke="#c5e9f9" strokeWidth="2" strokeLinecap="round"/>
      </pattern>
    </defs>
    <path fill={ice} d="M0 0H760V360H0Z"/>
    <path fill={"url(#"+texture+")"} opacity=".7" d="M0 0H760V360H0Z"/>
    <path fill="#f8fdff" opacity=".5" d="M7 341 184 0H254L71 360H0ZM90 360 277 0H316L134 360ZM374 360 560 0H686L499 360Z"/>
    <g strokeLinecap="round" fill="none">
      <path d="M0 180h760" stroke="#89bdd9" strokeWidth="3" strokeDasharray="14 12"/>
      <path d="M132 0v360M584 0v360" stroke="#89bdd9" strokeWidth="3"/>
      <path d="M391 0v360" stroke="#ef8c89" strokeWidth="6"/>
      <path d="M39 143v74m0-37h53" stroke="#5fa6db" strokeWidth="9"/>
      <g stroke="#fff" strokeWidth="5">
        <path d="M290 81h16m-8-8v16M199 264h12m-6-6v12M716 86h13m-6-6v12M497 39h10m-5-5v10"/>
      </g>
      <rect x="3" y="3" width="754" height="354" rx="20" stroke="#a5d6eb" strokeWidth="9"/>
    </g>
    <g transform={"translate("+house+" "+middle+")"}>
      {RINGS.map((r,i)=><circle key={r} r={r} stroke={["#3b78c3","#3b78c3","#dd5146"][i]}
        strokeWidth={i===0?4:3} fill={["#74b9fa","#fffefa","#ff8170"][i]}/>)}
      <path d="M-124 0h248M0-124v248" stroke="#486783" strokeWidth="2" opacity=".44"/>
      <circle r="10" fill="#fffefa" stroke="#da4b47" strokeWidth="3"/>
      {RINGS.map((r,i)=><g key={r} transform={"rotate("+(portrait?90:0)+") translate(0 "+(20-r)+")"}>
        <text textAnchor="middle" y="6" fontSize="18" fontWeight="950" fill={ink} opacity=".72">{i+1}</text>
      </g>)}
    </g>
  </>;
}

function Rock({stone,portrait,best=false,ready=false}:{stone:Stone;portrait:boolean;best?:boolean;ready?:boolean}) {
  const {seat,x,y}=stone;
  const color=colors[seat-1];
  return <g className="curl-rock" data-seat={seat} data-ready={ready} transform={"translate("+x+" "+y+") rotate("+(portrait?90:0)+")"}
    stroke={ink} strokeWidth="2.6" strokeLinejoin="round">
    {ready && <circle className="curl-halo" r="30" fill={color} fillOpacity=".28" stroke={color} strokeWidth="3"/>}
    <ellipse cy="5" rx={radius} ry="20" fill="#7eacc5" stroke="none" opacity=".44"/>
    <circle cy="1.5" r={radius} fill="#727b95"/>
    <circle cy="-1.5" r={radius} fill="#f7f8ff"/>
    <circle cy="-1.5" r="17" strokeWidth="2" fill={color}/>
    <path d="M-11-11Q-5-17 3-15" fill="none" stroke="white" strokeWidth="2.8" strokeLinecap="round" opacity=".75"/>
    <text y="6.3" fontSize="22" textAnchor="middle" fill={ink} fontWeight="950" stroke="none">{seat}</text>
    {best && <path d="M15-30l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" fill="#ffdb51" strokeWidth="2.3"/>}
  </g>;
}

function Guide({view,aim}:{view:CurlingView;aim:Aim}) {
  const reach=view.level==="easy"?1:view.level==="medium"?.83:.52;
  const ray=range(29).map(i=>guide(aim,i/28*reach)).map(p=>p.x+","+p.y).join(" ");
  const impact=view.level==="easy" && view.stones.length
    ? simulate(view.stones,view.turn,view.index+1,aim).stones.find(s=>s.id===view.index+1) : null;
  return <g fill="none" strokeLinecap="round">
    <polyline points={ray} stroke="white" strokeWidth="7" opacity=".82"/>
    <polyline points={ray} stroke={ink} strokeDasharray="5 13" strokeWidth="4"/>
    {impact && Math.hypot(impact.x-aim.x,impact.y-aim.y)>5 &&
      <circle r={radius} cx={impact.x} cy={impact.y} stroke={ink} strokeDasharray="5 5" strokeWidth="3"
        fill={colors[view.turn-1]} fillOpacity=".46"/>}
    <g transform={"translate("+aim.x+" "+aim.y+")"} stroke={ink} strokeWidth="3">
      <circle r="14" fill="#fff" fillOpacity=".7"/>
      <path d="M-22 0h13m18 0h13M0-22v13m0 18v13"/>
      <circle r="4.5" fill={colors[view.turn-1]} strokeWidth="2"/>
    </g>
  </g>;
}

function useFlight(view:CurlingView,now:number) {
  const {stones,turn,index,until,shot}=view;
  const moving=useMemo(()=>shot && simulate(stones,turn,index+1,shot,true),[stones,turn,index,shot]);
  const [fraction,advance]=useState(0);
  const initial=useEffectEvent(()=>clamp(1-(until-now)/FLIGHT_MS));
  useLayoutEffect(()=>{
    if (!shot) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      advance(1);
      return;
    }
    const from=initial();
    const startTime=performance.now();
    let frame=0;
    function animate() {
      const progress=clamp(from+(performance.now()-startTime)/FLIGHT_MS);
      advance(progress);
      if (progress<1) frame=requestAnimationFrame(animate);
    }
    animate();
    return ()=>cancelAnimationFrame(frame);
  },[!!shot,until]);
  if (!moving || fraction===1) return { rocks:moving?.stones ?? stones, trail:[], contact:null };
  const {frames,hit}=moving;
  // A short throw can settle in fewer steps than the display refreshes.
  // Interpolate between physics samples, matching by id when a stone goes out.
  const stamp=(frames.length-1)*fraction;
  const current=Math.floor(stamp);
  const rocks=frames[current].map(stone=>{
    const next=frames[current+1].find(s=>s.id===stone.id);
    if (!next) return stone;
    return {...stone, x:stone.x+(next.x-stone.x)*(stamp-current), y:stone.y+(next.y-stone.y)*(stamp-current)};
  });
  const trail=frames.slice(Math.max(0,current-10),current).map(f=>f.find(s=>s.id===index+1)).filter(Boolean) as Stone[];
  const contact=hit>=0 && current>=hit && current<hit+10 ? frames[hit].find(s=>s.id===index+1) : null;
  return {rocks,trail,contact};
}

function Bend({bend}:{bend:number}) {
  return <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden fill="none"
    stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d={"M12 21Q"+(12+16*bend)+" 12 12 3"}/>
    <path transform={"rotate("+(bend*-47)+" 12 3)"} d="M7 8l5-5 5 5"/>
  </svg>;
}

function announcement(view:CurlingView,names:string[],seat:number) {
  if (view.draw) return "It’s a tie!";
  if (view.winner) return view.mode!=="local" && view.winner===seat ? "You win!" : names[view.winner-1]+" wins!";
  if (view.phase==="reveal") return "End complete";
  if (view.spent) return "Time’s up!";
  const mine=view.mode!=="local" && seat===view.turn && !view.botSeats.includes(view.turn);
  if (view.phase==="slide") return mine?"Your stone":names[view.turn-1]+" slides";
  return mine?"Your turn":names[view.turn-1]+"’s turn";
}

function Sheet({view,seat,names,mode,now,disabled,pending,send}:Props) {
  const [portrait,orient]=useState(()=>window.matchMedia(portraitQuery).matches);
  const [aim,adjust]=useState<Aim>(()=>aimAt(house-71,middle,0));
  const {turn,phase,count,stage,index,until,botSeats}=view;
  const reel=useFlight(view,now);
  const drag=useRef<{id:number;fromStone:boolean}|null>(null);
  const surface=useRef<SVGGElement>(null);
  const helpId=useId();
  const bot=botSeats.includes(turn);
  const reveal=phase==="reveal";
  const showing=!disabled && !bot && seat===turn && phase==="aim";
  const active=showing && !pending;
  const done=!!view.winner || view.draw;
  const winner=view.closest ? view.stones.filter(s=>s.seat===view.closest)
    .sort((a,b)=>distanceToHouse(a)-distanceToHouse(b))[0] : null;
  const clock=phase==="aim" && !bot && until ? Math.max(0,Math.ceil((until-now)/1000)) : 0;
  const status=announcement(view,names,seat);
  const hint=showing?"Aim on the ice or drag the stone to throw.":
    phase==="slide"?view.spent?"Shot skipped.":"Watch where the stone lands.":
    bot?names[turn-1]+" is lining up a shot…":"Waiting for "+names[turn-1]+" to slide…";

  useEffect(()=>{
    const screen=window.matchMedia(portraitQuery);
    const rotate=()=>{drag.current=null;orient(screen.matches);};
    screen.addEventListener("change",rotate);
    return ()=>screen.removeEventListener("change",rotate);
  },[]);
  useEffect(()=>{ if (!active) drag.current=null; },[active]);

  function slide(target:Aim) {
    if (active) void send({kind:"slide",stage,phase,...target});
  }
  function position(event:PointerEvent<SVGSVGElement>):Point | null {
    const matrix=surface.current?.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  }
  function begin(event:PointerEvent<SVGSVGElement>) {
    if (!active || event.button!==0 || drag.current) return;
    const at=position(event);
    if (!at) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const fromStone=Math.hypot(at.x-start,at.y-middle)<=52;
    drag.current={id:event.pointerId,fromStone};
    if (!fromStone) adjust(aimAt(at.x,at.y,aim.bend));
  }
  function steer(event:PointerEvent<SVGSVGElement>,release=false) {
    const action=drag.current;
    if (!active || !action || action.id!==event.pointerId) return;
    if (release) drag.current=null;
    const at=position(event);
    if (!at || action.fromStone && at.x<RINK.release) return;
    const target=aimAt(at.x,at.y,aim.bend);
    adjust(target);
    if (release && action.fromStone && at.x<=width+12 && at.y>=-12 && at.y<=height+12) slide(target);
  }
  function cancel(event:PointerEvent<SVGSVGElement>) {
    if (drag.current?.id===event.pointerId) drag.current=null;
  }
  const keyboard=useEffectEvent((event:KeyboardEvent)=>{
    if (!active || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented ||
        event.target instanceof HTMLInputElement || document.querySelector("dialog[open]")) return;
    const dx=Number(event.key==="ArrowRight")-Number(event.key==="ArrowLeft");
    const dy=Number(event.key==="ArrowDown")-Number(event.key==="ArrowUp");
    const step=event.shiftKey?35:7;
    if (dx || dy) {
      adjust(a=>aimAt(a.x+(portrait?-dy:dx)*step,a.y+(portrait?dx:dy)*step,a.bend));
      if (event.target instanceof HTMLButtonElement) event.target.blur();
    } else if (["1","2","3"].includes(event.key)) {
      adjust(a=>({...a,bend:Number(event.key)-2}));
    } else if (event.key==="Enter" && !event.repeat && !(event.target instanceof HTMLButtonElement)) {
      slide(aim);
    } else return;
    event.preventDefault();
  });
  useEffect(()=>{
    const listen=(e:KeyboardEvent)=>keyboard(e);
    window.addEventListener("keydown",listen);
    return ()=>window.removeEventListener("keydown",listen);
  },[]);
  const stoneDescription=view.stones.map(s=>names[s.seat-1]+" "+positionLabel(s,portrait)).join(". ");
  return <section className="curl-sheet" data-portrait={portrait} data-phase={phase} data-stage={stage} data-timed={view.seconds>0}>
    <div className="curl-header">
      <span className="curl-end"><Flag size={16}/>End {view.end}/{view.rounds}</span>
      <h2 role="status" className="curl-status" title={status}>
        {reveal?<Trophy size={22} fill="#ffda65"/>:<b style={{background:colors[turn-1]}}>{turn}</b>}
        <span>{status}</span>
      </h2>
      <span className="curl-stone-count">
        {clock>0 && <span className="curl-clock" data-low={clock<=5}><Clock3 size={17}/>{clock}s</span>}
        {!reveal && <span>Stone {Math.floor(index/count)+1}/2</span>}
      </span>
    </div>
    <svg className="curl-rink" role="group" viewBox={portrait?"0 0 360 760":"0 0 760 360"} tabIndex={active?0:-1}
      aria-label="Curling rink" aria-describedby={helpId} aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown 1 2 3 Enter"
      data-active={active} onPointerDown={begin} onPointerMove={e=>steer(e)}
      onPointerUp={e=>steer(e,true)} onLostPointerCapture={cancel} onPointerCancel={cancel}>
      <g ref={surface} transform={portrait?"translate(0 760) rotate(-90)":undefined} aria-hidden>
        <Ice portrait={portrait}/>
        {reel.trail.map((rock,i)=><circle key={i} cx={rock.x} cy={rock.y} fill={colors[turn-1]}
          r={5+1.3*i} opacity={.05*i}/>)}
        {reel.rocks.map(rock=><Rock key={rock.id} stone={rock} portrait={portrait} best={rock.id===winner?.id}/>)}
        {showing && <Guide view={view} aim={aim}/>}
        {phase==="aim" && <Rock stone={{id:index+1,seat:turn,x:start,y:middle}} portrait={portrait} ready={active}/>}
        {reel.contact && <g transform={"translate("+reel.contact.x+" "+reel.contact.y+")"} stroke="#fff" strokeWidth="5" strokeLinecap="round">
          {range(7).map(i=><path key={i} transform={"rotate("+i*51+")"} d="M0-31v-13"/>)}
        </g>}
      </g>
    </svg>
    <p className="sr-only" id={helpId}>Use the arrow keys to aim, Shift for larger steps, 1 to 3 for curl and Enter to slide. {stoneDescription}</p>
    {showing && <span role="status" className="sr-only">Aim {positionLabel(aim,portrait)}. {namesOfBends[aim.bend+1]}.</span>}
    {reveal ? <div className="curl-results">
      <div className="curl-added" role="list" aria-label="Points this end">
        {view.gains.map((gain,i)=><span key={i} role="listitem" style={{background:colors[i]}}>
          <span>{names[i]}</span>{view.closest===i+1 && <Star size={15} fill="#fffefa" aria-label="Closest"/>}
          <b>+{gain}</b>
        </span>)}
      </div>
      {!done && (seat?<button className="pill dark" disabled={disabled || pending}
        onClick={()=>void send({phase,stage,kind:"next"})}>Next end<ArrowRight size={19}/></button>:
        <p>Waiting for the next end…</p>)}
    </div> : <>
      <div className="curl-actions">
        {showing ? <>
          <div className="curl-bends" role="group" aria-label="Curl direction">
            <span>Curl</span>
            {[-1,0,1].map(bend=><button key={bend} aria-label={namesOfBends[bend+1]} title={namesOfBends[bend+1]}
               aria-pressed={aim.bend===bend} disabled={pending} onClick={()=>adjust(a=>({...a,bend}))}>
              <Bend bend={bend}/>
            </button>)}
          </div>
          <button className="pill dark curl-slide" disabled={pending} onClick={()=>slide(aim)}>
            <Crosshair size={20}/>{pending?"Sending…":"Slide"}
          </button>
        </> : <p className="curl-wait">{hint}</p>}
      </div>
      {showing && <p className="curl-hint">{hint}</p>}
    </>}
    <div className="curl-key" aria-label="Points per ring">
      <span><i/>1</span><span><i/>2</span><span><i/>3</span>
      <span><Star size={17} fill="#ffda65"/>Closest +1</span>
    </div>
  </section>;
}

export function CurlingGame(props:Props) {
  return <Sheet key={props.view.stage} {...props}/>;
}
