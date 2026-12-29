import { useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Delete, Eye, Sparkles } from "lucide-react";
import { readyTime, type EchoView } from "../lib/echo.js";
import type { PartyProps } from "../lib/partyTypes";
import { SocialNext, SocialPanel, SocialPass, SocialWaiting } from "./SocialGame";
import { EchoArt, padColors } from "./EchoArt";
import "./echo.css";

type Props=PartyProps<EchoView> & {offset:number};

function Sequence({tiles, length, correct}: {tiles:number[]; length:number; correct?:number[]}) {
  return <span className="echo-sequence">
    {Array.from({length},(_,i)=>{
      const tile=tiles[i];
      const match=correct ? tile===correct[i] : undefined;
      return <b key={i} data-match={match} data-next={!correct && i===tiles.length}
        style={{background:tile && padColors[tile-1] || undefined}}
        aria-label={tile ? String(tile)+(correct?(match?" correct":" missed"):"") : "Empty"}>
        {tile || "·"}
      </b>;
    })}
  </span>;
}

function Results(props:Props) {
  const {view:v,names}=props;
  return <div className="echo-results">
    <h2><Sparkles size={24} fill="#ffe07a" aria-hidden/>The pattern</h2>
    <Sequence length={v.length} tiles={v.pattern}/>
    <ol aria-label="Results">
      {v.guesses.map((tiles,i)=><li key={i} data-perfect={v.gains[i]===v.length+2}>
        <strong title={names[i]}>{names[i]}</strong>
        {tiles?.length ? <Sequence length={v.length} tiles={tiles} correct={v.pattern}/> : <span>Time’s up</span>}
        <b>+{v.gains[i]}</b>
      </li>)}
    </ol>
    <p>1 per correct spot · 2 extra for a perfect match</p>
    <SocialNext {...props}/>
  </div>;
}

// Animate against the same clock as the server. Schedule just the next change
// instead of advancing by frames, so background tabs resume in the right place.
function useBeat(v:EchoView, offset:number) {
  const {watchAt,length,interval}=v;
  const [beat,setBeat]=useState(()=>watchAt ? Math.max(-1,Math.min(length,
    Math.floor((Date.now()+offset-watchAt)/interval))) : -1);
  useEffect(()=>{
    if (!watchAt || beat>=length) return;
    let timer:number;
    function change() {
      window.clearTimeout(timer);
      const elapsed=Date.now()+offset-watchAt;
      // New replies can adjust the clock estimate. Never play a flash twice.
      const current=Math.max(beat,Math.min(length,Math.floor(elapsed/interval)));
      setBeat(current);
      if (current<length) timer=window.setTimeout(change,(current+1)*interval-elapsed+1);
    }
    change();
    document.addEventListener("visibilitychange",change);
    return ()=>{
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange",change);
    };
  },[beat,watchAt,length,interval,offset]);
  return beat;
}

function Pads(props:Props) {
  const {view:v,disabled,pending,send,offset}=props;
  const [entry,setEntry]=useState<number[]>([]);
  const {watchAt,length,stage,phase,pattern}=v;
  const beat=useBeat(v,offset);
  const watching=beat>=0 && beat<length;
  const ready=beat>=length;
  const canEnter=ready && !disabled && !pending;
  const full=entry.length===length;
  const active=watching ? pattern[beat] : 0;
  function pick(tile:number) {
    if (canEnter) setEntry(old=>old.length===length ? old : [...old,tile]);
  }
  function undo() {
    if (canEnter) setEntry(old=>old.slice(0,-1));
  }
  function submit() {
    if (canEnter && full) void send({kind:"guess",stage,phase,tiles:entry});
  }
  useEffect(()=>{
    if (!canEnter) return;
    function key(e:KeyboardEvent) {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
      if (/^[1-9]$/.test(e.key)) pick(Number(e.key));
      else if (e.key==="Backspace") undo();
      else if (e.key==="Enter" && full && !(e.target instanceof HTMLButtonElement)) submit();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  });
  return <div className="echo-play" data-ready={ready}>
    <div className="echo-rack">
      <div className="echo-grid" role="group" aria-label="Number tiles" data-playing={watching}>
        {padColors.map((color,i)=><button key={i} style={{"--tile":color} as CSSProperties}
          disabled={!canEnter || full} aria-label={"Tile "+(i+1)} aria-keyshortcuts={String(i+1)}
          data-glow={active===i+1} onClick={()=>pick(i+1)}>
          {i+1}
        </button>)}
      </div>
    </div>
    <div className="echo-prompt">
      {!watchAt ? <>
        <h2>Ready to remember?</h2>
        <p>Watch {length} tiles light up, then tap them in the same order.</p>
        <button className="pill dark" disabled={disabled || pending}
          onClick={()=>void send({kind:"open",phase,stage})}><Eye size={20}/> Watch pattern</button>
      </> : !ready ? <>
        <h2>{watching?"Watch closely":"Get ready…"}</h2>
        <span role="status" aria-atomic="true" className="echo-flash"
          style={{background:active ? padColors[active-1] : undefined}}>{active || "…"}</span>
        <p>{Math.max(0,beat+1)} of {length}</p>
      </> : <>
        <h2>Repeat the pattern</h2>
        <p>Tap or type the numbers in order.</p>
        <div role="status" aria-label="Your pattern" aria-atomic="true">
          <Sequence tiles={entry} length={length}/>
        </div>
        <div className="echo-keys">
          <button className="echo-undo" aria-label="Undo last tile" aria-keyshortcuts="Backspace"
            disabled={!canEnter || !entry.length} onClick={undo}><Delete size={23}/></button>
          <button className="pill dark" onClick={submit} disabled={!canEnter || !full}>
            Lock in {full?<Check size={20}/>:<ArrowRight size={20}/>}
          </button>
        </div>
      </>}
    </div>
  </div>;
}

export function EchoGame(props:Props) {
  const {view:v,seat,now}=props;
  const reveal=v.phase==="reveal";
  const waiting=!seat || v.ready[seat-1];
  const expired=!!v.until && now>=v.until;
  const panel=v.watchAt ? v : {...v,seconds:readyTime/1000};
  const clock=v.watchAt ? Math.max(now,v.watchAt+v.length*v.interval) : now;
  const label=reveal?"Round result":v.covered?"Pass the screen":waiting?"Waiting":
    !v.watchAt && v.until?"Start within":v.length+" tiles";
  return <SocialPanel view={panel} label={label} now={clock}>
    {reveal?<Results {...props}/>:
      v.covered?<SocialPass {...props} action={v.watchAt?"Continue":"Watch pattern"} art={<EchoArt/>}/>:
      waiting || expired?<SocialWaiting {...props} text={expired?"Time’s up":seat?"Your turn is done":"Watching the table"}/>:
      <Pads {...props} key={v.stage+"."+seat+"."+v.watchAt}/>}
  </SocialPanel>;
}
