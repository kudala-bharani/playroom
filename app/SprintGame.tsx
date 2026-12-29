import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Check, Delete, Eye, Flag, Shuffle, Star, Trophy } from "lucide-react";
import type { PartyProps } from "../lib/partyTypes";
import { sprintError, sprintPoints, sprintValues, type SprintView } from "../lib/sprint.js";
import { SocialNext, SocialPanel, SocialPass } from "./SocialGame";
import { SprintArt } from "./SprintArt";
import { useRecord } from "./useRecord";
import "./sprint.css";

type Props = PartyProps<SprintView>;
type Feedback = { warning:string } | { word:string } | null;
const spots = Array.from({length:6}, (_, i) => ({
  x:50 + 36*Math.sin(i*Math.PI/3), y:50 - 36*Math.cos(i*Math.PI/3),
}));

function Wheel({ view, word="", disabled=true, choose, submit }: {
  view:SprintView; word?:string; disabled?:boolean;
  choose?:(letter:string, sliding:boolean)=>void; submit?:()=>void;
}) {
  const [order, setOrder] = useState(view.rack);
  const [cursor,setCursor] = useState<string | null>(null);
  const drag = useRef<{id:number; last:string; sliding:boolean} | null>(null);
  function shuffle() {
    if (drag.current) return;
    const offset = Math.floor(Math.random()*6);
    setOrder([0,3,1,5,2,4].map(i => order[(i+offset)%6]).join(""));
  }
  function start(e:PointerEvent<HTMLDivElement>) {
    const letter = (e.target as Element).closest<HTMLElement>("[data-letter]")?.dataset.letter;
    if (!letter || disabled || drag.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {id:e.pointerId, last:letter, sliding:false};
    choose?.(letter,false);
  }
  function trace(e:PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (disabled || !current || current.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = 100*(e.clientX-rect.left)/rect.width;
    const y = 100*(e.clientY-rect.top)/rect.height;
    setCursor(x + "," + y);
    const letter = order[spots.findIndex(p => Math.hypot(p.x-x,p.y-y) < 13)];
    if (!letter || current.last === letter) return;
    current.last = letter;
    current.sliding = true;
    choose?.(letter,true);
  }
  function end(e:PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return;
    trace(e);
    if (drag.current.sliding) submit?.();
    release();
  }
  function release() {
    drag.current = null;
    setCursor(null);
  }
  const path = [...word].map(c => spots[order.indexOf(c)]).map(p => p.x + "," + p.y);
  return <div className="sprint-tray">
    <div className="sprint-wheel" role="group" aria-label="Letter wheel"
      onPointerDown={start} onPointerMove={trace} onPointerUp={end}
      onLostPointerCapture={e => { if (drag.current?.id === e.pointerId) release(); }}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="36" stroke="#6ebeb5" strokeWidth="1" strokeDasharray="1.2 2.8" fill="none"/>
        {cursor && path.length>0 && <polyline points={path.at(-1)+" "+cursor}
          stroke="#9d8aea" strokeWidth="3.3" strokeLinecap="round" fill="none"/>}
        {path.length > 1 && <polyline points={path.join(" ")} stroke="#6b54c8" strokeWidth="3.3"
          strokeLinejoin="round" strokeLinecap="round" fill="none"/>}
      </svg>
      {choose ? <button aria-label="Shuffle letters" disabled={disabled} className="sprint-shuffle"
        onClick={shuffle}><Shuffle aria-hidden/></button> : <span className="sprint-shuffle"><Eye/></span>}
      {[...order].map((letter,i) =>
        <button key={letter} className="sprint-tile" data-letter={letter} data-gold={letter===view.gold}
          disabled={disabled} aria-pressed={word.includes(letter)}
          aria-label={"Letter " + letter + (letter===view.gold ? ", required" : "")}
          style={{left:spots[i].x+"%",top:spots[i].y+"%"}}
          onClick={e => { if (e.detail===0) choose?.(letter,false); }}>
          {letter}{letter===view.gold && <Star fill="var(--gold)" aria-hidden/>}
        </button>)}
    </div>
  </div>;
}

function Words({ list, unique }: { list:string[]; unique?:Set<string> }) {
  return <div className="sprint-words">
    {list.map(word => <span key={word} data-long={word.length===6}>
      {unique?.has(word) && <Star aria-label="Unique" fill="var(--gold)"/>}
      {word} <b>+{sprintPoints(word)+Number(!!unique?.has(word))}</b>
    </span>)}
  </div>;
}

function Find(props:Props) {
  const { seat, view, send, pending, disabled, now, names } = props;
  const { phase, stage, until, level, rack, mode } = view;
  const mine = view.lists[seat-1];
  const [draft,setDraft] = useState("");
  // Touch traces and quick keystrokes can add several letters in one paint.
  const letters = useRef("");
  const replace = useRef(false);
  const sending = useRef(false);
  const [feedback,setFeedback] = useState<Feedback>(null);
  const [confirm,setConfirm] = useState(false);
  const frozen = disabled || !!until && now>=until;
  const min = level==="easy" ? 3 : 4;
  const score = mine.reduce((n,word)=>n+sprintPoints(word),0);

  function edit(word:string) {
    letters.current = word;
    replace.current = false;
    setDraft(word);
    setFeedback(null);
  }
  function choose(letter:string, sliding:boolean) {
    if (frozen || confirm) return;
    if (!rack.includes(letter)) {
      setFeedback({warning:"Use letters from the wheel."});
      return;
    }
    const word = replace.current ? "" : letters.current;
    if (!word.includes(letter)) edit(word+letter);
    else if (sliding && word.at(-2)===letter) edit(word.slice(0,-1));
    else if (!sliding) setFeedback({warning:"Use each tile once."});
  }
  function submit() {
    const word = letters.current;
    if (!word || frozen || confirm || sending.current || pending) return;
    const warning = sprintError(view,word,mine);
    if (warning) {
      replace.current = word.length>=min;
      setFeedback({warning});
      return;
    }
    edit("");
    setFeedback({word});
    sending.current = true;
    void send({stage,phase,kind:"word",word}).finally(()=>{ sending.current=false; });
  }
  function erase() {
    if (!frozen && !confirm) edit(letters.current.slice(0,-1));
  }
  useEffect(()=>{
    function press(e:KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.isComposing || frozen ||
        (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable], [role=dialog]"))) return;
      if (e.key==="Escape") {
        if (confirm) setConfirm(false);
        else edit("");
      } else if (confirm) return;
      else if (e.key==="Backspace") erase();
      else if (/^[a-z]$/i.test(e.key)) {
        // After a pointer click, typing switches back to keyboard entry.
        if (e.target instanceof HTMLButtonElement) e.target.blur();
        if (!e.repeat) choose(e.key.toUpperCase(),false);
      }
      else if (e.key==="Enter" && letters.current && !(e.target instanceof Element && e.target.closest("button:focus-visible"))) {
        if (!e.repeat) submit();
      } else return;
      e.preventDefault();
    }
    window.addEventListener("keydown",press);
    return ()=>window.removeEventListener("keydown",press);
  });
  const added = feedback && "word" in feedback && mine.includes(feedback.word);
  const warning = feedback && "warning" in feedback ? feedback.warning : "";
  const minHint = view.gold ? "Include the gold " + view.gold : "Use each letter once";
  const finalAction = mode==="local" ? "Finish turn" : "Finish round";
  return <div className="sprint-play">
    <Wheel view={view} word={draft} disabled={frozen || confirm} choose={choose} submit={submit}/>
    <div className="sprint-write">
      <div className="sprint-input" data-warning={!!warning}>
        <div className="sprint-draft" aria-label="Current word" role="status">
          {spots.map((_,i)=><span key={i} data-required={i<min} data-filled={!!draft[i]}>
            {draft[i] && <b>{draft[i]}</b>}
          </span>)}
        </div>
        <button className="sprint-erase" disabled={frozen || confirm || !draft} aria-label="Delete letter"
          onClick={erase}><Delete aria-hidden/></button>
      </div>
      <div className="sprint-tip" data-warning={!!warning} data-added={!!added} role="status">
        {warning || (feedback && "word" in feedback ?
          added ? <><Check/>{feedback.word} +{sprintPoints(feedback.word)}</>
            : pending ? "Adding word…" : "Try " + feedback.word + " again."
          : draft ? minHint : "Swipe, tap or type a word")}
      </div>
      <div className="sprint-actions">
        {confirm ? <>
          <button className="pill dark" disabled={frozen || pending} onClick={()=>
            void send({stage,phase,kind:"finish"})}><Check size={18}/>{finalAction}</button>
          <button className="sprint-finish" onClick={()=>setConfirm(false)}>Keep playing</button>
        </> : <>
          <button className="pill dark" disabled={frozen || pending || !draft} onClick={submit}>
            <Check size={20}/>Add word
          </button>
          <button className="sprint-finish" disabled={frozen || pending} onClick={()=>setConfirm(true)}>
            <Flag size={17}/>Finish
          </button>
        </>}
      </div>
      <div className="sprint-bank">
        <div className="sprint-caption">
          <strong>{mode==="local" ? names[seat-1] : "Your words"} · {mine.length}</strong>
          <span>{score} {score===1 ? "pt" : "pts"}</span>
        </div>
        {mine.length ? <Words list={[...mine].reverse()}/> :
          <div className="sprint-values">{sprintValues.slice(min).map((value,i)=>
            <span key={i}>{i+min} letters <b>+{value}</b></span>)}</div>}
      </div>
    </div>
  </div>;
}

function Waiting({view,seat,names}:Props) {
  return <div className="sprint-play">
    <Wheel view={view}/>
    <div className="sprint-watch">
      <h2>{seat ? "Words locked in!" : "Watching live"}</h2>
      <p>Words appear when everyone finishes.</p>
      <div className="sprint-progress">
        {names.map((name,i)=><div key={i} data-ready={view.ready[i]}>
          <span title={name}>{name}</span>
          {view.ready[i] && <Check aria-label="Finished"/>}
          <b>{view.counts[i]}</b>
        </div>)}
      </div>
    </div>
  </div>;
}

function Results(props:Props) {
  const {view,names,seat} = props;
  const {winner,draw,examples,level,seconds,rounds,points,count,lists,gains} = view;
  const [which,setWhich] = useState(seat ? seat-1 : Math.max(0,winner-1));
  const single = count===1;
  const best = useRecord("playroom.sprint."+level+"."+seconds+"."+rounds, single && winner ? points[0] : null);
  const unique = new Set(lists[which].filter(word=>!lists.some((row,i)=>i!==which && row.includes(word))));
  const words = [...lists[which]].sort((a,b)=>b.length-a.length || a.localeCompare(b));
  return <div className="sprint-result">
    <div className="sprint-solution">
      <strong>Six-letter word</strong>
      <div role="img" aria-label={examples[0]}>{[...examples[0]].map(c=><b key={c} aria-hidden>{c}</b>)}</div>
      {examples.length>1 && <p>Also possible <strong>{examples.slice(1).join(" · ")}</strong></p>}
    </div>
    {single && winner ? <h2><Trophy fill="var(--gold)"/>{points[0]} {points[0]===1 ? "point" : "points"} · Best {best}</h2>
      : (winner || draw) && <SocialNext {...props}/>}
    {!single && <div className="sprint-tabs" role="group" aria-label="Round scores">
      {names.map((name,i)=><button key={i} aria-pressed={which===i} onClick={()=>setWhich(i)}>
        <span title={name}>{name}</span><b>+{gains[i]}</b>
      </button>)}
    </div>}
    <div className="sprint-found" key={which}>
      {words.length ? <Words list={words} unique={single ? undefined : unique}/> : <p>No words this round</p>}
      {!single && <p><Star fill="var(--gold)"/>Found by one player · +1</p>}
    </div>
    {!winner && !draw && <SocialNext {...props}/>}
  </div>;
}

export function SprintGame(props:Props) {
  const {view,seat,now} = props;
  const show = view.phase==="reveal";
  const label = show ? "Round results" : view.covered ? "Pass the device" :
    view.gold ? "4+ letters · Use "+view.gold : view.level==="easy" ? "3+ letters" : "4+ letters";
  return <SocialPanel view={view} now={now} label={label}>
    {view.covered ? <SocialPass {...props} art={<SprintArt/>} action="Show letters"/> :
      show ? <Results {...props}/> :
      !seat || view.ready[seat-1] ? <Waiting key={view.rack} {...props}/> :
      <Find key={view.stage+"."+seat+"."+view.rack} {...props}/>}
  </SocialPanel>;
}
