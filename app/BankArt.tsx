import { Spark } from "./Art";

const ink="#201f2f";
const dots = [
  [[0,0]], [[-16,-16],[16,16]], [[-17,-17],[0,0],[17,17]],
  [[-16,-16],[-16,16],[16,-16],[16,16]],
  [[-18,-18],[-18,18],[0,0],[18,-18],[18,18]],
  [[-17,-19],[-17,0],[-17,19],[17,-19],[17,0],[17,19]],
];

// Coordinates are centered on the front of the die, for reuse on the felt.
export function DieFace({value, bad=false}:{value:number; bad?:boolean}) {
  return <g stroke={ink} strokeWidth={4.8} strokeLinejoin="round" strokeLinecap="round">
    <path d="M-38 20V-27Q-38-33-29-38L-19-44Q-16-46-9-46H31Q47-46 47-30V16Q47 24 40 29L30 36L23 30Z"
      fill={bad?"#ffb39d":"#fffdf8"}/>
    <path d="M33-34L43-41Q47-38 47-28V16Q47 24 40 29L28 37L26-25Z" fill={bad?"#d63946":"#b6a6e4"}/>
    <rect x={-38} y={-36} width={76} height={74} rx={13} fill={bad?"#ff7566":"#fffdf5"}/>
    <path d="M-31 24Q-31 31-22 31H22Q31 31 31 24" fill="none" stroke={bad?"#d54849":"#e5defa"} strokeWidth={5}/>
    {dots[value-1]?.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={value===1?9.2:5.9} fill={ink} stroke="none"/>)}
  </g>;
}

export function GoldCoin() {
  return <g stroke={ink} strokeWidth={4.1} strokeLinejoin="round">
    <circle cx="0" cy="4" r="28" fill="#e58c27"/>
    <circle r="28" fill="#ffda52"/>
    <circle r="20" stroke="#f1a831" strokeWidth="3.5"/>
    <path d="M-20-10Q-14-22 0-23" stroke="white" strokeWidth="4" strokeLinecap="round"/>
    <path d="M0-15 5-6 15-4 8 4 9 13 0 9-9 13-8 3-15-4-5-6Z" fill="#fff2a4" strokeWidth="2.8"/>
  </g>;
}

export function Piggy() {
  return <g stroke={ink} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M93 2C125 3 131-23 115-22C95-20 115 18 138-13" fill="none"/>
    <path d="M-81 29L-73 68Q-71 76-63 76H-46Q-39 76-38 70L-33 54M37 48L41 70Q42 76 50 76H68Q76 76 77 68L81 20" fill="#da5b81"/>
    <path d="M-98 9Q-103-48-43-66Q-42-82-23-95Q-9-90 2-71C53-73 103-49 103 0Q103 43 70 57L68 74Q66 81 57 81H39Q32 80 31 68Q-6 73-32 64L-34 76Q-35 81-43 81H-59Q-68 81-68 71L-69 56Q-97 43-98 9Z" fill="#ff9fbb"/>
    <path d="M-84 31Q-25 69 50 46Q100 25 94-21Q118 57 33 65Q-63 73-84 31" fill="#ed7392" stroke="none"/>
    <path d="M-73-45Q-87-75-74-84Q-60-87-38-65" fill="#ffaac2"/>
    <path d="M-69-64Q-72-76-61-68" stroke="#e45b87"/>
    <path d="M-19-70Q-15-65-13-60" stroke="#e45b87"/>
    <path d="M7-52Q37-56 56-43" strokeWidth="7"/>
    <path d="M70-37Q81-29 83-15" stroke="#ffd8df" strokeWidth="9"/>
    <ellipse cx="-21" cy="16" rx="12" ry="7.3" stroke="none" fill="#fc6e85"/>
    <ellipse cx="-73" cy="13" rx="37" ry="25" fill="#ff7896"/>
    <g fill={ink} stroke="none">
      <ellipse cx="-86" cy="14" rx="4.5" ry="8"/>
      <ellipse cx="-66" cy="14" rx="4.5" ry="8"/>
      <circle cx="-37" cy="-10" r="6.4"/>
      <circle cx="-85" cy="-16" r="5.8"/>
    </g>
    <path d="M-32 31Q-24 38-16 30" fill="none" strokeWidth="4.5"/>
    <path d="M-91 1L-86-1" stroke="#ffd6d7" strokeWidth="5"/>
  </g>;
}

export function BankArt() {
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5.5" strokeLinecap="round">
      <Spark x={78} y={151} color="#fff9e8" s={.94}/>
      <Spark x={357} y={72} color="#fff" angle={16} s={1.22}/>
      <Spark x={405} y={164} color="#ffe99b" angle={-8} s={.8}/>
      <path d="M122 96l-26-14m36-4-13-21m172-14 16-16m-8 34 20-4"/>
      <circle cx="110" cy="202" r="5" fill={ink} stroke="none"/>
    </g>
    <g className="main-toy">
      <ellipse cx="245" cy="236" rx="130" ry="12" fill="#df902e" opacity=".52"/>
      <g transform="translate(224 148) rotate(-7)"><Piggy/></g>
      <g transform="translate(245 48) rotate(16) scale(1.12)"><GoldCoin/></g>
      <g transform="translate(332 184) rotate(15) scale(1.19)"><DieFace value={5}/></g>
    </g>
  </>;
}
