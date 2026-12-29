import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { type BoxesPosition } from "../lib/boxes.js";
import { BoxMark, boxColors, boxSymbols } from "./BoxMark";

function edgeInfo(id:number, size:number) {
  const split = size*(size+1);
  const horizontal = id < split;
  const line = horizontal ? id : id - split;
  const stride = horizontal ? size : size+1;
  const row = Math.floor(line / stride);
  const col = line % stride;
  return { row,col,horizontal, x:col+(horizontal ? .5 : 0), y:row+(horizontal ? 0 : .5) };
}

function lineBetween(a:number, b:number, size:number) {
  if (a<0 || b<0) return -1;
  const low = Math.min(a,b);
  const high = Math.max(a,b);
  const row = Math.floor(low/(size+1));
  if (high-low === 1 && high < (row+1)*(size+1)) return low-row;
  if (high-low === size+1) return size*(size+1)+low;
  return -1;
}

export function bordering(id:number, size:number) {
  if (id < 0) return [];
  const { row,col,horizontal } = edgeInfo(id,size);
  const cell = row*size+col;
  return horizontal ? [row>0 ? cell-size : -1, row<size ? cell : -1].filter(i=>i>=0)
    : [col>0 ? cell-1 : -1, col<size ? cell : -1].filter(i=>i>=0);
}

function sides(i:number,size:number) {
  const vertical = (size+1)*size+i+Math.floor(i/size);
  return [i,i+size,vertical,vertical+1];
}

type Props = { position:BoxesPosition; enabled:boolean; play:(edge:number)=>void };

export function BoxesBoard({ position,enabled,play }: Props) {
  const { size, turn, edges, cells, last } = position;
  const grid = useRef<HTMLDivElement>(null);
  const [picked,setPicked] = useState(-1);
  const [hover,setHover] = useState(-1);
  const [focus,setFocus] = useState(0);
  const swipe = useRef<{ dot:number; pointer:number; x:number; y:number; moved:boolean }|null>(null);
  const ignore = useRef(false);
  const resumeKeyboard = useRef(-1);
  const count = (size+1)**2;
  const coord = (x:number,y:number) => ({ left: (x/size)*100+"%",top:(y/size)*100+"%" });
  const free = (edge:number) => enabled && edge>=0 && edges[edge]===0;
  const active = free(hover) ? hover : -1;
  const closing = bordering(active,size).filter(i => sides(i,size).every(side => side===active || edges[side]));
  const newBoxes = bordering(last,size).filter(i => cells[i]);
  const color = boxColors[turn-1];
  const ring = `${color}75`;
  const tabStop = !edges[focus] ? focus : edges.indexOf(0);
  const lines = edges.join("");
  const interaction = lines + "/" + enabled;
  const [selection, setSelection] = useState(interaction);
  if (selection !== interaction) {
    setSelection(interaction);
    setPicked(-1);
    setHover(-1);
  }

  // Unavailable edges are native disabled buttons. Keep a keyboard player on
  // the board when their chosen line becomes disabled, even across bot turns.
  useLayoutEffect(() => {
    swipe.current = null;
    const start = resumeKeyboard.current;
    if (!enabled || start < 0) return;
    resumeKeyboard.current = -1;
    const focused = document.activeElement;
    if (focused && focused !== document.body && !grid.current?.contains(focused)) return;
    const next = lines.indexOf("0",start+1);
    const target = next === -1 ? lines.indexOf("0") : next;
    grid.current?.querySelector<HTMLButtonElement>('[data-edge="'+target+'"]')?.focus({preventScroll:true});
  },[lines,enabled]);

  function choose(edge:number) {
    if (!free(edge)) return;
    setPicked(-1);
    setHover(-1);
    play(edge);
  }
  function tapDot(dot:number) {
    const edge = lineBetween(picked,dot,size);
    if (free(edge)) choose(edge);
    else setPicked(picked === dot ? -1 : dot);
  }
  function start(e:PointerEvent, dot:number) {
    if (!enabled || !e.isPrimary || e.button !== 0) return;
    ignore.current = false;
    swipe.current = {dot, pointer:e.pointerId, x:e.clientX, y:e.clientY, moved:false};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function dragTarget(e:PointerEvent) {
    const gesture = swipe.current;
    if (!gesture || gesture.pointer!==e.pointerId || !enabled) return -1;
    const rect = grid.current!.getBoundingClientRect();
    const x = (e.clientX-rect.left)*size/rect.width;
    const y = (e.clientY-rect.top)*size/rect.height;
    const dx = x-gesture.dot%(size+1);
    const dy = y-Math.floor(gesture.dot/(size+1));
    if (Math.max(Math.abs(dx),Math.abs(dy))<.33 || Math.abs(dx)>1.5 || Math.abs(dy)>1.5) return -1;
    if (Math.min(Math.abs(dx),Math.abs(dy))>.52) return -1;
    const to = gesture.dot + (Math.abs(dx)>Math.abs(dy) ? Math.sign(dx) : Math.sign(dy)*(size+1));
    if (to>=count) return -1;
    return lineBetween(gesture.dot,to,size);
  }
  function drag(e:PointerEvent) {
    const gesture = swipe.current;
    if (!gesture || gesture.pointer!==e.pointerId) return;
    if (!gesture.moved && Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<7) return;
    ignore.current = gesture.moved = true;
    setPicked(gesture.dot);
    setHover(dragTarget(e));
  }
  function drop(e:PointerEvent) {
    const gesture = swipe.current;
    if (!gesture || gesture.pointer!==e.pointerId) return;
    const edge = dragTarget(e);
    swipe.current = null;
    if (!gesture.moved) return;
    setPicked(-1);
    setHover(-1);
    if (e.type==="pointerup") choose(edge);
  }

  function navigate(e:KeyboardEvent<HTMLButtonElement>,id:number) {
    if (e.key === "Escape") { setPicked(-1); setHover(-1); return; }
    if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const h = e.key==="ArrowRight" || e.key==="ArrowLeft";
    const sign = e.key==="ArrowRight" || e.key==="ArrowDown" ? 1 : -1;
    const from = edgeInfo(id,size);
    let best = Infinity;
    let target = id;
    // Prefer the next segment in the same line, then a diagonal neighbor.
    edges.forEach((owner,i) => {
      if (owner || i===id) return;
      const to = edgeInfo(i,size);
      const dx=to.x-from.x, dy=to.y-from.y;
      const distance = (h ? dx : dy)*sign;
      const offset = Math.abs(h ? dy : dx);
      const cost = (distance<=0 ? size+2 : 0)+distance+offset*1.2;
      if (cost<best) { best=cost; target=i; }
    });
    grid.current?.querySelector<HTMLButtonElement>('[data-edge="'+target+'"]')?.focus();
  }
  return (
    <div className="boxes-grid" ref={grid} role="group" aria-label="Dots and boxes board"
      style={{"--side":size,"--turn-color":color,"--glow":ring} as CSSProperties}
      onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop}>
      {cells.map((owner,i) =>
        <span key={i} data-box={i} data-owner={owner} className={"box-cell"+(owner?" claimed":"")+
          (closing.includes(i)?" preview":"")+(newBoxes.includes(i)?" fresh":"")}
          style={{...coord(i%size,Math.floor(i/size)), "--owner":boxColors[(owner || turn)-1]} as CSSProperties}>
          {(owner>0 || closing.includes(i)) && <BoxMark seat={owner || turn}/>}
        </span>)}
      {edges.map((owner,i) => {
        const {row,col,horizontal,x,y} = edgeInfo(i,size);
        return <button key={i} data-edge={i} data-owner={owner} disabled={!free(i)}
          tabIndex={i===tabStop?0:-1}
          className={"box-edge "+(horizontal?"across":"down")+(owner?" claimed":"")+
            (i===last?" latest":"")+(active===i?" preview":"")}
          aria-label={(horizontal?"Horizontal":"Vertical")+" line "+(row+1)+", "+(col+1)+
            (owner?", "+boxSymbols[owner-1]:"")+
            (active===i && closing.length ? closing.length===2?", claim two boxes":", claim one box":"")}
          style={{...coord(x,y),"--owner":boxColors[(owner || turn)-1]} as CSSProperties}
          onPointerEnter={e=>{ if (e.pointerType==="mouse" && !swipe.current && free(i)) setHover(i); }}
          onPointerLeave={()=>{ if (!swipe.current) setHover(-1); }}
          onFocus={e=>{ setFocus(i); if(e.currentTarget.matches(":focus-visible")) setHover(i); }}
          onBlur={()=>setHover(-1)} onKeyDown={e=>navigate(e,i)}
          onClick={e=>{ resumeKeyboard.current = e.detail ? -1 : i; choose(i); }}><span/></button>;
      })}
      {Array.from({length:count},(_,i) => {
        const neighbor = free(lineBetween(picked,i,size));
        return <button key={i} tabIndex={-1} disabled={!enabled} data-dot={i}
          className={"box-dot"+(picked===i?" picked":"")+(neighbor?" neighbor":"")}
          aria-label={"Dot "+(Math.floor(i/(size+1))+1)+", "+(i%(size+1)+1)}
          style={coord(i%(size+1),Math.floor(i/(size+1)))}
          onPointerDown={e=>start(e,i)}
          onPointerEnter={e=>{ if (e.pointerType==="mouse" && !swipe.current && neighbor) setHover(lineBetween(picked,i,size)); }}
          onPointerLeave={()=>{ if (!swipe.current) setHover(-1); }}
          onClick={e=>{ if (!ignore.current || !e.detail) tapDot(i); ignore.current=false; }}/>;
      })}
    </div>
  );
}
