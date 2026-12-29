// Small, tilted toys for the two library covers. All coordinates are in
// the same 480 by 270 drawing space as the rest of the collection.
function Draught({ royal = false }: { royal?: boolean }) {
  const face = royal ? "#ff6252" : "#53bdff";
  const lip = royal ? "#ca3843" : "#3565cc";
  return <>
    <path d="M-78 0v23a78 42 0 0 0 156 0V0Z" fill={lip}/>
    <path d="M-61 29v18M-47 35v18M46 35v18M60 29v18" strokeWidth="4.5"/>
    <ellipse rx="78" ry="42" fill={face}/>
    <ellipse rx="56" ry="28" stroke={lip} strokeWidth="5"/>
    <path d="M-64-8c5-11 27-20 45-22m11-1h5" stroke={royal ? "#ffc394" : "#b5efff"} strokeWidth="6"/>
    {!royal && <ellipse rx="29" ry="13" fill={lip} stroke="none"/>}
  </>;
}

export function CheckersArt() {
  return <>
    <ellipse cx="242" cy="225" rx="117" ry="13" fill="#eb8170" stroke="none" opacity=".64"/>
    <path d="M117 122Q149 40 221 85" strokeDasharray="8 15" strokeWidth="6"/>
    <path d="M118 129l-8-25m8 25 23-12" strokeWidth="6"/>
    <g transform="translate(192 176) rotate(9)">
      <Draught/>
      <g transform="translate(0 -25)"><Draught/></g>
    </g>
    <g transform="translate(282 98) rotate(-14)">
      <Draught royal/>
      <g transform="translate(0 -8)">
        <path d="M-38 7l-11-54 30 20L0-63l19 36 30-20L38 7Q0 26-38 7Z" fill="#ffdb50"/>
        <path d="M-38 5Q0 24 38 5l-2 13q-36 17-72 0z" fill="#ffac32" strokeWidth="5"/>
        <path d="M0-36l10 13L0-10l-10-13Z" fill="#fff4cf" strokeWidth="4"/>
        {[-48,0,48].map(x => <circle key={x} cx={x} cy={x===0?-61:-47} r="7" fill="#fff2a4" strokeWidth="5"/>)}
      </g>
    </g>
    <path d="M289 180l15 16m7-31 22 10" strokeWidth="6"/>
  </>;
}

function Counter({ dark }: {dark: boolean}) {
  return <>
    <ellipse cy="8" rx="39" ry="27" fill={dark?"#111122":"#dcbb95"} strokeWidth="6"/>
    <ellipse rx="39" ry="27" fill={dark?"#3b3b56":"#fff9e6"} strokeWidth="6"/>
    <path d="M-25-7q5-8 19-10m9 0h2" stroke={dark?"#83819d":"#fff"} strokeWidth="6"/>
  </>;
}

export function ReversiArt() {
  return <>
    <ellipse cx="233" cy="229" rx="113" ry="13" fill="#47bcae" stroke="none" opacity=".7"/>
    <g transform="rotate(-8 235 157)">
      <path d="M112 177v18q0 9 14 10l178 30q14 2 23-7l45-78v-21Z" fill="#178a74"/>
      <path d="M113 174q-3 11 10 12l184 31q13 3 18-8l46-76q5-10-8-13L180 89q-14-3-20 8Z" fill="#5ddb9d"/>
      <path d="M138 138l210 36M265 104l-53 96" strokeWidth="5"/>
      <g transform="translate(220 116) rotate(9) scale(.95)"><Counter dark/></g>
      <g transform="translate(297 128) rotate(9) scale(.95)"><Counter dark={false}/></g>
      <g transform="translate(189 162) rotate(9)"><Counter dark={false}/></g>
      <g transform="translate(266 176) rotate(9)"><Counter dark/></g>
    </g>
    <path d="M133 117q-4-90 95-64" strokeDasharray="6 14" strokeWidth="6"/>
    <path d="M130 121l-14-22m14 22 19-19" strokeWidth="6"/>
    <g transform="translate(270 58) rotate(-24) scale(1.19 .94)"><Counter dark={false}/></g>
    <path d="M320 61l10 17m-27-4 5 13" strokeWidth="6"/>
  </>;
}
