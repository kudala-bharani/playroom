const ink = "#201f2f";
const ivory = "#fffdf6";

function Twinkles({ x, y, tilt, color = ivory }: {
  x: number; y: number; tilt: number; color?: string;
}) {
  const star = "M0-20C2-8 6-3 16 0C6 2 2 7 0 20C-2 7-6 3-16 0C-6-3-2-8 0-20Z";
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`} strokeWidth="3.5" strokeLinejoin="round">
      <path d={star} fill={color} />
      <path d={star} fill={ivory} transform="translate(17 -27) scale(.46)" />
    </g>
  );
}

// Hand-lettered so the little tiles still read before fonts have loaded.
const letters = {
  A: "M-11 14 0-14 11 14M-7 5H7",
  E: "M9-14H-9V14H10M-9 0H6",
  G: "M9-11C-2-20-13-10-12 1C-12 13-1 18 10 11V2H2",
  I: "M-6-14H6M0-14V14M-6 14H6",
  K: "M-10-14V14M10-14-10 4M-3-2 11 14",
  L: "M-8-14V14H10",
  O: "M0-14C-15-14-15 14 0 14S15-14 0-14Z",
  P: "M-9 14V-14H2C15-14 15 3 2 3H-9",
  R: "M-9 14V-14H2C14-14 14 2 2 2H-9M0 2 11 14",
  S: "M9-11C0-19-15-11-8-3C-4 1 11-1 10 8C9 16-4 16-10 11",
  T: "M-11-14H11M0-14V14",
  W: "M-15-14-9 14 0-4 9 14 15-14",
  Y: "M-11-14 0 1 11-14M0 1V14",
};

function Safe() {
  return (
    <g transform="translate(225 119) rotate(-7)">
      <path d="M-105-54Q-105-81-78-81H75Q90-81 103-71L117-59Q127-51 127-32V62
        Q127 89 100 89H-66Q-78 89-88 79L-99 67Q-105 60-105 45Z" fill="#2399a0" />
      <path d="M82-77 100-70 118-54 99-48Z" stroke="none" fill="#4ccdba" />
      <path d="M115-29V39" stroke="#19777e" strokeWidth="5.5" />
      <rect x="-111" y="-81" width="216" height="158" rx="26" fill="#55dbbd" />
      <path d="M-103-48V-55Q-103-73-85-73H-22M-8-73H11" stroke="#caffed" strokeWidth="6" />
      <rect x="-93" y="-63" width="180" height="123" rx="15" fill="#257a86" />
      <rect x="-93" y="-63" width="175" height="117" rx="15" fill="#99f0d3" strokeWidth="4.1" />
      {[-35, 25].map(y => (
        <g key={y} transform={`translate(-93 ${y})`} strokeWidth="4.1">
          <rect x="-10" y="-17" width="21" height="34" rx="7" fill="#a5b3de" />
          <path d="M-3-10V5" stroke={ivory} />
        </g>
      ))}
      <path d="M59-24V17" strokeWidth="21" />
      <path d="M59-24V17" stroke="#a5b3de" strokeWidth="12" />
      <path d="M57-23V3" stroke={ivory} strokeWidth="4" />
      <g transform="translate(-15 -5)">
        <circle cx="2" cy="5" r="49" fill="#e38b29" />
        <circle r="49" fill="#ffda4c" />
        <path d="M-41-10Q-35-35-13-40" stroke="#fff5af" strokeWidth="6" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} transform={`rotate(${30 * i})`} d="M0-42V-36" strokeWidth="4.5" />
        ))}
        <circle r="29" fill={ivory} />
        <path d="M-5 0A10 10 0 1 1 5 0L9 16H-9Z" fill={ink} strokeWidth="2.5" />
      </g>
    </g>
  );
}

function Block({ letter, x, y, tilt, face, edge }: {
  letter: "K" | "E" | "Y"; x: number; y: number; tilt: number; face: string; edge: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <rect x="-35" y="-28" width="70" height="70" rx="13" fill={edge} />
      <rect x="-35" y="-35" width="70" height="70" rx="13" fill={face} />
      <path d="M-27-14V-21Q-27-27-21-27H-11" stroke="white" strokeOpacity=".75" />
      <path d={letters[letter]} transform="scale(1.29)" strokeWidth="8.2" />
    </g>
  );
}

export function VaultArt() {
  return (
    <>
      <g className="doodles" stroke={ink} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <Twinkles x={65} y={83} tilt={-11} />
        <Twinkles x={400} y={173} tilt={11} />
        <path d="M101 169 79 168M105 183 90 194M371 69 387 52M379 81 404 78" />
        <circle cx="67" cy="130" r="4" stroke="none" fill={ink} />
        <circle cx="114" cy="222" r="5" stroke="none" fill={ivory} />
        <circle cx="426" cy="112" r="4.5" stroke="none" fill={ivory} />
      </g>
      <g className="main-toy" fill="none" stroke={ink} strokeWidth="4.9" strokeLinecap="round" strokeLinejoin="round">
        <Safe />
        <Block letter="K" x={163} y={191} tilt={-13} face="#ff7364" edge="#cf3850" />
        <Block letter="Y" x={321} y={184} tilt={13} face="#ffd953" edge="#e4882d" />
        <Block letter="E" x={242} y={201} tilt={4} face={ivory} edge="#aaa2d7" />
      </g>
    </>
  );
}

const board = [
  ["G", "L", "O", "W"],
  ["P", "I", "A", "Y"],
  ["S", "T", "A", "R"],
] as const;

function LetterBoard() {
  const trail = "M-96 0-32-62 32 0H96";
  return (
    <>
      <rect x="-138" y="-94" width="276" height="204" rx="21" fill="#6959c3" />
      <rect x="-138" y="-102" width="276" height="204" rx="21" fill={ivory} />
      <path d="M-64-94V94M0-94V94M64-94V94M-130-31H130M-130 31H130" stroke="#c3bed5" strokeWidth="3" />
      <path d={trail} stroke="#ff9c3b" strokeWidth="48" />
      <path d={trail} stroke="#ffe45b" strokeWidth="42" />
      {board.flatMap((row, i) => row.map((letter, j) => (
        <path key={i * 4 + j} d={letters[letter]} transform={`translate(${64 * j - 96} ${62 * i - 62})`} strokeWidth="7.7" />
      )))}
    </>
  );
}

function Magnifier() {
  return (
    <g transform="translate(111 -6)">
      <g transform="rotate(40)">
        <rect x="45" y="-11" width="38" height="22" fill="#b8b3e9" />
        <rect x="69" y="-18" width="64" height="36" rx="15" fill="#ff6759" />
        <path d="M81 7H118Q128 7 130-2Q132 15 118 15H81Z" fill="#d9394a" stroke="none" />
        <rect x="64" y="-19" width="17" height="38" rx="5.5" fill="#ffd644" />
        <path d="M90-9H115" stroke="#ffc9b6" strokeWidth="5.5" />
      </g>
      <circle r="57" cy="4" fill="#2185b0" />
      <circle r="57" fill="#53dec6" />
      <circle r="43" fill="#cef4ff" stroke="none" />
      <path d="M-34-26.5H3A30.5 30.5 0 0 1 3 34.5H-26A43 43 0 0 1-34-26.5Z" fill="#ff9c3b" stroke="none" />
      <path d="M-36-23.5H3A27.5 27.5 0 0 1 3 31.5H-29.5A43 43 0 0 1-36-23.5Z" fill="#ffe45b" stroke="none" />
      <path d={letters.Y} transform="translate(-2 4) scale(1.55)" strokeWidth="8.2" />
      <circle r="43" />
      <path d="M-31-14Q-25-28-10-32M24 23 28 18" stroke="white" strokeWidth="7" />
      <path d="M-41-28Q-33-41-17-46" stroke="#c5fff0" strokeWidth="5.3" />
    </g>
  );
}

export function TrailsArt() {
  return (
    <>
      <g className="doodles" stroke={ink} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <Twinkles x={45} y={154} tilt={-11} color="#ffe15b" />
        <Twinkles x={395} y={73} tilt={11} color="#ffe15b" />
        <path d="M63 61 44 46M58 75 34 73M397 144 415 138M398 156 425 160" />
        <circle cx="107" cy="232" r="5" stroke="none" fill={ivory} />
        <circle cx="338" cy="30" r="4" stroke="none" fill={ink} />
        <circle cx="427" cy="105" r="4.5" stroke="none" fill={ivory} />
      </g>
      <g className="main-toy" fill="none" stroke={ink} strokeWidth="4.9" strokeLinecap="round" strokeLinejoin="round">
        <g transform="translate(213 129) rotate(6)">
          <LetterBoard />
          <Magnifier />
        </g>
      </g>
    </>
  );
}
