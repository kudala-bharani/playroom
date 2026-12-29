import type { PackGame } from "../lib/local";
import { CheckersArt, ReversiArt } from "./DiscArt";
import { Spark } from "./Art";
import { CompassArt, GardenArt, QuizArt, RallyArt } from "./ChallengeArt";

const ink = "#201f2f";
const milk = "#fffdf6";

function LadderArt() {
  const loop = "M269 72C330 80 348 116 308 136C257 160 159 121 151 164C142 210 232 218 281 182Q307 159 330 178";
  const wrap = "M314 132C276 162 180 126 157 152";
  return <>
    <ellipse cx="236" cy="239" rx="126" ry="10" fill="#c45928" opacity=".36" stroke="none"/>
    <path d={loop} stroke={ink} strokeWidth="45" />
    <path d={loop} stroke="#62d784" strokeWidth="33" />
    <path d="M279 183C306 156 319 164 337 179Q348 187 363 167Q367 199 340 209C319 216 314 185 290 199"
      fill="#62d784" />
    <path d="M267 99C299 97 316 106 312 118M170 173C178 203 240 194 264 172" stroke="#299772" strokeWidth="10"/>
    <g transform="rotate(23 233 132)">
      {[49, 98, 147, 196].map(y => <g key={y}>
        <rect x="177" y={y} width="113" height="22" rx="8" fill="#e68830" />
        <path d={`M195 ${y + 7}h72`} stroke="#ffcc67" strokeWidth="7"/>
      </g>)}
      {[163, 271].map(x=><g key={x}>
        <rect x={x} y="15" width="27" height="231" rx="11" fill="#ffbc42"/>
        <path d={`M${x + 19} 29v203`} stroke="#e48435" strokeWidth="9"/>
        <path d={`M${x + 8} 27v28m0 13v6`} stroke="#fff1ab" strokeWidth="6"/>
        {[109,158,207].map(y=><circle key={y} cx={x+13} cy={y} r="3.7" fill={ink} stroke="none"/>)}
      </g>)}
    </g>
    <path d={wrap} stroke={ink} strokeWidth="44"/>
    <path d="M319 127C291 166 171 117 153 157" stroke="#62d784" strokeWidth="33"/>
    <path d="M319 137Q297 155 249 149T188 148" stroke="#279b74" strokeWidth="9"/>
    <path d="M281 130l-5 12m-25-13-5 12m-24-14-5 12" stroke="#2dac6c" strokeWidth="11"/>
    <g transform="translate(210 71) rotate(-9)">
      <path d="M-61 11Q-102 11-100 28L-111 21M-100 28L-104 39" stroke={ink} strokeWidth="15"/>
      <path d="M-61 11Q-102 11-100 28L-111 21M-100 28L-104 39" stroke="#ff607b" strokeWidth="6.5"/>
      <path d="M45 34Q23 47-38 37C-81 31-79-13-44-19Q-27-21-19-33C7-66 61-38 61-2Q61 23 45 34Z" fill="#62d784"/>
      <path d="M-64 11Q-26 32 15 10Q24 23 42 26Q10 44-40 33Q-58 30-64 11Z" stroke="none" fill="#d5f890"/>
      <ellipse cx="2" cy="-12" rx="12.5" ry="15" stroke="none" fill={ink}/>
      <circle cx="5" cy="-17" r="4.6" fill={milk} stroke="none"/>
      <path d="M-66 10Q-45 20-26 8M-48 -4l2 -2" strokeWidth="6"/>
      <ellipse cx="24" cy="9" rx="12" ry="8" fill="#ff9380" stroke="none"/>
      <path d="M-14-30Q3-44 20-35" stroke="#c9f99b" strokeWidth="8"/>
    </g>
  </>;
}

function BalloonArt() {
  const balloons = [
    [238, 59, -2, "#ff7065", "#da3b54"], [179, 69, -15, "#ae85ff", "#8656da"],
    [302, 66, 19, "#ffdc52", "#eba22d"], [130, 104, -28, "#ff9a4d", "#e76838"],
    [349, 104, 30, "#6dc5ff", "#458ad8"], [243, 101, 3, "#5ddeb0", "#22b189"],
  ] as const;
  return <>
    {balloons.map(([x, y]) => <path key={x} d={`M${x} ${y} L${x < 240 ? 186 : 294} 223`} strokeWidth="5"/>)}
    {balloons.map(([x, y, r, color, shade])=>
      <g key={x} transform={`translate(${x} ${y}) rotate(${r}) scale(.84)`} strokeWidth="7">
        <path d="M0 43L-9 59Q-10 63 0 63T9 59Z" fill={color}/>
        <path d="M0 51C20 51 44 20 44-7A44 44 0 0 0-44-7C-44 20-20 51 0 51Z" fill={color}/>
        <path d="M27-29C42 9 3 46-20 35Q7 63 33 18Q49-11 27-29Z" fill={shade} stroke="none"/>
        <path d="M-27-8Q-27-24-12-30" stroke={milk} strokeWidth="9"/>
      </g>)}
    <g transform="translate(239 171) rotate(5)">
      <path d="M-52 33Q-72 18-59-10L-57-43Q-56-56-44-50L-18-36Q-2-40 18-36L46-51Q56-55 57-43L60-9Q72 14 53 33Q34 49 0 48Q-36 49-52 33Z" fill="#ffab48"/>
      <path d="M-40-25L-48-35L-49-20M38-25L48-35L49-20" fill="#ff746e" stroke="#f36863" strokeWidth="5"/>
      <path d="M-17-31L-13-22M0-32V-17M17-31L13-22" stroke="#d56130" strokeWidth="7"/>
      <path d="M-47 37Q-29 13-13 14Q-1 0 13 14Q34 15 47 37Z" fill={milk} stroke="none"/>
      <path d="M-53 10L-74 6M-53 20L-73 25M52 10L73 5M54 20L73 25" strokeWidth="4.5"/>
      <path d="M-25 1V7M24 1V7" strokeWidth="10"/>
      <path d="M-4 11H4L0 15ZM-12 18Q-6 25 0 16Q7 25 12 18" strokeWidth="4.4"/>
      <path d="M-42 17H-35M35 17H42" stroke="#ff735e" strokeWidth="8"/>
      <path d="M-58 36H58L51 66Q50 74 41 74H-40Q-51 74-51 66Z" fill="#c17843"/>
      <rect x="-64" y="31" width="128" height="18" rx="8" fill="#ffcb7d"/>
      <path d="M-22 57L-18 66M0 57V66M22 57L18 66" stroke="#7a4230" strokeWidth="5"/>
      {[-36, 36].map(x => <rect key={x} x={x-13} y="23" width="26" height="28" rx="12" fill={milk}/>)}
    </g>
  </>;
}

function MergeArt() {
  const tiles = [
    [160,105,-19, "2", "#fffdf6", "#c1acf6"], [297,91,12, "4","#bd9aff","#8761d6"],
    [241,165,-7, "8", "#ffcc42", "#f38737"],
  ] as const;
  return <>
    <ellipse cx="234" cy="239" rx="123" ry="11" fill="#3e80c9" opacity=".3" stroke="none"/>
    {tiles.map(([x,y,r,n,color,shade])=>
      <g key={n} transform={`translate(${x} ${y}) rotate(${r})`}>
        <rect x="-62" y="-49" width="124" height="126" rx="23" fill={shade}/>
        <rect x="-62" y="-63" width="124" height="121" rx="23" fill={color}/>
        <path d="M-49-30Q-49-50-32-50H-16" stroke={milk} strokeWidth="8"/>
        {n==="2" ? <path d="M-23-20C-14-52 40-36 16-4Q9 6-21 26H23" strokeWidth="17"/> :
          n==="4" ? <path d="M-3-33L-28 8H27M13-28V29" strokeWidth="16"/> :
            <g strokeWidth="15"><ellipse cy="-19" rx="20" ry="16"/><ellipse cy="15" rx="24" ry="18"/></g>}
      </g>)}
    <path d="M113 179L138 193L124 200L156 221M381 107L369 126L389 123L364 155" strokeWidth="7"/>
    <path d="M315 196h33M331 180v33" strokeWidth="14"/>
    <path d="M315 196h33M331 180v33" stroke="#fffdf6" strokeWidth="6"/>
  </>;
}

const drawings = {
  ladders: LadderArt, hangman: BalloonArt, angle: CompassArt, quiz: QuizArt,
  lines: GardenArt, rally: RallyArt, merge: MergeArt, checkers: CheckersArt, reversi: ReversiArt,
};

export function MoreArt({game}:{game:PackGame}) {
  const Toy = drawings[game];
  const gold = game === "rally" ? "#ff7561" : "#ffdb61";
  const low = game === "hangman" || game === "ladders";
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <Spark x={low ? 101 : game === "merge" ? 63 : 74} y={low ? 194 : 79} angle={-13} s={.88}/>
      <Spark x={low ? 73 : 104} y={low ? 214 : 54} s={.49} color={gold}/>
      <Spark x={game === "rally" ? 420 : 407} y={low ? 66 : 184} angle={10} color={gold}/>
      <Spark x={382} y={low ? 42 : 210} s={.49}/>
      <path d={low ? "M70 116l-11-9M81 95l-5-13M381 154l19 1M379 137l14-6" :
        "M76 183l-16 5M86 203l-11 11M387 71l15-13M396 89l13-4"}/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round">
      <Toy/>
    </g>
  </>;
}
