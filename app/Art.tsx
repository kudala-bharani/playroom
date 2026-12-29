import { CurlingArt } from "./CurlingArt";
import { BankArt } from "./BankArt";
import { ConquestArt } from "./ConquestArt";
import { AuctionArt } from "./AuctionArt";
import { SprintArt } from "./SprintArt";
import { EchoArt } from "./EchoArt";
import { TriviaArt } from "./TriviaArt";
import { SketchArt } from "./SketchArt";
import { SignalArt } from "./SignalArt";
import { SyncArt } from "./SyncArt";
import { MoreArt } from "./MoreArt";
import { VaultArt, TrailsArt } from "./WordArt";
import { SnakeArt, SudokuArt } from "./ArcadeArt";
import { MancalaArt, MemoryArt } from "./PocketArt";
import { BoxesArt, ChessArt } from "./ClassicArt";
import type { GameId } from "../lib/local";

// Each drawing is original vector artwork. The foreground group can move
// independently on hover without scaling the backdrop or the surrounding ink.
const ink = "#201f2f";

export function Spark({ x, y, s = 1, angle = 0, color = "#fffdf6" }: {
  x: number; y: number; s?: number; angle?: number; color?: string;
}) {
  return (
    <path transform={`translate(${x} ${y}) rotate(${angle}) scale(${s})`}
      d="M0-20C2-8 6-3 16 0C6 2 2 7 0 20C-2 7-6 3-16 0C-6-3-2-8 0-20Z"
      fill={color} stroke={ink} strokeWidth="3.5" strokeLinejoin="round" />
  );
}

export function TitleArt() {
  return <>
    <svg viewBox="0 0 56 55" className="flourish left" fill="none" aria-hidden>
      <g stroke="#ff6959" strokeWidth="7" strokeLinecap="round">
        <path d="M33 34Q19 33 8 34M36 22 15 10M36 45 24 51" />
      </g>
    </svg>
    <svg viewBox="0 0 72 68" className="flourish right" fill="none" aria-hidden>
      <Spark x={28} y={29} s={1.24} angle={10} color="#ffda52" />
      <Spark x={54} y={50} s={.58} angle={10} color="#ffda52" />
    </svg>
  </>;
}

function X({x,y,angle}:{x:number;y:number;angle:number}) {
  const cross = "M-20-20L20 20M20-20L-20 20";
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(.88)`} strokeLinecap="round" fill="none">
      <path d={cross} stroke={ink} strokeWidth="27" transform="translate(1 5)" />
      <path d={cross} stroke="#d53c45" strokeWidth="19" transform="translate(1 4)" />
      <path d={cross} stroke={ink} strokeWidth="26" />
      <path d={cross} stroke="#ff6254" strokeWidth="18" />
      <path d="M-24-20Q-23-26-18-24L-13-19M12-17L17-22" stroke="#ffb799" strokeWidth="4" />
    </g>
  );
}

function O({x,y}:{x:number;y:number}) {
  const ring = "M0-31a31 31 0 1 0 .001 0ZM0-13a13 13 0 1 0 .001 0Z";
  return (
    <g transform={`translate(${x} ${y}) scale(.86)`} fillRule="evenodd" stroke={ink} strokeWidth="4">
      <path d={ring} fill="#c9bff8" transform="translate(1 6)" />
      <path d={ring} fill="#fffdf4" />
      <path d="M-23-7Q-19-21-6-23" fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}

function TicArt() {
  return (
    <>
      <g className="doodles" fill="none" stroke={ink} strokeWidth="4.2" strokeLinecap="round">
        <Spark x={81} y={80} s={1.02} angle={-10} color="#ffe05c" />
        <Spark x={99} y={53} s={.44} angle={-10} />
        <Spark x={394} y={188} s={.85} angle={12} color="#ffe05c" />
        <Spark x={418} y={163} s={.43} angle={12} />
        <path d="M105 171 83 173M110 184 98 193M368 71 384 60M371 84 396 82" />
        <circle cx="70" cy="139" r="3.5" fill={ink} stroke="none" />
        <circle cx="420" cy="107" r="4" fill="#fffdf6" stroke="none" />
        <circle cx="131" cy="224" r="5" fill="#fffdf6" stroke="none" />
      </g>
      <g className="main-toy">
        <g transform="translate(240 134) rotate(-9) scale(.96)">
          <path d="M-42-104Q-38 5-42 105M42-105Q39 23 42 105M-121-38Q25-41 120-38M-120 39Q-6 37 122 39"
            fill="none" stroke={ink} strokeWidth="10.5" strokeLinecap="round"/>
          <X x={-83} y={-81} angle={-4} />
          <O x={83} y={-81} />
          <O x={0} y={-3} />
          <X x={-83} y={78} angle={6}/>
          <X x={84} y={78} angle={-4}/>
        </g>
      </g>
    </>
  );
}

function Counter({x,y,value}:{x:number;y:number;value:number}) {
  if (!value) return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="12.6" fill="#222643"/>
      <path d="M-9.6 3.2a9.72 9.72 0 0 1 19.2 0 10.1 10.1 0 0 1-19.2 0Z" fill="#fff8df" />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y})`} strokeLinecap="round">
      <circle r="11.8" fill={value === 1 ? "#d33c45" : "#f6a51b"} stroke={ink} strokeWidth="2.7" />
      <circle r="9.9" cy="-.7" fill={value === 1 ? "#ff6552" : "#ffdc47"}/>
      <path d="M-7-2Q-6-6-2-7" stroke={value === 1 ? "#ffb399" : "#fff8b4"} strokeWidth="2.9" fill="none"/>
    </g>
  );
}

function FourArt() {
  // A playable, gravity-respecting position represented from the top down.
  const cells = ["0000000", "0000200", "0001100", "0022100", "0121120", "1221212"];
  return (
    <>
      <g className="doodles" fill="none" stroke={ink} strokeWidth="4.2" strokeLinecap="round">
        <Spark x={78} y={159} s={.93} angle={-14} />
        <Spark x={56} y={136} s={.44} angle={-14} />
        <Spark x={399} y={72} s={1.1} angle={10} />
        <Spark x={425} y={46} s={.44} angle={10} />
        <path d="M101 78 80 63M96 93 68 90M387 167 412 163M384 181 403 190" />
        <circle cx="397" cy="124" r="4" stroke="none" fill={ink}/>
        <circle cx="119" cy="42" r="4.5" stroke="none" fill="#fffdf6"/>
        <circle cx="74" cy="215" r="5" stroke="none" fill="#fffdf6"/>
      </g>
      <g className="main-toy">
        <g transform="translate(239,130) rotate(8) scale(.96)" stroke={ink} strokeWidth="4.4" strokeLinejoin="round">
          {[-109,109].map(x =>
            <g key={x} transform={`translate(${x} 0)`}>
              <path d="M-15 70H15V92L26 99L26 110H-27V99L-15 92Z" fill="#3153c9"/>
              <rect x="-26" y="97" width="52" height="12" rx="4" fill="#567efa"/>
            </g>
          )}
          <rect x="-119" y="-95" width="239" height="194" rx="18" fill="#284ac3" />
          <rect x="-115" y="-101" width="237" height="193" rx="17" fill="#568fff" />
          <path d="M-108-74V-82Q-108-94-96-94H103Q112-94 114-86" fill="none" stroke="#97c5ff" strokeLinecap="round" />
          <path d="M-107 77Q-105 85-96 85H103Q115 85 115 74V-74" fill="none" stroke="#3b6de4" strokeLinecap="round"/>
          <g stroke="none">
            {cells.flatMap((row, i)=>[...row].map((v,j)=>
              <Counter key={i*7+j} x={3.5+(j-3)*31.7} y={-79+30*i} value={+v} />
            ))}
          </g>
        </g>
      </g>
    </>
  );
}

function LudoArt() {
  const colors = ["#ff6856", "#47ce93", "#5d93ff", "#ffcf46"];
  return <>
    <g className="doodles" fill="none" stroke={ink} strokeWidth="4.2" strokeLinecap="round">
      <Spark x={95} y={74} s={.95} angle={-10} color="#ffe365"/>
      <Spark x={113} y={49} s={.42} angle={-10}/>
      <Spark x={392} y={195} s={.9} angle={11} color="#ffe365"/>
      <Spark x={418} y={170} s={.46} angle={11}/>
      <path d="M75 162 54 160M77 176 63 184M399 70 414 55M403 83 427 79"/>
      <circle cx="67" cy="111" r="4.5" fill="#fffdf6" stroke="none"/>
      <circle cx="161" cy="38" r="4" fill={ink} stroke="none"/>
      <circle cx="365" cy="220" r="4.5" fill="#fffdf6" stroke="none"/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
      <g transform="translate(234 133) rotate(-9) skewX(-4) scale(1 .86)">
        <rect x="-111" y="-100" width="222" height="221" rx="15" fill="#9e97c5"/>
        <rect x="-111" y="-111" width="222" height="221" rx="15" fill="#fffdf6"/>
        {colors.map((color, i) =>
          <g key={color} transform={`rotate(${90*i})`} strokeWidth="2.9">
            <rect x="-101" y="-101" width="80" height="80" rx="4" fill={color}/>
            <rect x="-88" y="-88" width="54" height="54" rx="10" fill="#fffdf6"/>
            {[-72,-50].flatMap(x => [-72,-50].map(y =>
              <circle key={x+":"+y} cx={x} cy={y} r="7.8" fill={color} strokeWidth="2.4"/>))}
            <path d="M-101-21H-21V21H-101Z" fill="#fffdf6"/>
            <path d="M-85-21H-69V-7H-21V7H-85Z" fill={color}/>
            <path d="M-101-7H-21M-101 7H-21M-85-21V21M-69-21V21M-53-21V21M-37-21V21" strokeWidth="2.3"/>
            <path d="M-21-21 0 0-21 21Z" fill={color}/>
          </g>
        )}
      </g>
      <g transform="translate(126 161) rotate(-12)">
        <path d="M-19 24Q-36 27-36 37V43C-36 62 36 62 36 43V37Q36 27 19 24Z" fill="#c93145"/>
        <ellipse cy="35" rx="36" ry="13" fill="#ff6856"/>
        <path d="M-13-10Q-10 8-27 29C-32 45 32 45 27 29Q10 6 13-10Z" fill="#ff6655"/>
        <path d="M8-5Q7 14 20 31Q17 34 1 35Q9 22 3-5Z" stroke="none" fill="#d93945"/>
        <circle cy="-29" r="28" fill="#ff6655"/>
        <path d="M22-34Q23-8-9-9Q19 2 22-34" stroke="none" fill="#d93945"/>
        <path d="M-17-33Q-15-43-6-45M-16 26-11 15" stroke="#ffc4a7" strokeWidth="6"/>
      </g>
      <g transform="translate(347 91) rotate(17)" fill="#fffdf6">
        <path d="M-34-30L-21-44Q-18-47-12-47H31Q42-47 42-36V9Q42 14 38 19L25 34-28 25Z" fill="#e9e1ff"/>
        <path d="M21-29 39-42Q42-39 42-33V9Q42 14 38 19L23 35Z" fill="#b5a8eb"/>
        <rect x="-37" y="-31" width="64" height="68" rx="11"/>
        <g fill={ink} stroke="none">
          {[[-21,-14],[11,-14],[-5,3],[-21,20],[11,20]].map(([x,y]) => <circle key={x+":"+y} cx={x} cy={y} r="5.8"/>)}
          <ellipse cx="-13" cy="-39" rx="4.4" ry="2.8"/><ellipse cx="3" cy="-39" rx="4.4" ry="2.8"/><ellipse cx="19" cy="-39" rx="4.4" ry="2.8"/>
          <ellipse cx="34.5" cy="-4" rx="3" ry="5.5"/>
        </g>
      </g>
    </g>
  </>;
}

export function GameArt({game}:{game: GameId}) {
  return (
    <span className={`game-art ${game}`}>
      <svg viewBox="0 0 480 270" fill="none" aria-hidden>
        {game==="tic" ? <TicArt /> : game==="four" ? <FourArt /> : game==="ludo" ? <LudoArt/> : game==="chess" ? <ChessArt/> :
          game==="boxes" ? <BoxesArt/> : game==="mancala" ? <MancalaArt/> :
          game==="memory" ? <MemoryArt/> : game==="snake" ? <SnakeArt/> :
          game==="sudoku" ? <SudokuArt/> : game==="vault" ? <VaultArt/> : game==="trails" ? <TrailsArt/> :
          game==="curling" ? <CurlingArt/> :
          game==="bank" ? <BankArt/> :
          game==="conquest" ? <ConquestArt/> :
          game==="auction" ? <AuctionArt/> :
          game==="sprint" ? <SprintArt/> :
          game==="echo" ? <EchoArt/> :
          game==="sketch" ? <SketchArt/> : game==="signal" ? <SignalArt/> :
          game==="sync" ? <SyncArt/> : game==="trivia" ? <TriviaArt/> : <MoreArt game={game}/>}
      </svg>
    </span>
  );
}
