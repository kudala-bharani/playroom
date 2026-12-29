import { roomName } from "../lib/online";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { Star, Trophy } from "lucide-react";
import { LINE_CARDS, LINE_SIDE, linesMove, type LinesView } from "../lib/lines.js";
import { readSession, writeSession } from "../lib/local";
import { Confetti } from "./Match";
import type { PackControls } from "./PackControls";
import { StrategyTitle, TurnNotice, useMoveSound } from "./Strategy";
import { GardenMark, LineChip, LINE_PAPER } from "./LinesPieces";

type Props = PackControls<"lines"> & {view:LinesView};
const WILD = LINE_CARDS.length;

function readCard(id:string,view:LinesView) {
  try {
    const data = JSON.parse(readSession("lines.draft") ?? "null");
    if (data?.id===id && data.move===view.moves.length &&
        (view.cards.includes(data.card) || (data.card===WILD && view.wild[view.turn-1]))) return data.card as number;
  } catch {}
  return -1;
}

function WinningLine({ cells }: { cells:number[] }) {
  if (cells.length!==4) return null;
  const start=cells[0], end=cells[3];
  const params={
    x1:(start%LINE_SIDE+.5)*100, y1:(Math.floor(start/LINE_SIDE)+.5)*100,
    x2:(end%LINE_SIDE+.5)*100, y2:(Math.floor(end/LINE_SIDE)+.5)*100,
  };
  return <svg aria-hidden className="lines-thread" viewBox="0 0 600 600" strokeLinecap="round">
    <line {...params} pathLength="1" stroke="#201f2f" strokeWidth="15"/>
    <line {...params} pathLength="1" stroke="#ffe273" strokeWidth="7"/>
  </svg>;
}

export function LinesMatch(props:Props) {
  const { view,id,play,active,won,solo,closed,done,difficulty,title,scores,message,room,offline,tools,round,editing,pending } = props;
  const { turn,owners,cards,moves,tiles,wild,line,last } = view;
  const [choice,setChoice] = useState(()=>({move:moves.length,card:readCard(id,view)}));
  const [cursor,setCursor] = useState(()=>tiles.findIndex((_,i)=>linesMove(view,i)!==null));
  const [feedback,setFeedback] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const selected = choice.move===moves.length && !done && !closed ? choice.card : -1;
  const special = selected===WILD;
  const canWild = wild[turn-1] && tiles.some((_,i)=>linesMove(view,i,true)!==null);
  const names = [1,2].map(seat => room ? roomName(room,seat) :
    solo ? seat===1 ? "You" : "Computer" : "Player "+seat);
  const occupied = ["", "red diamond", "blue circle"];
  const wildUsed = moves.length > 0 && moves[moves.length-1] >= tiles.length;
  const selectCard = (card:number) => {
    if (!active || (card===WILD ? !canWild : card!==-1 && !cards.includes(card))) return;
    setChoice({move:moves.length,card:card===selected ? -1 : card});
    setFeedback("");
  };
  const playable = (i:number) => (special || selected===-1 || tiles[i]===selected) &&
    linesMove(view,i,special)!==null;
  function take(i:number) {
    if (!active) return;
    if (!playable(i)) {
      setFeedback(owners[i] ? "That tile is taken." : special ? "Use a regular card for that tile." :
        selected>=0 ? "Tap a highlighted tile." : canWild ? "Choose Wild for that tile." : "Choose a tile matching a card.");
      return;
    }
    setFeedback("");
    play(linesMove(view,i,special)!);
  }
  function focusTile(i:number) {
    setCursor(i);
    grid.current?.querySelectorAll("button")[i]?.focus({preventScroll:true});
  }
  const key = useEffectEvent((event:KeyboardEvent)=>{
    if (!active || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || event.isComposing) return;
    const value = event.key.toLowerCase();
    const number = /^[1-3]$/.test(value) ? Number(value)-1 : -1;
    if (value==="escape" || value==="w" || number!==-1) {
      event.preventDefault();
      if (event.repeat) return;
      const card=number!==-1 ? cards[number] : value==="w" ? WILD : -1;
      if (card===undefined || (card===WILD && !canWild)) return;
      selectCard(card);
      const filter=card===selected ? -1 : card;
      const matches=(i:number)=>(filter===WILD || filter===-1 || tiles[i]===filter) &&
        linesMove(view,i,filter===WILD)!==null;
      const spot=matches(cursor) ? cursor : tiles.findIndex((_,i)=>matches(i));
      if (spot>=0) focusTile(spot);
      return;
    }
    const dx = value==="arrowleft" ? -1 : value==="arrowright" ? 1 : 0;
    const dy = value==="arrowup" ? -1 : value==="arrowdown" ? 1 : 0;
    if (dx || dy) {
      event.preventDefault();
      const x = (cursor%LINE_SIDE+LINE_SIDE+dx)%LINE_SIDE;
      const y = (Math.floor(cursor/LINE_SIDE)+LINE_SIDE+dy)%LINE_SIDE;
      focusTile(y*LINE_SIDE+x);
    } else if ((value==="enter" || value===" ") &&
        (event.target===document.body || grid.current?.contains(event.target as Node))) {
      event.preventDefault();
      if (!event.repeat) take(cursor);
    }
  });
  useEffect(()=>{
    const handler = (e:KeyboardEvent)=>key(e);
    window.addEventListener("keydown",handler);
    return ()=>window.removeEventListener("keydown",handler);
  },[]);
  useEffect(()=>{
    editing(selected>=0);
    writeSession("lines.draft",selected<0 ? undefined : JSON.stringify({id,move:moves.length,card:selected}));
  },[id,moves.length,selected,editing]);
  useEffect(()=>{
    if (!feedback) return;
    const t=window.setTimeout(()=>setFeedback(""),1450);
    return ()=>window.clearTimeout(t);
  },[feedback]);
  useMoveSound(moves.length,won,wildUsed);
  const hint = message || (room?.timedOut ? "Time’s up" : done ? view.draw ? "Board full. No line of four." : "Four chips in a row!" :
    pending ? "Playing…" : !active && !props.obscured ? solo ? "Choosing a tile…" : "Waiting for your friend…" :
    feedback || (special ? "Use your Wild on a highlighted tile." : selected>=0 ?
      "Find the "+LINE_CARDS[selected].toLowerCase()+" symbol." :
      "Tap a bright tile or pick a card."));
  return <main className="strategy lines-match">
    <StrategyTitle game="lines" code={room?.code} round={round} solo={solo} difficulty={difficulty}/>
    <div className="strategy-stage">
      <div className="lines-frame">
        <div className="lines-grid" ref={grid} role="group" aria-label="Wild Lines board">
          {tiles.map((suit,i)=>{
            const owner=owners[i];
            const lit=playable(i);
            const use=active && lit;
            const name = owner ? names[owner-1]+", "+occupied[owner] : LINE_CARDS[suit];
            return <button key={i} data-cell={i} data-suit={suit} data-seat={owner}
              aria-label={name+", row "+(Math.floor(i/LINE_SIDE)+1)+", column "+(i%LINE_SIDE+1)+
                (i===last ? ", last chip played" : owner ? ", claimed" : use ? ", available" : "")}
              aria-disabled={!use} tabIndex={cursor===i && active ? 0 : -1}
              onFocus={()=>setCursor(i)} onClick={()=>take(i)}
              className={"lines-cell"+(owner ? " claimed" : lit && !closed ? " playable" : " muted")+
                (selected>=0 && lit ? " lit" : "")+(i===last ? " latest" : "")+(line.includes(i) ? " winner" : "")}>
              {owner ? <LineChip seat={owner}/> : <GardenMark suit={suit}/>}
            </button>;
          })}
          <WinningLine cells={line}/>
        </div>
      </div>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      <section className="lines-players" aria-label="Players">
        {names.map((name,i)=><div key={i} className={"lines-player seat-"+(i+1)}
          aria-current={!closed && (done ? view.winner : turn)===i+1 || undefined}>
          <LineChip seat={i+1}/>
          <strong>{name}<span className="sr-only">, {occupied[i+1]}</span></strong>
          <span><Trophy size={14}/><b>{scores[i]}</b> {scores[i]===1 ? "win" : "wins"}</span>
          <Star className="lines-credit" aria-label={wild[i] ? "Wild available" : "Wild used"} fill={wild[i] ? "#ffdc5d" : "none"}/>
        </div>)}
      </section>
      <TurnNotice title={title} detail={hint} offline={offline} win={won}/>
      {!done && !closed && <div className="lines-hand" role="group" aria-label="Shared cards and Wild">
        {[...cards,WILD].map((suit,i)=>{
          const joker=suit===WILD;
          const name=joker ? "Wild" : LINE_CARDS[suit];
          return <button key={suit} aria-pressed={suit===selected} aria-label={name+" card"}
            disabled={!active || (joker && !canWild)} data-card={suit}
            onClick={()=>selectCard(suit)} style={{"--paper":LINE_PAPER[suit]} as CSSProperties}
            className={"lines-card"+(joker ? (canWild ? " wild" : " wild spent") : "")}>
            <small aria-hidden>{joker ? "W" : i+1}</small>
            <GardenMark suit={suit}/>
            <span>{joker && !wild[turn-1] ? "Used" : name}</span>
          </button>;
        })}
      </div>}
      {!done && !closed && <p className="lines-goal">Line up four chips to win.</p>}
      <div className="strategy-tools">{tools}</div>
    </div>
  </main>;
}
