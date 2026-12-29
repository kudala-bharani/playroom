const ink = "#201f2f";
const cream = "#fffdf6";

const ivory = { face: cream, shade: "#c2b6ed", gleam: "#eee8ff", detail: ink, mane: "#c2b6ed" };
const violet = { face: "#49416d", shade: "#312b50", gleam: "#a79add", detail: "#eee7ff", mane: "#72659e" };
type Finish = typeof ivory;

function Plinth({ finish, small }: { finish: Finish; small: boolean }) {
  return (
    <g transform={small ? "translate(7 0) scale(.86 1)" : undefined}>
      <path d="M23 77H77Q84 77 85 89Q85 92 81 92H19Q15 92 15 89Q16 77 23 77Z" />
      <path d="M76 79Q82 79 83 90H59Q66 86 66 79Z" stroke="none" fill={finish.shade} />
      <path d="M23 82H39" stroke={finish.gleam} strokeWidth="3" />
    </g>
  );
}

function Stem({ finish }: { finish: Finish }) {
  return (
    <>
      <path d="M38 49Q38 67 24 77H76Q62 67 62 49Z" />
      <path d="M50 54H60Q60 68 71 75H56Q59 67 50 54Z" fill={finish.shade} stroke="none" />
      <rect x="28" y="46" width="44" height="10" rx="5" />
      <path d="M56 48H67Q73 51 67 54H55Q59 51 56 48" fill={finish.shade} stroke="none" />
    </>
  );
}

function Crown({ finish, king }: { finish: Finish; king: boolean }) {
  return (
    <>
      {king ? (
        <>
          <path d="M44 30V21H35V12H44V5H56V12H65V21H56V30Z" />
          <path d="M31 48C17 37 18 21 31 22Q39 22 50 29Q61 22 69 22C82 21 83 37 69 48Z" />
          <path d="M69 24Q74 37 56 46H68Q85 28 69 24" fill={finish.shade} stroke="none" />
          <path d="M50 29V40" fill="none" />
          <path d="M27 33Q25 27 33 27" stroke={finish.gleam} strokeWidth="3.5" fill="none" />
        </>
      ) : (
        <>
          <path d="M29 48 13 23 34 35 30 15 44 31 50 10 56 31 70 15 66 35 87 23 71 48Z" />
          <path d="M62 46Q72 38 79 31L70 46Z" stroke="none" fill={finish.shade} />
          <path d="M32 41H43" stroke={finish.gleam} strokeWidth="3" />
          {[[13, 23], [30, 15], [50, 10], [70, 15], [87, 23]].map(([x, y]) =>
            <circle key={x} cx={x} cy={y} r="5.4" strokeWidth="3.8" />)}
        </>
      )}
      <Stem finish={finish} />
    </>
  );
}

function Rook({ finish }: { finish: Finish }) {
  return (
    <>
      <path d="M30 40H70L67 65 77 77H23L33 65Z" />
      <path d="M56 43H67L65 66 72 75H57Q62 71 59 63Z" stroke="none" fill={finish.shade} />
      <path d="M18 15H32V26H43V15H57V26H68V15H82V39L70 46H30L18 39Z" />
      <path d="M72 17H80V38L69 44H58L71 35Z" stroke="none" fill={finish.shade} />
      <path d="M24 20V33H44" stroke={finish.gleam} strokeWidth="3.5" fill="none" />
      <path d="M45 65V57A5 5 0 0 1 55 57V65Z" fill={finish.detail} stroke="none" />
    </>
  );
}

function Bishop({ finish }: { finish: Finish }) {
  return (
    <>
      <circle cx="50" cy="11" r="6.5" />
      <path d="M34 50Q20 35 50 15Q80 35 66 50Z" />
      <path d="M56 22Q70 39 51 46H65Q74 35 56 22Z" fill={finish.shade} stroke="none" />
      <path d="M64 27 51 39" stroke={finish.detail} strokeWidth="5.4" />
      <path d="M37 37Q38 32 44 28" stroke={finish.gleam} strokeWidth="3.3" fill="none" />
      <Stem finish={finish} />
    </>
  );
}

function Knight({ finish }: { finish: Finish }) {
  return (
    <>
      <path d="M40 21C61 11 81 26 85 46L77 43Q85 50 87 64L79 60 83 77H50Z"
        fill={finish.mane} />
      <path d="M24 77C25 66 37 61 41 51L31 54 24 61Q20 64 16 60L11 55Q7 51 12 45L29 24 28 10Q38 11 45 19L55 14 54 24C69 33 67 56 75 77Z" />
      <path d="M54 26C65 35 67 64 72 75H52Q70 59 54 26Z" fill={finish.shade} stroke="none" />
      <path d="M41 51Q46 47 46 42" fill="none" />
      <path d="M41 25Q49 26 51 33" stroke={finish.gleam} strokeWidth="3.7" fill="none" />
      <path d="M30.4 13 37 19 31 21Z" fill={finish.shade} stroke="none" />
      <path d="M45 55Q50 52 50 45" stroke={finish.shade} strokeWidth="3.1" fill="none" />
      <g fill={finish.detail} stroke="none">
        <circle cx="34" cy="33" r="3.8" />
        <ellipse cx="18" cy="50" rx="2.3" ry="2.8" transform="rotate(32 18 50)" />
      </g>
    </>
  );
}

function Pawn({ finish }: { finish: Finish }) {
  return (
    <>
      <path d="M40 45Q40 64 27 77H73Q60 64 60 45Z" />
      <path d="M49 52H58Q59 66 68 75H54Q58 66 49 52" fill={finish.shade} stroke="none" />
      <circle cx="50" cy="35" r="18.5" />
      <path d="M61 23Q66 44 41 49A16.3 16.3 0 0 0 61 23" fill={finish.shade} stroke="none" />
      <path d="M38 33Q39 25 48 23" stroke={finish.gleam} strokeWidth="4" fill="none" />
    </>
  );
}

function Figure({ piece, large = false }: { piece: string; large?: boolean }) {
  const kind = piece.toUpperCase();
  const finish = kind === piece ? ivory : violet;
  return (
    <g fill={finish.face} stroke={ink} strokeWidth={large ? 2.75 : 4.4}
      strokeLinecap="round" strokeLinejoin="round">
      {(kind === "K" || kind === "Q") && <Crown finish={finish} king={kind === "K"} />}
      {kind === "R" && <Rook finish={finish} />}
      {kind === "B" && <Bishop finish={finish} />}
      {kind === "N" && <Knight finish={finish} />}
      {kind === "P" && <Pawn finish={finish} />}
      <Plinth finish={finish} small={kind === "P"} />
    </g>
  );
}

export function ChessPiece({ piece }: { piece: string }) {
  if (!/^[kqrbnp]$/i.test(piece)) return null;
  return (
    <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <Figure piece={piece} />
    </svg>
  );
}

function Spark({ x, y, angle, small = false }: { x: number; y: number; angle: number; small?: boolean }) {
  return (
    <path transform={`translate(${x} ${y}) rotate(${angle}) scale(${small ? .46 : 1})`}
      d="M0-20C2-8 6-3 16 0C6 2 2 7 0 20C-2 7-6 3-16 0C-6-3-2-8 0-20Z"
      fill={small ? cream : "#ffe365"} stroke={ink} strokeWidth="3.5" strokeLinejoin="round" />
  );
}

// Perspective lines converge towards the back edge of the little board.
function checkPoint(column: number, row: number) {
  return `${240 + (column - 3) * (35 + row * 3.1)},${143 + 21.8 * row}`;
}

export function ChessArt() {
  return (
    <>
      <g className="doodles" stroke={ink} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <Spark x={84} y={82} angle={-12} />
        <Spark x={105} y={55} angle={-12} small />
        <Spark x={401} y={136} angle={13} />
        <Spark x={420} y={110} angle={13} small />
        <path d="M104 150 81 145M103 163 87 169M374 64 387 47M382 78 404 73" />
        <circle cx="125" cy="33" r="4" fill={ink} stroke="none" />
        <circle cx="63" cy="130" r="4.5" fill={cream} stroke="none" />
        <circle cx="415" cy="209" r="5" fill={cream} stroke="none" />
      </g>
      <g className="main-toy" stroke={ink} strokeWidth="4.5" strokeLinejoin="round">
        <g transform="rotate(-5 240 180)">
          <path d="M96 207V218Q96 227 107 227H373Q384 227 384 218V207Z" fill="#478e8b" />
          <path d="M126 139Q128 134 135 134H345Q352 134 354 139L383 204Q388 215 375 215H105Q92 215 97 204Z"
            fill={cream} />
          <g stroke="#32746f" strokeWidth="1.7">
            {[0, 1, 2].flatMap(row => [0, 1, 2, 3, 4, 5].map(col =>
              <polygon key={row * 6 + col} fill={(col + row) % 2 === 0 ? "#67b8ac" : "#fff1ce"}
                points={[checkPoint(col, row), checkPoint(col + 1, row), checkPoint(col + 1, row + 1),
                  checkPoint(col, row + 1)].join(" ")} />))}
          </g>
          <ellipse cx="306" cy="173" rx="59" ry="10" stroke="none" fill={ink} opacity=".24" />
          <ellipse cx="192" cy="182" rx="67" ry="11" stroke="none" fill={ink} opacity=".24" />
          <g transform="translate(306 173) rotate(8) scale(1.49) translate(-50 -92)">
            <Figure piece="r" large />
          </g>
          <g transform="translate(192 182) scale(1.82) translate(-50 -92)">
            <Figure piece="N" large />
          </g>
        </g>
      </g>
    </>
  );
}

function Pencil() {
  return (
    <g transform="translate(68 72) rotate(-49) scale(1.16 1)" stroke={ink} strokeWidth="4.4" strokeLinejoin="round">
      <path d="M0 0 33-18H146V18H33Z" fill="#ffdaaa" />
      <path d="M0 0 14-7Q12 0 14 7Z" fill={ink} />
      <path d="M33-18H130V18H33L38 7 33 0 38-7Z" fill="#ffcf46" />
      <path d="M40 8H124V16H36Z" fill="#ed8f23" stroke="none" />
      <path d="M47-10H108" fill="none" stroke="#fff6bd" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M134-18H154Q165-18 165-7V7Q165 18 154 18H134Z" fill="#ff6d64" />
      <path d="M141-11H154" stroke="#ffbab0" strokeLinecap="round" strokeWidth="4" />
      <rect x="119" y="-19" width="20" height="38" rx="3" fill="#c7c1eb" />
      <path d="M126-11V1" fill="none" stroke={cream} strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

function Claim({ x, y, red }: { x: number; y: number; red: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="48" height="48" fill={red ? "#ff6a55" : "#578cff"} stroke={ink} strokeWidth="5.5" />
      <path d="M7 17V8H25" stroke="#fff" strokeOpacity=".43" strokeLinecap="round" strokeWidth="3.5" fill="none" />
      <g transform="translate(24 24)" stroke={ink} strokeWidth="5.8" fill="none" strokeLinecap="round">
        {red ? <path d="M-8-8 8 8M8-8-8 8" /> : <circle r="10" />}
      </g>
    </g>
  );
}

export function BoxesArt() {
  return (
    <>
      <g className="doodles" stroke={ink} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <Spark x={65} y={73} angle={-11} />
        <Spark x={84} y={47} angle={-11} small />
        <Spark x={391} y={189} angle={11} />
        <Spark x={414} y={165} angle={11} small />
        <path d="M87 171 63 169M91 185 74 194M406 107 425 96M409 120 432 121" />
        <circle cx="56" cy="127" r="4.5" fill={cream} stroke="none" />
        <circle cx="130" cy="35" r="4" fill={ink} stroke="none" />
        <circle cx="365" cy="222" r="4.5" fill={cream} stroke="none" />
      </g>
      <g className="main-toy" stroke={ink} strokeWidth="4.5" strokeLinejoin="round">
        <g transform="translate(222 133) rotate(-8) scale(.95)">
          <rect x="-118" y="-87" width="238" height="188" rx="18" fill="#aaa1dd" />
          <rect x="-119" y="-95" width="238" height="188" rx="18" fill={cream} />
          <Claim x={-96} y={-72} red />
          <Claim x={-48} y={-72} red={false} />
          <Claim x={-48} y={-24} red={false} />
          <Claim x={0} y={-24} red />
          <Claim x={-96} y={24} red />
          <path d="M0-72H48M96-72V-24H48M0 24V72H68M48 24H96" fill="none" strokeWidth="5.5" />
          {[-72, -24, 24, 72].flatMap(y => [-96, -48, 0, 48, 96].map(x =>
            <circle key={x + "," + y} cx={x} cy={y} r="6.7" stroke="none" fill={ink} />))}
          <Pencil />
        </g>
      </g>
    </>
  );
}
