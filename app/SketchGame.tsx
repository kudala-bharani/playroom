import {
  useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type KeyboardEvent, type PointerEvent,
} from "react";
import {
  ArrowRight, Check, Clock3, Download, Eraser, Eye, EyeOff, LockKeyhole,
  Pencil, Redo2, RefreshCw, SendHorizontal, Trash2, Undo2,
} from "lucide-react";
import type { PartyProps } from "../lib/partyTypes";
import { GOAL, TRIES, type SketchView } from "../lib/sketch.js";
import {
  inkPatch, inkPoint, MAX_INK, MAX_STROKES, NIBS, PALETTE, PAPER_COLOR, PAPER_HEIGHT,
  PAPER_WIDTH, readInk, RUBBER, type Point,
} from "../lib/sketchPad.js";
import { sketches, traceScore } from "../lib/sketchTrace.js";
import { SketchArt } from "./SketchArt";
import "./sketch.css";

type Props = PartyProps<SketchView>;
const colors = ["Ink","Red","Orange","Yellow","Green","Blue","Violet","Pink"];

function paint(canvas:HTMLCanvasElement, ink:string) {
  const pen = canvas.getContext("2d");
  if (!pen) return;
  pen.setTransform(canvas.width/PAPER_WIDTH,0,0,canvas.height/PAPER_HEIGHT,0,0);
  pen.clearRect(0,0,PAPER_WIDTH,PAPER_HEIGHT);
  pen.lineCap = pen.lineJoin = "round";
  for (const {color,erase,width,path} of readInk(ink)) {
    pen.globalCompositeOperation = erase ? "destination-out" : "source-over";
    pen.lineWidth=width;
    pen.strokeStyle=pen.fillStyle=color;
    pen.beginPath();
    if (path.length===1) {
      pen.arc(path[0][0],path[0][1],width/2,0,2*Math.PI);
      pen.fill();
    } else {
      for (const [x,y] of path) pen.lineTo(x,y);
      pen.stroke();
    }
  }
}

function saveDrawing(ink:string) {
  const canvas=document.createElement("canvas");
  canvas.width=PAPER_WIDTH*2;
  canvas.height=PAPER_HEIGHT*2;
  paint(canvas,ink);
  const context=canvas.getContext("2d")!;
  context.globalCompositeOperation="destination-over";
  context.fillStyle=PAPER_COLOR;
  context.fillRect(0,0,PAPER_WIDTH,PAPER_HEIGHT);
  const link=document.createElement("a");
  link.download="sketch-relay.png";
  link.href=canvas.toDataURL();
  link.click();
}

type PenInput = { full:boolean; brush:number; write:(data:string)=>void; undo:()=>void; redo:()=>void };

function Paper({ink,figure,pen,waiting=false}:{
  ink:string; figure:number; pen?:PenInput; waiting?:boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const id=useId();
  const stroke = useRef<{id:number;last:Point}|null>(null);
  const [cursor,setCursor]=useState<Point|null>(null);
  const [down,setDown]=useState(false);
  const artwork = figure<0 ? null : sketches[figure];
  useLayoutEffect(()=>{
    paint(canvas.current!,ink);
  },[ink]);
  useEffect(()=>{
    if (!pen) stroke.current=null;
  },[pen]);

  function coords(e:{clientX:number;clientY:number},r:DOMRect):Point {
    return [Math.round((e.clientX-r.left)*PAPER_WIDTH/r.width), Math.round((e.clientY-r.top)*PAPER_HEIGHT/r.height)];
  }
  function begin(e:PointerEvent<HTMLCanvasElement>) {
    if (!pen || pen.full || stroke.current || e.button!==0) return;
    e.preventDefault();
    const [x,y]=coords(e,e.currentTarget.getBoundingClientRect());
    e.currentTarget.setPointerCapture(e.pointerId);
    setCursor(null);
    setDown(false);
    stroke.current={id:e.pointerId,last:[x,y]};
    pen.write(inkPoint(x,y,pen.brush));
  }
  function draw(e:PointerEvent<HTMLCanvasElement>, finish=false) {
    const line=stroke.current;
    if (!pen || !line || line.id!==e.pointerId) return;
    const rect=e.currentTarget.getBoundingClientRect();
    const samples=e.nativeEvent.getCoalescedEvents?.();
    let data="";
    for (const sample of samples?.length ? samples : [e]) {
      const [x,y]=coords(sample,rect);
      const distance=Math.hypot(x-line.last[0],y-line.last[1]);
      if (distance >= (finish ? 1 : 3)) {
        data+=inkPoint(x,y);
        line.last=[x,y];
      }
    }
    if (data) pen.write(data);
    if (finish) stroke.current=null;
  }
  function keyboard(e:KeyboardEvent<HTMLCanvasElement>) {
    if (!pen) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==="z") {
      e.preventDefault();
      stroke.current=null;
      setDown(false);
      if (e.shiftKey) pen.redo(); else pen.undo();
      return;
    }
    if (e.key==="Escape") {setDown(false); setCursor(null); return;}
    if (!["ArrowRight","ArrowLeft","ArrowUp","ArrowDown"," ","Enter"].includes(e.key)) return;
    e.preventDefault();
    const [x,y]=cursor??[320,200];
    if (e.key===" " || e.key==="Enter") {
      if (e.repeat || !down && pen.full) return;
      if (!down) pen.write(inkPoint(x,y,pen.brush));
      setCursor([x,y]);
      setDown(!down);
      return;
    }
    const step=e.shiftKey ? 2 : 9;
    const u=Math.min(639,Math.max(0,x+step*(Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft"))));
    const v=Math.min(399,Math.max(0,y+step*(Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp"))));
    setCursor([u,v]);
    if (down) pen.write(inkPoint(u,v));
  }

  return <div className="sketch-paper">
    {artwork && <svg aria-hidden viewBox="0 0 640 400" className="sketch-guide">
      {artwork.guide.map((path,i)=><polyline key={i} points={path.join(" ")}/>)}
    </svg>}
    <canvas ref={canvas} width={1280} height={800} role={pen?"application":"img"}
      aria-label={pen?"Drawing pad":"Sketch"} aria-describedby={pen?id:undefined} tabIndex={pen?0:undefined}
      onPointerDown={begin} onPointerMove={e=>draw(e)} onPointerUp={e=>draw(e,true)}
      onLostPointerCapture={e=>{if (stroke.current?.id===e.pointerId) stroke.current=null;}}
      onKeyDown={keyboard} onBlur={()=>{setCursor(null);setDown(false);}}
      onContextMenu={e=>{if (pen) e.preventDefault();}}>Drawing pad</canvas>
    {pen && cursor && <span aria-hidden className="sketch-cursor" data-down={down}
      style={{left:(cursor[0]*100/PAPER_WIDTH)+"%",top:(cursor[1]*100/PAPER_HEIGHT)+"%"}}/>}
    {pen && <span className="sketch-keys" id={id}>
      Arrows to move · Shift for fine steps · Space to {down?"lift":"draw"}
    </span>}
    {waiting && <div className="sketch-empty" aria-live="polite"><Pencil/>Waiting for the first stroke…</div>}
  </div>;
}

function Progress({view,now}:Pick<Props,"view"|"now">) {
  const left=view.deadline?Math.min(view.seconds,Math.max(0,Math.ceil((view.deadline-now)/1000))):view.seconds;
  const timed=!!view.seconds && view.phase!=="reveal";
  return <div className="sketch-progress">
    <span><Pencil size={16}/>Sketch {view.page} of {view.total}</span>
    {timed && <span role="timer" data-low={left<=10}>
      <Clock3 size={17}/>{Math.floor(left/60)}:{String(left%60).padStart(2,"0")}
    </span>}
  </div>;
}

function Ready({view,seat,mode,send,pending,disabled,names,now}:Props) {
  const solo=mode==="solo";
  const drawing=seat===view.artist;
  const name=names[view.artist-1];
  return <section className="sketch-game sketch-intro">
    <div className="sketch-paper">
      <svg viewBox="0 0 480 270" aria-hidden fill="none"><SketchArt/></svg>
    </div>
    <div className="sketch-side">
      <Progress view={view} now={now}/>
      <div className="sketch-copy" role="status">
        <h2>{solo?"Trace the outline":mode==="local"?"Pass to "+name:drawing?"You’re the artist":name+" draws next"}</h2>
        <p>{solo?"Follow the dotted lines as closely as you can. Aim for "+GOAL+"% or more.":
          mode==="local"?"Keep the screen to yourself. Draw without letters or numbers.":
          drawing?"Draw your secret word. Let your friends guess as you go.":
          "Watch the drawing appear and guess the word in three tries."}</p>
      </div>
      {drawing && <button className="pill dark wide" disabled={disabled||pending}
        onClick={()=>void send({kind:"start",page:view.page})}>
        {solo?<><Pencil size={19}/>Start drawing</>:<><LockKeyhole size={19}/>Reveal my word</>}
      </button>}
    </div>
  </section>;
}

function BrushTools({brush,setBrush,disabled,undo,redo,clear,hasInk,canRedo}:{
  brush:number; setBrush:(value:number)=>void; disabled:boolean; undo:()=>void; redo:()=>void;
  clear:()=>void; hasInk:boolean; canRedo:boolean;
}) {
  const [prior,setPrior]=useState(brush);
  const rubber=brush===RUBBER;
  const color=prior%PALETTE.length;
  const nib=Math.floor(prior/PALETTE.length);
  function choose(value:number) {
    if (value!==RUBBER) setPrior(value);
    setBrush(value);
  }
  return <div className="sketch-tools" role="group" aria-label="Drawing tools">
    <div className="sketch-palette">
      {PALETTE.map((colorCode,i)=><button key={colorCode} aria-label={colors[i]} title={colors[i]} disabled={disabled}
        onClick={()=>choose(i+nib*PALETTE.length)} aria-pressed={!rubber && color===i}>
        <span style={{backgroundColor:colorCode}}>{!rubber && color===i && <Check size={17} color={i===3?"var(--ink)":"white"}/>}</span>
      </button>)}
    </div>
    <div className="sketch-toolrow">
      {NIBS.map((width,i)=><button key={width} disabled={disabled} title={["Fine","Regular","Bold"][i]}
        aria-label={["Fine","Regular","Bold"][i]} aria-pressed={!rubber && nib===i}
        onClick={()=>choose(color+i*PALETTE.length)}><i style={{width:width+1}}/></button>)}
      <button onClick={()=>choose(rubber?prior:RUBBER)} disabled={disabled}
        aria-label="Eraser" title="Eraser" aria-pressed={rubber}><Eraser/></button>
      <span/>
      <button onClick={undo} aria-label="Undo stroke" title="Undo stroke" disabled={disabled||!hasInk}><Undo2/></button>
      <button onClick={redo} aria-label="Redo stroke" title="Redo stroke" disabled={disabled||!canRedo}><Redo2/></button>
      <button onClick={clear} aria-label="Clear drawing" title="Clear drawing" disabled={disabled||!hasInk}><Trash2/></button>
    </div>
  </div>;
}

function Editor({view,now,send,pending,disabled,mode,restored}:Props & {restored:boolean}) {
  const solo=mode==="solo", online=mode==="online";
  const [draft,setDraft]=useState(view.ink);
  const [brush,setBrush]=useState(PALETTE.length);
  const [hidden,setHidden]=useState(mode==="local" && (restored || view.rev>0));
  const [confirm,setConfirm]=useState<"clear"|"finish"|null>(null);
  const [finishing,setFinishing]=useState(false);
  const [redoStack,setRedoStack]=useState<string[]>([]);
  const dirty=draft!==view.ink;
  const full=draft.length>MAX_INK-5 || draft.split(".").length>MAX_STROKES;
  const frozen=disabled||finishing||!!confirm;
  const trace=useMemo(()=>solo ? traceScore(view.figure,draft,view.level) : null,[view.figure,solo,draft,view.level]);
  const sending=useRef(false);
  const retry=useRef({rev:-1,count:0});
  const guesses=view.attempts.reduce((total,n)=>total+n,0);
  const latest=useRef({view,draft,send});

  // Keep drawing while a packet is in flight. Throttle rather than debounce
  // so even a single continuous line appears live for the other players.
  useLayoutEffect(()=>{ latest.current={view,draft,send}; });
  useEffect(()=>{
    if (disabled || pending || (!dirty && !finishing)) return;
    let gone=false;
    let timer:number;
    async function flush() {
      if (gone || sending.current) return;
      const {view,draft,send}=latest.current;
      const {page,rev,ink}=view;
      if (ink===draft && !finishing) return;
      retry.current={rev,count:retry.current.rev===rev?retry.current.count+1:1};
      sending.current=true;
      try {
        await send(ink===draft ? {kind:"done",page,rev} : {kind:"ink",page,rev,...inkPatch(ink,draft)});
      } finally {
        sending.current=false;
        if (!gone) timer=window.setTimeout(flush,900);
      }
    }
    const repeated=retry.current.rev===view.rev;
    timer=window.setTimeout(flush,repeated ? Math.min(8000,500*2**retry.current.count) : online && !finishing ? 140 : 0);
    return ()=>{gone=true;window.clearTimeout(timer);};
  },[disabled,pending,dirty,finishing,online,view.rev]);

  useEffect(()=>{
    if (mode!=="local") return;
    function hide() {setHidden(true);}
    window.addEventListener("blur",hide);
    document.addEventListener("visibilitychange",hide);
    return ()=>{
      window.removeEventListener("blur",hide);
      document.removeEventListener("visibilitychange",hide);
    };
  },[mode]);

  function write(data:string) {
    setRedoStack(stack=>stack.length?[]:stack);
    setDraft(ink=>{
      if (data.startsWith(".")) return ink.length>MAX_INK-5 || ink.split(".").length>MAX_STROKES ? ink : ink+data;
      if (!ink) return ink;
      return ink+data.slice(0,Math.floor((MAX_INK-ink.length)/3)*3);
    });
  }
  function undo() {
    if (!draft) return;
    const start=draft.lastIndexOf(".");
    setRedoStack(stack=>[...stack,draft.slice(start)]);
    setDraft(draft.slice(0,start));
  }
  function redo() {
    if (!redoStack.length) return;
    setDraft(draft+redoStack.at(-1));
    setRedoStack(redoStack.slice(0,-1));
  }

  return <section className="sketch-game sketch-editor">
    <div className="sketch-pad">
      <Paper figure={view.figure} ink={draft} pen={frozen?undefined:{full,brush,write,undo,redo}}/>
      <BrushTools brush={brush} setBrush={setBrush} disabled={frozen} undo={undo} redo={redo}
        clear={()=>setConfirm("clear")} hasInk={!!draft} canRedo={!!redoStack.length}/>
    </div>
    <div className="sketch-side">
      <Progress view={view} now={now}/>
      <div className="sketch-copy">
        <small>{solo?"Trace this sketch":"Your secret word"}</small>
        <h2>{hidden?"•••••":view.prompt}
          {!solo && <button className="sketch-hide" aria-label={hidden?"Show word":"Hide word"}
            onClick={()=>setHidden(!hidden)}>{hidden?<EyeOff/>:<Eye/>}</button>}
        </h2>
        {trace ? <div className="sketch-accuracy">
          <meter min="0" max="100" value={trace.score} aria-label="Trace accuracy"/>
          <b>{trace.score}%</b>
        </div> : <p className="sketch-instruct">{online?"Your friends can see each stroke. ":""}No letters or numbers.</p>}
        {!!guesses && <small className="sketch-attempts" role="status">{guesses} {guesses===1?"guess":"guesses"} so far</small>}
      </div>
      <div className="sketch-submit">
        {full && <p role="alert">Page full. Undo a stroke to keep drawing.</p>}
        {confirm ? <>
          <strong>{confirm==="clear"?"Clear this drawing?":"End now with no points?"}</strong>
          <div className="sketch-pair">
            <button className="pill light" onClick={()=>setConfirm(null)}>Cancel</button>
            <button className="pill dark" disabled={disabled} onClick={()=>{
              if (confirm==="clear") { setDraft(""); setRedoStack([]); }
              else setFinishing(true);
              setConfirm(null);
            }}>{confirm==="clear"?"Clear":"End turn"}</button>
          </div>
        </> : <>
          {!solo && !view.rev && !draft && !finishing && <button className="tool sketch-swap"
            disabled={pending||disabled} onClick={()=>void send({kind:"swap",page:view.page,rev:view.rev})}>
            <RefreshCw size={17}/>Swap word</button>}
          <button className={online?"tool":"pill dark"} disabled={frozen||(!online&&!draft)}
            onClick={()=>online?setConfirm("finish"):setFinishing(true)}>
            {finishing?"Saving…":solo?"Check sketch":online?"End turn":"Pass drawing"}
            {!online && <ArrowRight size={19}/>}
          </button>
        </>}
      </div>
    </div>
  </section>;
}

function Guesser({seat,view,names,mode,send,pending,disabled,now}:Props) {
  const [word,setWord]=useState("");
  const local=mode==="local";
  const passing=view.phase==="pass";
  const attempts=view.attempts[seat-1]??0;
  const remaining=TRIES-attempts;
  const canGuess=!!seat && remaining>0;
  const byline=!local && view.count>2 ? names[view.artist-1]+" is drawing · " : "";
  const valid=/^[A-Za-z '-]{1,36}$/.test(word)&&/[a-z]/i.test(word);
  const prompt=passing?names[view.turn-1]+", take the screen":!seat?names[view.artist-1]+" is drawing":
    !canGuess?"No guesses left":attempts?"Try again":"What’s the word?";
  const blocked=disabled || pending || !view.ink;
  const meta={page:view.page,attempt:attempts};
  function submit() {
    if (!valid || blocked) return;
    void send({kind:"guess",...meta,word});
    setWord("");
  }

  return <section className="sketch-game">
    <div className="sketch-pad">
      <Paper ink={view.ink} figure={-1} waiting={!view.ink}/>
    </div>
    <div className="sketch-side">
      <Progress view={view} now={now}/>
      <div className="sketch-copy" role="status">
        <h2>{prompt}</h2>
        <p>{canGuess?byline+(view.category?view.category+" · ":"")+remaining+" "+(remaining===1?"guess":"guesses")+" left":
          !seat?"Watch the clues unfold.":"Waiting for the others to guess."}</p>
      </div>
      <div className="sketch-submit">
        {!passing && <div className="sketch-hint" aria-label={view.hint.split(" ").map(w=>w.length+" letters"+(w[0]==="_"?"":", starts with "+w[0])).join(", ")}>
          {view.hint.split(" ").map((part,i)=><span key={i}>{part}</span>)}
        </div>}
        {canGuess && (passing?
          <button className="pill dark wide" disabled={blocked} onClick={()=>void send({kind:"ready",...meta})}>
            I’m ready <ArrowRight size={19}/></button> :
          <form className="sketch-guess" onSubmit={e=>{e.preventDefault(); submit();}}>
            <input value={word} aria-label="Your guess" placeholder="Type a guess" maxLength={36} disabled={disabled||!view.ink}
              enterKeyHint="send" spellCheck="false" autoCapitalize="none" autoComplete="off" autoCorrect="off"
              onChange={e=>setWord(e.target.value.replace(/[^A-Za-z '-]/g,""))}/>
            <button type="submit" aria-label="Submit guess" className="pill dark" disabled={!valid||blocked}>
              <SendHorizontal size={21}/></button>
          </form>)}
        {local && !passing && <button className="text-button" disabled={blocked}
          onClick={()=>void send({kind:"skip",...meta})}>Skip this guess</button>}
      </div>
    </div>
  </section>;
}

function Reveal({view,mode,seat,send,disabled,pending,names,now}:Props) {
  const solo=mode==="solo";
  const done=!!view.winner||view.draw;
  const who=view.solvedBy;
  const trace=useMemo(()=>solo?traceScore(view.figure,view.ink,view.level):null,[solo,view]);
  const title=trace?trace.score+"% match":view.prompt;
  const result=trace?
    done?(view.winner?"Goal reached! ":"")+Math.round(view.points[0]/view.total)+"% average · "+GOAL+"% goal":
      trace.coverage+"% covered · "+trace.precision+"% precision":
    who?(seat===who&&mode==="online"?"You":names[who-1])+" got it! +"+(view.attempts[who-1]===1?3:2)+" for guessing, +2 for drawing.":
      "No one guessed it this time.";
  return <section className="sketch-game sketch-reveal">
    <div className="sketch-pad">
      <Paper ink={view.ink} figure={view.figure}/>
    </div>
    <div className="sketch-side">
      <Progress view={view} now={now}/>
      <div className="sketch-copy" role="status">
        <small>{solo?view.prompt:"The word was"}</small>
        <h2>{title}</h2>
        <p>{result}</p>
        {done&&!solo && <strong>{view.draw?"It’s a tie!":
          mode==="online"&&seat===view.winner?"You win!":names[view.winner-1]+" wins!"}</strong>}
      </div>
      <div className="sketch-submit">
        {!done && (view.turn===seat ?
          <button className="pill dark" onClick={()=>void send({kind:"next",page:view.page})} disabled={pending||disabled}>
            Next sketch <ArrowRight size={19}/></button>:
          <p>{names[view.turn-1]} draws next.</p>)}
        {!!view.ink && <button className="tool" onClick={()=>saveDrawing(view.ink)}><Download size={18}/>Save sketch</button>}
      </div>
    </div>
  </section>;
}

export function SketchGame(props:Props) {
  const {view,seat}=props;
  // A shared phone reloading mid-drawing might already be in a guesser's hands.
  const [restoredPage]=useState(view.phase==="draw"?view.page:-1);
  if (view.phase==="ready") return <Ready {...props}/>;
  if (view.phase==="reveal") return <Reveal {...props}/>;
  if (view.phase==="draw" && seat===view.artist) return <Editor key={view.page} {...props} restored={restoredPage===view.page}/>;
  return <Guesser key={view.page+"."+view.phase+"."+seat} {...props}/>;
}
