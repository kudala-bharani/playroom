import { Spark } from "./Art";

// A polished granite stone, its plastic grip and the house painted on the ice.
export function CurlingArt() {
  const ink="#201f2f";
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <Spark x={99} y={90} s={1.22} color="#fffefa" angle={5}/>
      <Spark x={387} y={151} s={1} angle={14} color="#ffe177"/>
      <Spark x={321} y={44} s={.7} angle={7} color="#fffefa"/>
      <path d="M128 53l7 9m-56 59 21 1m250-39 14-12m-6 32 21-4"/>
      <circle cx="395" cy="184" r="4" fill={ink} stroke="none"/>
      <circle cx="80" cy="162" r="4" fill={ink} stroke="none"/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(250 193) rotate(-5)">
        <ellipse rx="136" ry="47" fill="#4ba0ed"/>
        <ellipse rx="98" ry="34" fill="#fffefa" strokeWidth="4.5"/>
        <ellipse rx="58" ry="21" fill="#ff7565" strokeWidth="4"/>
        <path d="M-165-10h27m288 7h18M-122 36h-25" stroke="#fffefa" strokeWidth="7"/>
      </g>
      <g transform="translate(229 135) rotate(-12)">
        <path d="M-110-15q1-14 17-20 85-34 184-1 15 5 18 21V9Q109 55 0 55T-110 9Z" fill="#7f829d"/>
        <ellipse cy="-12" rx="110" ry="41" fill="#c6cbe2"/>
        <path d="M-102 3v15q2 14 42 24V33Q-88 27-102 3" fill="#999bb8" stroke="none"/>
        <path d="M-82 9q19 10 47 12" stroke="#fffefa" strokeWidth="7"/>
        <path d="M80 23q10-3 15-11M-42 39h10" fill="none" stroke="#b9bedb" strokeWidth="6"/>
        <path d="M-81-24q4-25 81-25t81 26V-9Q81 13 0 13T-81-9Z" fill="#db434d"/>
        <ellipse cy="-24" rx="81" ry="26" fill="#ff6955"/>
        <path d="M-61-26q12-10 46-11" stroke="#ffba9f" strokeWidth="7" fill="none"/>
        <path d="M-27-21v-29c0-13 11-24 24-24h57c21 0 21 27 2 27H2v26q-15 8-29 0" fill="#ff6e57"/>
        <path d="M-18-52q1-12 14-12h43" stroke="#ffb7a0" strokeWidth="6" fill="none"/>
        <path d="M4-47h46" strokeWidth="4"/>
      </g>
    </g>
  </>;
}
