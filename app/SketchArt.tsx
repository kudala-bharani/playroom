// A paper pad and its pencil. The little mushroom is also a playable solo sketch.
const ink = "#201f2f";
const paper = "#fffef8";

export function SketchArt() {
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M66 156l-17 2M74 169l-13 10M375 95l21-11M379 108l25-2"/>
      <path d="M81 54Q85 79 102 80Q85 83 81 106Q78 83 60 80Q78 78 81 54Z" fill="#ffdb60" strokeWidth="4"/>
      <path d="M375 157Q379 175 391 177Q379 180 375 197Q372 180 358 177Q372 175 375 157Z" fill={paper} strokeWidth="4"/>
      <path d="M348 200Q350 212 360 214Q350 216 348 228Q345 216 336 214Q345 212 348 200Z" fill="#ffdb60" strokeWidth="3"/>
      <circle cx="141" cy="222" r="4" fill={ink} stroke="none"/>
      <circle cx="394" cy="146" r="4" fill={ink} stroke="none"/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="227" cy="238" rx="105" ry="9" stroke="none" fill="#6353a3" opacity=".26"/>
      <g transform="translate(217 134) rotate(-10)">
        <rect x="-96" y="-88" width="192" height="193" rx="16" fill="#8c70ea"/>
        <rect x="-96" y="-94" width="192" height="188" rx="16" fill={paper}/>
        {[-64,-32,0,32,64].map(x => <g key={x}>
          <circle cx={x} cy="-72" r="8" fill="#aea7e3" strokeWidth="4"/>
          <rect x={x-6} y="-110" width="12" height="39" rx="6" fill="#79d9fd" strokeWidth="4.5"/>
        </g>)}
        <path d="M-93-51H93M-93-21H93M-93 9H93M-93 39H93M-93 69H93" stroke="#dbe5ff" strokeWidth="3"/>
        <g transform="translate(-9 8) rotate(6)">
          <path d="M-18-3Q-20 11-27 22Q-41 47 0 46Q39 48 28 23Q22 11 19-3Z" fill="#ffe3aa"/>
          <path d="M-17 6L-19 14Q-4 18 20 14L16 6Z" fill="#ecab5e" stroke="none"/>
          <path d="M-57 0C-59-23-29-56 0-54C29-57 62-18 56 0Q54 15 0 9Q-56 15-57 0Z" fill="#ff6a60"/>
          <path d="M-46 0Q-51-11-36-21Q-23-25-26-12Q-34 0-46 0ZM-8-40Q4-50 13-39Q18-27 2-26Q-16-26-8-40ZM25-17Q32-29 43-12Q48 2 35-2Q24-6 25-17Z" fill={paper} stroke="none"/>
          <path d="M-15 23v2M15 23v2" strokeWidth="7"/>
          <path d="M-6 31Q0 37 6 31" strokeWidth="4"/>
          <path d="M-44 42l-9-9M-37 36l-2-11M36 37l5-12" stroke="#40b285" strokeWidth="5"/>
        </g>
        <path d="M-64 70Q-29 59 18 68T65 63" strokeWidth="8"/>
      </g>
      <g transform="translate(291 185) rotate(31)">
        <path d="M-25-50V-171Q-25-184-13-184H13Q25-184 25-171V-50L3 0Q0 4-3 0Z" fill="#ffc83f"/>
        <path d="M10-134V-48L22-52V-134Z" fill="#eb8634" stroke="none"/>
        <path d="M-12-131V-55" stroke="#fff3a8" strokeWidth="8"/>
        <path d="M-25-51Q-12-61 0-48Q12-61 25-51L4-1Q0 6-4-1Z" fill="#ffe0ae" strokeWidth="5"/>
        <path d="M-8-17Q0-22 8-17L2-2H-2Z" fill={ink}/>
        <path d="M-25-149V-170Q-25-184-13-184H13Q25-184 25-170V-149Z" fill="#ff86ae"/>
        <path d="M-13-164v-3Q-13-173-7-173" stroke={paper} strokeWidth="6"/>
        <rect x="-27" y="-153" width="54" height="19" rx="4" fill="#9de9f5" strokeWidth="5"/>
        <path d="M-13-148v9M-4-148v9" stroke={paper} strokeWidth="5"/>
      </g>
    </g>
  </>;
}
