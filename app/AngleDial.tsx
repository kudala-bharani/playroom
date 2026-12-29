import type { AngleView } from "../lib/angle.js";

const around = (n:number) => Array.from({length:n},(_,i)=>i*360/n);
const dialColors = ["#ffdc5b","#ffaa75","#fca184","#ffd971"];

// The shaded sector tells players which of the two possible angles to
// estimate. The dashed ray only appears once the estimate is locked in.
export function AngleDial({view}: {view:AngleView}) {
  const {rotation, end, reflex, feedback} = view;
  const x = 250 + 175*end[0], y = 250 + 175*end[1];
  const start = ((rotation+360)%360) / 30;
  const stop = ((Math.atan2(-end[1],end[0])*180/Math.PI+rotation+360)%360) / 30;
  const clock = (angle:number)=>{
    const ticks = Math.round((3-angle+12)*2)%24;
    return String(Math.floor(ticks/2)||12) + (ticks%2 ? ":30" : "");
  };
  const label = feedback ? "Actual angle "+feedback.actual+"°. Estimate "+feedback.guess+"°." :
    "Shaded sector, counterclockwise from about "+clock(start)+" to "+clock(stop)+" on a clock face."+
      (reflex ? " Larger than a half turn." : "");
  return <svg role="img" aria-label={label} viewBox="0 0 500 500"
    className="brain-frame angle-dial" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    {[[38,38],[462,38],[462,462],[38,462]].map(([x,y],i)=>
      <g key={i} transform={`translate(${x} ${y}) rotate(${i*90})`}>
        <circle r="13" fill={dialColors[i]} strokeWidth="4"/>
        <path d="M-4-4L4 4" strokeWidth="4"/>
        <path fill="none" strokeWidth="3.2" d="M-13 34V44M34-13H44"/>
      </g>)}
    <circle cx="250" cy="255" r="224" fill="currentColor"/>
    <circle cx="250" cy="249" r="224" fill="#ffc252"/>
    <path d="M36 234A215 215 0 0 1 464 234" fill="none" stroke="#ffe78a" strokeWidth="11"/>
    <circle cx="250" cy="250" r="199" fill="#fffdf4"/>
    {around(8).map(angle=>
      <path key={angle} transform={`translate(250 250) rotate(${angle})`} fill="currentColor" strokeWidth="2"
        d="M0-217L5-210L0-205L-5-210Z"/>)}
    <g transform={`rotate(${-rotation} 250 250)`}>
      <path d={`M250 250H425A175 175 0 ${reflex?1:0} 0 ${x} ${y}Z`} stroke="#36b196" strokeWidth="3.5" fill="#88edc6"/>
      <path d={`M316 250A66 66 0 ${reflex?1:0} 0 ${250+66*end[0]} ${250+66*end[1]}`}
        stroke="#168671" strokeWidth="4" fill="none"/>
    </g>
    {around(60).map((angle,i)=>
      <path key={angle} transform={`translate(250 250) rotate(${angle})`}
        stroke={i%5 ? "#7d827e" : "currentColor"} strokeWidth={i%5 ? 2 : 4}
        d={i%5 ? "M0-185V-190" : "M0-178V-190"}/>)}
    <g transform={`rotate(${-rotation} 250 250)`}>
      <path d={`M425 250H250L${x} ${y}`} fill="none" strokeWidth="9"/>
      <circle cx="425" cy="250" r="10" fill="#fffefa"/>
      <circle cx={x} cy={y} r="10" fill="#ff7773"/>
      {feedback && feedback.guess!==feedback.actual &&
        <g transform={`rotate(${-feedback.guess} 250 250)`} stroke="#6741bd">
          <path d="M250 250H425" strokeDasharray="7 11" strokeWidth="6"/>
          <circle cx="425" cy="250" r="7" fill="#cbacff"/>
        </g>}
      <circle cx="250" cy="250" r="20" fill="#ffcf56"/>
      <circle cx="250" cy="250" r="7" fill="#fffdf4" strokeWidth="4"/>
    </g>
  </svg>;
}
