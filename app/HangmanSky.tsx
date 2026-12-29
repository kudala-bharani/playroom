// All six balloons have their own tether. A wrong letter takes away one
// tether and lowers the basket until the little pilot lands in the meadow.
const balloons = [
  { x:250, y:76, tilt:0, color:"#ff8275", shade:"#ec534c" },
  { x:180, y:107, tilt:-12, color:"#c2aaff", shade:"#9976ea" },
  { x:323, y:109, tilt:13, color:"#ffdc56", shade:"#f9a435" },
  { x:114, y:171, tilt:-24, color:"#ffac62", shade:"#f47e4c" },
  { x:386, y:169, tilt:24, color:"#79b4ff", shade:"#5687e8" },
  { x:251, y:170, tilt:3, color:"#71e9b8", shade:"#37c4a3" },
];
const popOrder = [4,3,2,1,0,5];

function Cloud({x,y,s=1}:{x:number;y:number;s?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${s})`} strokeWidth="3.8" fill="#fffefa">
    <path d="M-46 11C-67 11-67-16-49-19Q-44-35-26-31C-9-73 40-57 40-19C68-23 74 11 49 11Z"/>
    <path d="M-32 23H-8M6 23H16" fill="none"/>
  </g>;
}

function Balloon({n, missed, pop, centered}:{n:number;missed:boolean;pop:boolean;centered:boolean}) {
  const {x, y, color, shade, tilt}=balloons[n];
  const top=centered ? 110 : y;
  const to=x < 250 ? 181 : x>260 ? 319 : n===0 ? 233 : 267;
  const knotX=x - 72*Math.sin(tilt*Math.PI/180);
  const knotY=top + 72*Math.cos(tilt*Math.PI/180);
  return <g>
    {pop && <g className="hang-pop" strokeWidth="5.5">
      {[0,45,90,135,180,225,270,315].map(angle=>
        <path key={angle} transform={`translate(${x} ${y}) rotate(${angle})`} d="M0-45V-68"/>)}
      <path transform={`translate(${x} ${y})`} fill={color} d="M0-44Q7-8 40 0Q7 9 0 41Q-9 7-41 0Q-8-9 0-44Z"/>
    </g>}
    {!missed && <>
      <path d={`M${to} 354 Q${(knotX+to)/2+9} ${(knotY+354)/2} ${knotX} ${knotY}`} fill="none" strokeWidth="3.3"/>
      <g transform={`translate(${x} ${top}) rotate(${tilt})`}>
        <path fill={color} d="M0 53L-8 72Q0 75 8 72Z"/>
        <path fill={color} d="M0 60C-20 60-50 24-50-8C-50-42-28-61 0-61C28-61 50-42 50-8C50 24 20 60 0 60Z"/>
        <path fill={shade} stroke="none" d="M-36 23Q19 54 42-31C57 5 25 57 0 57Q-17 57-36 23Z"/>
        <path d="M-31-22Q-25-37-10-41" stroke="#fffefa" fill="none" strokeWidth="9"/>
        <circle cx="-34" cy="-6" r="4.7" stroke="none" fill="#fffefa"/>
      </g>
    </>}
  </g>;
}

function Pilot({solved,landed}:{solved:boolean;landed:boolean}) {
  return <g>
    <path d="M304 331Q336 296 370 306L354 316L369 330Q340 325 314 356Z" fill="#ff6d62"/>
    <path d="M306 334Q353 332 361 352L348 364L351 374Q324 372 309 351Z" fill="#f25450"/>
    <path d="M191 344Q215 307 249 309Q288 307 309 344V381H191Z" fill="#ffac58"/>
    <path d="M183 288Q159 263 177 229Q212 231 226 255L273 253Q290 229 324 229Q340 263 317 288Z" fill="#ffab59"/>
    <path d="M186 267Q181 262 184 242Q202 246 209 258M314 266Q319 258 316 242Q300 244 291 258" fill="#ff8b84" strokeWidth="3.3"/>
    <path d="M181 297C178 258 210 242 250 242C293 242 322 262 319 299C317 336 281 344 250 344C216 344 183 336 181 297Z" fill="#ffb56d"/>
    <path d="M205 322C206 293 231 294 250 290C271 294 294 294 295 322Q277 339 250 341Q222 341 205 322Z" fill="#fff0cb" stroke="none"/>
    <path d="M225 247L231 263M250 244V263M275 247L269 263" strokeWidth="7" stroke="#b45339"/>
    <g fill="#ff8373" stroke="none">
      <ellipse cx="204" cy="310" rx="9" ry="5"/><ellipse cx="296" cy="310" rx="9" ry="5"/>
    </g>
    <g fill="none" strokeWidth="4">
      <path d="M189 294L169 288M188 303L165 304M310 294L331 288M312 303L335 304"/>
      {solved ? <path d="M208 293Q216 281 225 293M275 293Q284 281 292 293"/> :
        landed ? <path d="M209 291Q217 300 225 291M275 291Q283 300 291 291"/> :
          <g fill="currentColor" stroke="none">
            <ellipse cx="219" cy="291" rx="6.5" ry="9"/><ellipse cx="281" cy="291" rx="6.5" ry="9"/>
            <circle cx="220" cy="287" r="2.5" fill="white"/><circle cx="282" cy="287" r="2.5" fill="white"/>
          </g>}
      <path d="M245 303Q250 301 255 303L250 307Z" fill="currentColor"/>
      <path d="M237 311Q244 320 250 309Q256 320 263 311"/>
    </g>
    <path d="M174 352H326L316 401Q314 412 305 412H195Q186 412 184 401Z" fill="#fca657"/>
    <path d="M181 366H320M184 382H319M187 397H313" stroke="#bb6636" strokeWidth="7"/>
    <path d="M206 363L211 410M294 363L289 410" stroke="#ba6835" strokeWidth="4.5"/>
    <rect x="166" y="339" width="168" height="23" rx="9" fill="#ffda65"/>
    <path d="M189 342C189 323 220 323 219 342V345Q218 353 204 353Q191 353 189 345ZM281 342C281 323 312 323 311 342V345Q309 353 296 353Q283 353 281 345Z" fill="#fff1ca"/>
    <circle cx="250" cy="382" r="21" fill="#fffefa" strokeWidth="4"/>
    <path fill="#ffcf43" strokeWidth="2.8" d="M250 369L254 377L263 378L257 384L258 393L250 389L242 393L243 384L237 378L246 377Z"/>
  </g>;
}

export function HangmanSky({misses,solved}:{misses:number;solved:boolean}) {
  const left=balloons.length-misses;
  const label = left === 0 ? "The kitten landed in the meadow." :
    "A kitten floating on "+left+(left===1?" balloon.":" balloons.");
  return <svg role="img" aria-label={label} viewBox="0 0 500 500" className="brain-frame hang-sky"
    fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
    <g fill="#ffdb5c" transform="translate(59 65)">
      {[0,45,90,135,180,225,270,315].map(a=><path key={a} transform={"rotate("+a+")"} d="M0-37V-43" strokeWidth="4"/>)}
      <circle r="26"/><path d="M-14-6Q-10-14-3-14" stroke="white" strokeWidth="5"/>
    </g>
    <Cloud x={462} y={75} s={.9}/><Cloud x={-7} y={194} s={1.15}/>
    <Cloud x={391} y={266} s={.76}/><Cloud x={66} y={322} s={.88}/>
    <path d="M34 260H66M414 137H457M432 147H478M384 363H436M80 387H137M54 400H117M394 374H411" strokeWidth="4" stroke="#5fb4de"/>
    <path d="M-10 445Q111 368 234 462Q376 373 510 435V520H-10Z" fill="#8ddba5"/>
    <path d="M-10 487Q101 432 281 468Q386 440 510 461V520H-10Z" fill="#bfe479"/>
    <path d="M56 453l-5-9M56 453l5-9M398 449l-6-11M398 449l7-11M452 485l-7-9M452 485l5-10M108 480l-5-9M108 480l7-11"
      strokeWidth="4" stroke="#307a61"/>
    <ellipse cx="250" cy="476" rx={left?47+misses*3:78} ry={left?6:10} stroke="none" fill="#81c26a"/>
    <g style={{transform:"translateY("+(left?misses*8:61)+"px)",transition:"transform .45s var(--ease)"}}>
      <g className={left ? "hang-float" : ""}>
        {balloons.map((_,i)=><Balloon key={i} n={i} missed={popOrder.indexOf(i)<misses}
          pop={popOrder[misses-1]===i} centered={left===1 && i===5}/>)}
        <Pilot solved={solved} landed={!left}/>
      </g>
    </g>
  </svg>;
}
