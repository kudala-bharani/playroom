import { GardenMark, LineChip, LINE_PAPER } from "./LinesPieces";

const ink = "#201f2f";
const milk = "#fffdf6";

export function GardenArt() {
  const cards = [[171,145,-24,0],[244,123,0,3],[317,147,23,4]];
  return <>
    <ellipse cx="242" cy="240" rx="119" ry="11" fill="#619435" opacity=".35" stroke="none"/>
    {cards.map(([x,y,degrees,suit])=>
      <g key={suit} transform={`translate(${x} ${y}) rotate(${degrees})`}>
        <rect x="-57" y="-77" width="114" height="163" rx="17" fill="#cabce0"/>
        <rect x="-57" y="-86" width="114" height="162" rx="17" fill={milk}/>
        <rect x="-44" y="-73" width="88" height="135" rx="10" fill={LINE_PAPER[suit]} strokeWidth="3.5"/>
        <svg x="-40" y="-50" width="80" height="80"><GardenMark suit={suit}/></svg>
      </g>)}
    {[1,2,1].map((seat,i)=><svg key={i} x={130+68*i} y={153+Math.abs(i-1)*7} width="88" height="88">
      <LineChip seat={seat}/>
    </svg>)}
  </>;
}

export function CompassArt() {
  return <g transform="rotate(-8 243 136)">
    <circle cx="242" cy="142" r="103" transform="translate(0 7)" fill="#c48328"/>
    <circle cx="242" cy="142" r="103" fill="#ffc949"/>
    <circle cx="242" cy="142" r="85" fill={milk} strokeWidth="5"/>
    <path d="M242 142V59A83 83 0 0 1 325 142Z" fill="#75e0c1" stroke="none"/>
    {Array.from({length:36},(_,i)=>
      <path key={i} d={i%3===0?"M242 62v13":"M242 62v6"} transform={`rotate(${i*10} 242 142)`} strokeWidth={i%3===0 ? 5:3}/>)}
    <path d="M242 90Q294 90 294 142" stroke="#318873" strokeWidth="5"/>
    <path d="M242 142V29M242 142H364" strokeWidth="17"/>
    <path d="M242 142V29M242 142H364" strokeWidth="6.8" stroke="#ff6862"/>
    <circle cx="242" cy="142" r="16" fill="#ff705f"/>
    <circle cx="242" cy="142" r="5" stroke="none" fill={milk}/>
    <path d="M201 178Q217 197 244 197" stroke="#b4afdb" strokeWidth="8"/>
    <g transform="translate(137 82) rotate(-4)">
      <path d="M38 26Q53 5 45-15Q35-41 0-41Q-44-41-46-6Q-49 33-4 39L19 54L21 35Z" fill="#ae8bff"/>
      <path d="M-13-10C-11-25 15-24 14-9Q14-3 5 1Q0 3 0 8M0 22V23" strokeWidth="10"/>
    </g>
    <path d="M305 74Q320 87 324 101M332 169Q328 180 319 190" stroke="#fff5be" strokeWidth="6"/>
  </g>;
}

export function QuizArt() {
  return <>
    <ellipse cx="237" cy="235" rx="111" ry="10" fill="#6c4ab5" stroke="none" opacity=".3"/>
    <g transform="rotate(-7 229 134)">
      <path d="M139 166C106 151 107 100 143 88Q146 54 183 55C201 28 232 42 242 55Q279 30 305 68C347 69 361 108 348 132Q367 178 318 193Q290 232 244 211Q211 238 179 209Q143 211 139 166Z" fill="#ff96b6"/>
      <path d="M129 146Q145 160 163 153Q158 188 200 185Q215 209 244 191Q271 210 306 172Q336 166 350 141Q357 181 313 190Q281 226 244 206Q214 231 182 204Q146 206 143 163Q132 157 129 146Z" fill="#ed6298" stroke="none"/>
      <path d="M143 88Q155 83 166 88M182 56Q192 67 186 81M165 117Q152 99 167 88M242 55Q226 65 231 83Q232 100 208 100M241 56Q257 70 251 82M306 68Q285 68 283 89M348 132Q335 113 320 126M140 166Q150 169 156 164M183 209Q172 197 187 184M244 211Q251 204 246 195M318 193Q330 177 312 171" strokeWidth="6"/>
      <path d="M135 121Q135 104 146 102M201 64Q209 54 219 61M260 62Q275 53 283 62" stroke="#ffdcdf" strokeWidth="8"/>
      <path d="M192 130V139M278 130V139" strokeWidth="16"/>
      <path d="M214 151Q233 161 255 151Q252 175 235 175T214 151Z" fill={ink}/>
      <path d="M225 168Q236 158 244 168L235 173Z" stroke="none" fill="#ff7a71"/>
      <path d="M175 151h11M286 151h11" strokeWidth="12" stroke="#fc607e"/>
    </g>
    <g transform="translate(333 72) rotate(11)">
      <path d="M-3-52H35L13-13H37L-18 58L-5 9H-31Z" fill="#ffce34"/>
      <path d="M4-39H16M0-29L-9-7" strokeWidth="6" stroke="#fff7bd"/>
    </g>
    <path d="M117 155Q76 149 89 128Q96 117 105 128Q113 139 96 166" strokeWidth="5"/>
  </>;
}

function Tire({x,y,r}:{x:number;y:number;r:number}) {
  return <g transform={`translate(${x} ${y}) scale(${r})`} strokeWidth="6">
    <rect x="-34" y="-38" width="79" height="76" rx="34" fill="#383648"/>
    <ellipse cx="-6" rx="32" ry="38" fill="#565473"/>
    <ellipse cx="-6" rx="20" ry="24" fill={milk}/>
    <ellipse cx="-6" rx="8" ry="11" fill="#86c7ff" strokeWidth="5"/>
  </g>;
}

export function RallyArt() {
  return <>
    <ellipse cx="257" cy="230" rx="141" ry="12" fill="#b3782c" stroke="none" opacity=".35"/>
    <g transform="translate(133 116) rotate(-21)">
      <path d="M0-3V-78" strokeWidth="8"/>
      <path d="M0-77H92V-19H0Z" fill={milk}/>
      {Array.from({length:3},(_,i)=><g key={i}>
        {[0,1].map(j=><rect key={j} x={23*(j*2+(i%2))} y={-77+i*19} width="23" height="20" fill={ink} stroke="none"/>)}
      </g>)}
    </g>
    <g transform="rotate(-5 253 158)">
      <path d="M93 130H59M110 148H79M129 190H89" strokeWidth="6"/>
      <path d="M189 191H381Q381 226 348 226H317Z" fill={ink}/>
      <Tire x={169} y={187} r={.91}/>
      <Tire x={285} y={197} r={1}/>
      <path d="M115 174V143Q114 119 144 114L169 84Q183 63 213 63H267Q294 63 311 90L335 121Q377 125 387 156L392 186Q393 202 379 202H325C320 141 252 139 241 193L205 190Q203 149 170 147Q135 145 128 187Q114 187 115 174Z" fill="#ff5d4d"/>
      <path d="M137 124H202M136 133H159" stroke={milk} strokeWidth="6"/>
      <path d="M166 112L184 89Q191 80 207 80H225L245 119Z" fill="#8cdeff" strokeWidth="6"/>
      <path d="M246 79H272Q288 79 300 98L317 121L266 120Z" fill="#92dfff" strokeWidth="6"/>
      <path d="M198 87L186 105M215 87L202 106M273 87L265 101M283 91L275 106" stroke={milk} strokeWidth="5.5"/>
      <path d="M310 128L319 128Q348 130 353 156V196H344V154Q340 136 310 128ZM326 128H337Q367 135 370 157V197H361V155Q359 138 326 128" fill={milk} stroke="none"/>
      <path d="M221 147H203M200 184L235 186M118 169H128" strokeWidth="6"/>
      <rect x="321" y="178" width="73" height="19" rx="8" fill="#fff4cf" strokeWidth="6"/>
      <rect x="339" y="179" width="36" height="13" rx="5" fill="#373849" strokeWidth="4"/>
      <ellipse cx="320" cy="157" rx="13" ry="11" fill="#fff8ac" strokeWidth="5"/>
      <ellipse cx="378" cy="158" rx="9" ry="11" fill="#fff8ac" strokeWidth="5"/>
      <path d="M346 160H356" strokeWidth="6"/>
      <ellipse cx="243" cy="120" rx="18" ry="12" fill="#fb442e" strokeWidth="6"/>
      <circle cx="233" cy="161" r="21" fill={milk} strokeWidth="5"/>
      <path d="M226 157L234 151V172" strokeWidth="6"/>
    </g>
  </>;
}
