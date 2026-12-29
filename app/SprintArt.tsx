import { Spark } from "./Art";

const ink = "#201f2f";

function Tile({ pose, color, edge, glyph }: {
  pose:string; color:string; edge:string; glyph:string;
}) {
  return <g transform={pose}>
    <rect x="-34" y="-34" width="68" height="76" rx="14" fill={edge}/>
    <rect x="-34" y="-34" width="68" height="66" rx="14" fill={color}/>
    <path d="M-25-16q0-9 9-9h5" stroke="#fffdf6" strokeWidth="5" opacity=".8"/>
    <path d={glyph} strokeWidth="9"/>
  </g>;
}

export function SprintArt() {
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5" strokeLinecap="round">
      <Spark x={115} y={63} angle={-8} color="#fffdf6"/>
      <Spark x={376} y={127} angle={7} s={.82} color="#fffdf6"/>
      <Spark x={87} y={193} angle={-6} s={.62} color="#ffda52"/>
      <path d="M124 106h55m-86 19h67m-39 19h45M355 68l15-15m-8 32 22-6"/>
      <circle cx="104" cy="106" r="4" fill={ink} stroke="none"/>
      <circle cx="390" cy="196" r="5" fill={ink} stroke="none"/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="246" cy="233" rx="125" ry="11" fill="#348792" opacity=".36" stroke="none"/>
      <g transform="translate(245 133) rotate(11)">
        <path d="M-12-76v-26h24v26Z" fill="#f4ad4f"/>
        <rect x="-25" y="-112" width="50" height="18" rx="6" fill="#ffda52"/>
        <rect x="-15" y="-96" width="30" height="19" rx="6" transform="rotate(45)" fill="#b4a4ff"/>
        <circle r="85" fill="#d64a54"/>
        <circle cy="-5" r="81" fill="#ff7463"/>
        <circle cy="-5" r="65" fill="#fffaf0"/>
        <path d="M-52-57q9-9 24-15" stroke="#ffb598" strokeWidth="7"/>
        {[-90,-60,-30,0,30,60,90].map(d =>
          <path key={d} transform={"translate(0 -5) rotate(" + d + ")"} d="M0-55v8"/>)}
        <path d="M-19-27-2-13 23-36" strokeWidth="7"/>
        <circle cy="-13" r="7" fill="#ffcf48" strokeWidth="4.5"/>
        <g stroke="none">
          <ellipse cx="-26" cy="10" rx="5.5" ry="8" fill={ink}/>
          <ellipse cx="26" cy="10" rx="5.5" ry="8" fill={ink}/>
          <ellipse cx="-39" cy="20" rx="8" ry="4.5" fill="#ffa398"/>
          <ellipse cx="39" cy="20" rx="8" ry="4.5" fill="#ffa398"/>
        </g>
        <path d="M-9 16q9 12 18 0" strokeWidth="5"/>
      </g>
      <Tile pose="translate(168 187) rotate(-13)" edge="#826cd3" color="#bca8ff" glyph="M-13-16H12L-13 14H14"/>
      <Tile pose="translate(317 184) rotate(14)" edge="#e79d31" color="#ffda52" glyph="M-10 15V-17H3C21-17 21 5 3 5H-9"/>
      <Tile pose="translate(242 199) rotate(3)" edge="#3bab90" color="#7be5bd" glyph="M-10-16H10M0-15V13M-10 14H10"/>
    </g>
  </>;
}
