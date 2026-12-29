import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { JUMPS, type LaddersLast, type LaddersPosition } from "../lib/ladders.js";

import { Face } from "./LadderPieces";

const ink = "#201f2f";
type Point = { x:number; y:number };
type Pose = Point & { scale:number };
function square(n:number):Point {
  const row = Math.floor((n-1)/10), col = (n-1)%10;
  return { x:50 + (row%2 ? 9-col : col)*100, y:958-row*100 };
}
const scales = ["#78d8ae","#ff8e82","#bc9aff","#66cfde","#ffac71","#ff8db1"];
function road(from:number, to:number) {
  const start = square(from), end = square(to), snake = from > to;
  start.y+=10; // Leave the number visible above a snake’s head or ladder.
  const dx = end.x-start.x, dy = end.y-start.y, distance = Math.hypot(dx,dy);
  const nx = -dy/distance, ny = dx/distance;
  function at(t:number): Point {
    const wiggle = snake ? (from%2 ? -1 : 1) * Math.sin(3*Math.PI*t) * Math.min(33,distance*.116) : 0;
    return { x:start.x+t*dx+nx*wiggle, y:start.y+t*dy+ny*wiggle };
  }
  return { from, to, snake, start, end, at, distance, points:Array.from({length:65},(_,i) => at(i/64)) };
}
type Road = ReturnType<typeof road>;
const roads = Object.entries(JUMPS).map(([start,end]) => road(Number(start),end));
const serpents = roads.filter(r => r.snake);

function Ladder({ path }: { path:Road }) {
  const { start, end, distance } = path;
  const angle = Math.atan2(end.x-start.x,start.y-end.y) * 180/Math.PI;
  const rungs = Math.round(distance/39);
  return <g transform={"translate("+start.x+" "+start.y+") rotate("+angle+")"}
      stroke={ink} strokeWidth="4.6" fill="#ffbf56" strokeLinecap="round" strokeLinejoin="round">
    {Array.from({length:rungs},(_,i) =>
      <rect key={i} x="-22" y={-(i+.5)*distance/rungs-5.5} width="44" height="11" rx="3" fill="#ffdb84"/>)}
    {[-23,23].map(x=><g key={x}>
      <rect x={x-6} y={-distance-4} width="12" height={distance+8} rx="6"/>
      <path d={"M"+(x-1.8)+" -5v-"+(distance-10)} fill="none" stroke="#fff29b" strokeWidth="3.6"/>
      <circle cx={x} cy="-8" r="2.2" fill={ink} stroke="none"/>
      <circle cx={x} cy={-distance+8} r="2.2" fill={ink} stroke="none"/>
    </g>)}
  </g>;
}

// A tapered ribbon and its winding centerline share the same coordinates.
// The moving piece therefore follows every bend all the way to the tail.
function serpentEdge(points:Point[], side:number) {
  return points.map(({x,y},i)=>{
    const a = points[Math.max(i-1,0)], b = points[Math.min(i+1,points.length-1)];
    const dx = b.x-a.x, dy = b.y-a.y;
    const width = side * Math.min(17,(points.length-1-i)*.98);
    const factor = width / Math.hypot(dx,dy);
    return [x - dy*factor, y + dx*factor].map(n=>+n.toFixed(1)).join(",");
  });
}
function Serpent({ path, color }: { path:Road; color:string }) {
  const { start, points, at, distance } = path;
  const body = [...serpentEdge(points,-1),...serpentEdge(points,1).reverse()].join(" ");
  const count = Math.round(distance/29);
  const face = path.from%2 ? 1 : -1;
  return <g stroke={ink} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
    <polygon points={body} fill={color}/>
    {Array.from({length:count-2},(_,i)=>{
      const t = (i+1.6)/count;
      const mark = at(t);
      return <circle key={i} cx={mark.x} cy={mark.y} r={Math.min(6,(1-t)*23)} fill="#fff8c5" stroke="none"/>;
    })}
    <g transform={"translate("+start.x+" "+start.y+") rotate("+face*12+")"}>
      <path d="M21 7Q34 9 36 21M42 18L36 21L34 27" stroke="#da3852" strokeWidth="5.5" fill="none"/>
      <path d="M-33-2Q-32-31 1-31Q35-31 33-3Q32 17 3 21Q-30 21-33-2Z" fill={color}/>
      {[-1,1].map(s=><g key={s}>
        <ellipse cx={s*13} cy="-17" rx="12" ry="15" fill="#fffefa" strokeWidth="4"/>
        <ellipse cx={s*13+2} cy="-15" rx="5" ry="7" fill={ink} stroke="none"/>
      </g>)}
      <path d="M-9 5Q2 14 13 5" fill="none" strokeWidth="4"/>
      <circle cx="-21" cy="3.5" r="4" fill="#fff2bb" stroke="none"/>
    </g>
  </g>;
}

// Use a clear corner for every number without doing path collision
// detection on each page load. Snakes face the center of their square.
function placeLabel(n:number) {
  const {x,y} = square(n);
  if (n===100) return {x,y:y-33};
  if (n===42) return {x:x+16,y:y-36};
  if (JUMPS[n]<n) return {x,y:y-39};
  const right = [2,9,12,19,23,30,43,49,52,58,62,65,69,75,79,88,90].includes(n);
  const lower = [6,7,12,17,21,37,39,56,63,67,73,90].includes(n);
  return {x:x+(right?26:-26), y:y+(lower?22:-36)};
}
const cells = Array.from({length:100},(_,i) => ({
  n:i+1, center:square(i+1), label:placeLabel(i+1), fill:i===99?"#ffde73":i===0?"#95eabb":i%2?"#e4f6ee":"#fffdf3",
}));

const Track = memo(function Track() {
  return <>
    {cells.map(({n,center,fill}) => <rect key={n} x={center.x-50} y={center.y-58} width="100" height="100" fill={fill}/>)}
    {Array.from({length:9},(_,i)=><path key={i} stroke="#aec7ba" strokeWidth="2.3"
      d={"M"+(i+1)*100+" 0v1000M0 "+(i+1)*100+"h1000"}/>)}
    <g stroke={ink} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      <path d="M22 47L38 58L50 40L62 58L78 47L72 78H28Z" fill="#fff8d5"/>
      <path d="M31 69H69" fill="none" strokeWidth="4"/>
      <path d="M39 980V940L74 952L39 964" fill="#ff7055"/>
    </g>
    {roads.filter(r=>!r.snake).map(r=><Ladder key={r.from} path={r}/>)}
    {serpents.map((r,i)=><Serpent key={r.from} path={r} color={scales[i]}/>)}
    {cells.map(({n,label,fill})=><text key={n} x={label.x} y={label.y} dy=".32em" textAnchor="middle"
      fill={ink} stroke={fill} strokeWidth="5.5" paintOrder="stroke" className="ladders-number">{n}</text>)}
  </>;
});

function pose(squares:number[], seat:number):Pose {
  const n=squares[seat-1];
  if (!n) return { x:50,y:1035,scale:.43 };
  const { center, label } = cells[n-1];
  // Keep the number visible even if all four runners share the square.
  const x = center.x, y = center.y + (label.y>center.y ? -23 : 8);
  const shared = squares.flatMap((value,i)=>value===n ? [i+1] : []);
  const index = shared.indexOf(seat);
  if (shared.length===1) return { x:x+Math.sign(x-label.x)*4, y, scale:n===100 ? .64 : .685 };
  if (shared.length===2) return { x:x+(index ? 22 : -22), y, scale:.49 };
  const middle = shared.length===3 && index===2;
  return { x:x+(middle ? 0 : index%2 ? 20 : -20), y:y+(index<2 ? -16 : 16), scale:.35 };
}
const transform = ({x,y,scale}:Pose) => "translate("+x+"px,"+y+"px) scale("+scale+")";

export function moveTime(last:LaddersLast) {
  return last.reason === "overshoot" ? 260 : last.die*92 + 125 +
    (last.reason==="snake" ? 640 : last.reason==="ladder" ? 450 : 0);
}
export const TOSS_TIME = 230;

function trailFrames(last:LaddersLast, end:Pose, squares:number[]) {
  const original = squares.slice();
  original[last.seat-1] = last.from;
  const duration = moveTime(last);
  const frames:Keyframe[] = [];
  function add(at:number,p:Pose) { frames.push({ offset:at/duration, transform:transform(p) }); }
  add(0,pose(original,last.seat));
  if (last.reason==="overshoot") {
    for (let k=1;k<5;k++) add(k*50,{...end,x:end.x+(k%2 ? 8 : -8)});
  } else {
    for (let step=1;step<=last.die;step++) {
      const target = square(last.from+step);
      const from = step===1 ? pose(original,last.seat) : square(last.from+step-1);
      add((step-.5)*92,{ x:(from.x+target.x)/2, y:(from.y+target.y)/2-19, scale:.9 });
      add(step*92,{ ...target,scale:.76 });
    }
    const route = roads.find(r=>r.from===last.landing);
    if (route) {
      const travel = duration-last.die*92-125;
      for (let i=1;i<=32;i++) {
        const fraction = i/32;
        const progress = (1-Math.cos(fraction*Math.PI))*.5;
        add(last.die*92+travel*fraction,{ ...route.at(progress), scale:.8 });
      }
    }
    add(duration-75,{...end,scale:1.09*end.scale});
  }
  add(duration,end);
  return frames;
}

function Piece({ squares,seat,last,animate }: {
  squares:number[]; seat:number; last:LaddersLast|null; animate:boolean;
}) {
  const token = useRef<SVGGElement>(null);
  const end = useMemo(() => pose(squares,seat),[squares,seat]);
  const rolling = animate && last?.seat===seat;
  useLayoutEffect(() => {
    if (!rolling || !token.current?.animate || !last) return;
    const animation = token.current.animate(trailFrames(last,end,squares),
      { duration:moveTime(last), delay:TOSS_TIME, fill:"backwards" });
    return () => animation.cancel();
  },[rolling,last,squares,end]);
  return <g ref={token} style={{transform:transform(end)}} data-runner={seat} data-square={squares[seat-1]}>
    <circle r="45" stroke={ink} strokeWidth="4" fill="white"/>
    <Face seat={seat}/>
  </g>;
}

export function LaddersBoard({ view,animate }: { view:LaddersPosition; animate:boolean }) {
  const { squares,last } = view;
  const order = squares.flatMap((n,i)=>n && last?.seat!==i+1 ? [i+1] : []);
  if (last) order.push(last.seat);
  return <div className="ladders-frame" role="img" aria-label="Snakes and Ladders board" aria-describedby="ladders-summary">
    <span id="ladders-summary" className="sr-only">{roads.map(r=>
      (r.snake ? "Snake" : "Ladder")+" from "+r.from+" to "+r.to+". ").join("")}</span>
    <svg viewBox="0 0 1000 1000" aria-hidden="true">
      <Track/>
      {order.map(seat=><Piece key={seat} seat={seat} squares={squares} last={last} animate={animate}/>)}
    </svg>
  </div>;
}
