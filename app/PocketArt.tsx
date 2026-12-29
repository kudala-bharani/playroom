const ink = "#201f2f";
const cream = "#fffdf6";

function Spark({ x, y, size = 1, angle = 0, fill = cream }: {
  x: number; y: number; size?: number; angle?: number; fill?: string;
}) {
  return (
    <path transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}
      d="M0-20C2-8 6-3 16 0C6 2 2 7 0 20C-2 7-6 3-16 0C-6-3-2-8 0-20Z"
      fill={fill} stroke={ink} strokeWidth="3.5" strokeLinejoin="round" />
  );
}

function Smile({ y, size = 1, mood, blush = "#ff8992" }: {
  y: number; size?: number; mood?: "wink" | "grin" | "happy"; blush?: string;
}) {
  return (
    <g transform={`translate(50 ${y}) scale(${size})`} stroke="none" fill={ink}>
      {[-1, 1].map(side => (
        <g key={side} transform={`translate(${14 * side} 0)`}>
          <ellipse cx={side * 5} cy="5.6" rx="5.5" ry="3.1" fill={blush} />
          {mood === "happy" || (mood === "wink" && side === 1) ?
            <path d="M-4 1Q0-6 4 1" stroke={ink} strokeWidth="3.9" fill="none" /> :
            <>
              <ellipse rx="3.8" ry="5" />
              <circle cx="-1" cy="-1.7" r="1.4" fill="white" />
            </>}
        </g>
      ))}
      {mood === "grin" ?
        <>
          <path d="M-7 3Q0 4 7 3C7 16-7 16-7 3Z" stroke={ink} strokeWidth="2" />
          <path d="M-4 9Q0 5 4 9Q0 15-4 9" fill="#ff99a7" />
        </> :
        <path d="M-5 3Q0 10 5 3" stroke={ink} strokeWidth="3.8" fill="none" />}
    </g>
  );
}

function Strawberry() {
  return (
    <>
      <path d="M50 20C24 11 6 29 13 54C19 75 40 93 50 93C61 93 82 74 87 54C94 29 76 11 50 20Z"
        fill="#ff5d5c" />
      <path d="M78 25C92 51 65 81 41 87Q52 97 71 76C85 62 94 37 78 25Z" stroke="none" fill="#d93751" />
      <path d="M45 16 44 7 55 6 54 17Q64 10 77 15L68 22Q77 25 79 33Q66 36 56 28L50 37 44 28Q33 36 21 33Q24 25 32 22L23 15Q36 11 45 16Z"
        fill="#52d683" strokeWidth="3.9" />
      <path d="M23 44Q23 40 27 39" stroke="#ffb6a3" strokeWidth="5.3" />
      <path d="M76 40 75 44M29 64 31 67M42 71 43 75M59 71 58 75M71 64 69 67M50 81V84"
        stroke="#ffe27b" strokeWidth="3.6" />
      <Smile y={51} mood="grin" blush="#ffa59b" />
    </>
  );
}

function Donut() {
  const hole = "M38 41a12 11 0 1 0 24 0a12 11 0 1 0-24 0Z";
  return (
    <>
      <path d={`M7 52a43 39 0 1 0 86 0a43 39 0 1 0-86 0Z${hole}`} fillRule="evenodd" fill="#f6b563" />
      <path d="M14 68Q58 103 90 59C83 93 33 101 14 68Z" fill="#dc803f" stroke="none" />
      <path d={`M7 49C8 28 26 10 50 10C72 10 91 25 93 46Q95 59 86 57Q81 56 81 62Q81 75 72 70Q66 67 64 73C60 82 50 74 45 77C33 84 33 69 27 72Q16 76 15 63Q8 60 7 49Z${hole}`}
        fillRule="evenodd" strokeWidth="3.9" fill="#ff95c1" />
      <path d="M40 41C42 29 58 29 60 41Q50 34 40 41Z" fill="#d68c54" stroke="none" />
      <g strokeWidth="4.8">
        <path d="M18 42 22 35M55 17 61 20M78 40 83 44" stroke={cream} />
        <path d="M34 27 40 23M68 44 72 39" stroke="#36b891" />
        <path d="M28 43 33 47M68 25 74 29" stroke="#ffe474" />
      </g>
      <Smile y={60} size={.9} mood="wink" blush="#ff637d" />
    </>
  );
}

function Avocado() {
  return (
    <>
      <path d="M50 6Q69 6 74 29C76 39 87 46 87 63C87 105 13 105 13 63C13 46 24 39 26 29Q31 6 50 6Z"
        fill="#46b779" />
      <path d="M50 13Q65 13 68 32C71 44 80 50 80 62C80 96 20 96 20 62C20 50 29 44 32 32Q35 13 50 13Z"
        fill="#d0ef76" stroke="none" />
      <path d="M40 25Q42 20 48 20" stroke="#faffc8" />
      <circle cx="50" cy="67" r="16" fill="#c87943" strokeWidth="3.7" />
      <path d="M56 54Q67 71 43 79A14 14 0 0 0 56 54Z" stroke="none" fill="#914839" />
      <path d="M41 65Q42 60 47 59" stroke="#ffbe7e" strokeWidth="3.8" />
      <Smile y={37} size={.83} />
    </>
  );
}

function Pizza() {
  return (
    <g transform="rotate(9 50 50)">
      <path d="M12 30 45 89Q50 97 55 89L72 59Q76 68 81 61L81 43 88 30Q50 2 12 30Z" fill="#ffd552" />
      <path d="M12 34Q7 35 7 26Q7 20 12 18Q50-5 88 18Q93 20 93 26Q93 35 88 34Q50 12 12 34Z" fill="#ec9146" />
      <path d="M16 23Q26 17 39 15" stroke="#ffc880" />
      <g fill="#ff594f" stroke="#df3c45" strokeWidth="2">
        <circle cx="50" cy="32" r="7" />
        <circle cx="27" cy="36" r="5" />
        <circle cx="73" cy="36" r="5" />
        <circle cx="50" cy="69" r="7.5" />
      </g>
      <Smile y={47} size={.86} mood="wink" />
    </g>
  );
}

function Grapes() {
  return (
    <>
      <path d="M46 29Q45 7 65 7" strokeWidth="5.5" />
      <path d="M50 23Q65 8 83 14Q78 36 50 23Z" fill="#53d273" strokeWidth="3.8" />
      <path d="M49 26C30 13 8 33 19 50Q9 65 28 71Q27 82 39 84Q50 101 63 84Q76 81 76 68C92 64 90 46 83 43C86 25 63 16 49 26Z"
        fill="#a076f8" />
      <path d="M82 45Q83 58 70 59Q72 75 59 73Q49 86 35 76Q35 81 41 81Q50 98 61 82Q74 79 74 66Q92 61 82 45Z"
        fill="#754cca" stroke="none" />
      <path d="M19 50Q22 46 28 46M49 26Q45 32 46 38M28 71Q35 72 38 68Q47 79 60 69Q68 74 76 68M83 43Q76 42 73 46M38 84Q45 84 46 75M55 74Q56 81 63 84"
        strokeWidth="3.4" />
      <path d="M25 38Q27 32 34 31M59 32Q63 29 68 31" stroke="#d9bdff" />
      <Smile y={52} mood="grin" blush="#ffafce" />
    </>
  );
}

function IceCream() {
  return (
    <>
      <path d="M25 50 45 90Q50 98 55 90L75 50Z" fill="#f9b463" />
      <path d="M32 60 54 84M49 60 61 72M67 61 46 84M51 60 39 72" stroke="#c27036" strokeWidth="3.2" />
      <path d="M17 45C16 4 84 4 83 45C101 61 78 74 67 61Q58 71 49 64Q38 73 29 62C15 72 3 54 17 45Z"
        fill="#5fdaf3" />
      <path d="M27 36Q30 26 41 25" stroke="#d6ffff" strokeWidth="5.5" />
      <circle cx="55" cy="16" r="10" strokeWidth="3.6" fill="#fc5e62" />
      <path d="M57 11Q60 5 67 4" strokeWidth="3.6" />
      <Smile y={44} mood="happy" />
    </>
  );
}

function Cookie() {
  return (
    <>
      <path d="M62 11Q59 27 75 27Q75 41 91 42C100 90 35 112 13 71C-4 38 26 1 62 11Z" fill="#f9bd70" />
      <path d="M88 44C90 80 43 98 15 69C38 108 97 87 89 44Z" stroke="none" fill="#d7823c" />
      <path d="M24 32Q30 23 40 21" stroke="#ffdf96" strokeWidth="5.4" />
      <g stroke="none" fill="#854b42">
        <path d="M47 23 55 27 52 35 42 32Z M18 56 24 61 20 67 16 62Z M56 71 63 67 70 73 61 80Z" />
        <circle cx="34" cy="69" r="5.5" />
        <circle cx="78" cy="48" r="4" />
      </g>
      <circle cx="82" cy="14" r="4.6" fill="#efaa61" strokeWidth="3" />
      <Smile y={49} mood="wink" />
    </>
  );
}

function Watermelon() {
  return (
    <g transform="rotate(-8 50 50)">
      <path d="M43 15Q50 4 57 15L94 65Q50 108 6 65Z" fill="#39bd79" />
      <path d="M15 62Q50 93 85 62L56 17Q50 8 44 17Z" fill="#dbf49c" stroke="none" />
      <path d="M18 57Q50 83 82 57L55 16Q50 8 45 16Z" fill="#ff5c6b" stroke="none" />
      <path d="M47 24 44 29" stroke="#ffb2bf" />
      <path d="M54 27 55 31M39 37 37 40M62 36 64 39" strokeWidth="3.8" />
      <Smile y={51} size={.91} mood="grin" blush="#ffaba0" />
    </g>
  );
}

function Pineapple() {
  return (
    <>
      <path d="M41 40Q23 29 23 13Q34 14 41 23Q43 11 50 4Q57 11 59 23Q66 14 77 13Q77 29 59 40Z"
        fill="#4bd281" strokeWidth="4" />
      <path d="M50 32C71 32 83 49 83 68C83 102 17 102 17 68C17 49 29 32 50 32Z" fill="#ffce49" />
      <path d="M36 40 44 48M52 37 65 47M47 37 35 48M64 40 56 48M25 74 41 86M39 73 54 87M60 74 71 82M29 82 40 74M46 87 61 73M59 86 75 74"
        stroke="#ed9138" strokeWidth="3.4" />
      <Smile y={58} size={1.03} mood="happy" />
    </>
  );
}

function FriedEgg() {
  return (
    <>
      <path d="M27 21C43 6 69 4 77 25C82 38 96 39 94 59Q92 78 72 78C54 79 43 100 23 88C9 81 15 71 9 59C0 40 14 34 27 21Z"
        fill={cream} />
      <path d="M89 47Q94 67 70 70C49 73 39 94 19 80Q28 95 48 84Q60 76 71 76C88 76 96 61 89 47"
        fill="#d9ceef" stroke="none" />
      <circle cx="50" cy="50" r="24" fill="#ffcd3d" strokeWidth="3.6" />
      <path d="M36 40Q39 35 45 34" stroke="#fff6b3" />
      <Smile y={53} size={.81} />
    </>
  );
}

function Popcorn() {
  return (
    <>
      <path d="M21 48C6 46 3 24 18 22Q20 10 34 16C38 3 57 2 65 15Q81 9 83 24Q100 28 85 48Z" fill="#ffe48a" />
      <path d="M22 35Q30 24 39 32Q47 17 57 31Q66 24 75 34" fill="none" stroke="#e8a934" strokeWidth="4" />
      <path d="M16 39H84L73 91H27Z" fill={cream} />
      <path d="M19 42H32L39 89H29ZM81 42H68L61 89H71Z" fill="#ff6256" stroke="none" />
      <rect x="12" y="37" width="76" height="11" rx="5" fill="#ff6256" strokeWidth="3.8" />
      <Smile y={64} size={.86} mood="grin" />
    </>
  );
}

function Burger() {
  return (
    <>
      <rect x="12" y="64" width="76" height="24" rx="12" fill="#ffb85b" />
      <rect x="9" y="54" width="82" height="22" rx="11" fill="#985545" />
      <path d="M12 59 48 60 64 71 81 60H88V49H12Z" fill="#ffcc41" strokeWidth="3.6" />
      <path d="M12 40Q3 46 9 54Q15 60 23 55Q29 51 34 56Q42 62 50 55Q56 52 63 56Q71 60 78 55Q87 60 92 52Q95 46 88 40Z"
        fill="#68d777" strokeWidth="3.7" />
      <path d="M10 43C10 0 90 0 90 43Q90 47 85 47H15Q10 47 10 43Z" fill="#ffb154" />
      <path d="M32 23 36 21M48 18 53 19M66 22 69 25" stroke="#ffecaf" strokeWidth="3.8" />
      <Smile y={33} size={.9} mood="wink" />
    </>
  );
}

const foods = [
  ["Strawberry", "#fff2aa", Strawberry], ["Donut", "#c4f4e5", Donut],
  ["Avocado", "#e7d8ff", Avocado], ["Pizza", "#cdeaff", Pizza],
  ["Grapes", "#d5f6be", Grapes], ["Ice cream", "#ffdfbf", IceCream],
  ["Cookie", "#d4dfff", Cookie], ["Watermelon", "#ffd4e3", Watermelon],
  ["Pineapple", "#f3dbff", Pineapple], ["Fried egg", "#b9eef2", FriedEgg],
  ["Popcorn", "#ffdfa9", Popcorn], ["Burger", "#cef2de", Burger],
] as const;

export const foodNames: string[] = foods.map(([name]) => name);
export const foodColors: string[] = foods.map(([, color]) => color);

export function MemoryFace({ id }: { id: number }) {
  const Food = foods[id]?.[2];
  return (
    <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <g stroke={ink} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {Food && <Food />}
      </g>
    </svg>
  );
}

const hook = "M29 31C31 10 71 9 71 30C71 44 50 40 50 54";

function Question() {
  return (
    <g stroke={ink} strokeLinecap="round" strokeLinejoin="round">
      <g fill="none" transform="translate(1 4)">
        <path d={hook} strokeWidth="21" />
        <path d={hook} stroke="#c2aff6" strokeWidth="14" />
        <circle cx="50" cy="81" r="9" strokeWidth="3.6" fill="#c2aff6" />
      </g>
      <path d={hook} strokeWidth="21" fill="none" />
      <path d={hook} strokeWidth="14" stroke={cream} fill="none" />
      <circle cx="50" cy="81" r="9" strokeWidth="3.6" fill={cream} />
      <Spark x={22} y={57} size={.46} angle={-11} fill="#ffda51" />
      <Spark x={75} y={63} size={.51} angle={12} />
    </g>
  );
}

export function MemoryBack() {
  return (
    <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <Question />
    </svg>
  );
}

function MemoryTile({ x, y, angle, back = false }: { x: number; y: number; angle: number; back?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} stroke={ink} strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
      <rect x="-59" y="-51" width="118" height="118" rx="19" fill={back ? "#5c49b1" : "#dfad51"} />
      <rect x="-59" y="-59" width="118" height="118" rx="19" fill={back ? "#9679f1" : foodColors[0]} />
      <path d="M-50-28V-39Q-50-50-39-50H-5" fill="none" stroke="#fff" strokeOpacity=".67" strokeWidth="5" />
      <g transform="translate(-50 -50)" fill="none">
        {back ? <Question /> : <Strawberry />}
      </g>
    </g>
  );
}

export function MemoryArt() {
  return (
    <>
      <g className="doodles" fill="none" stroke={ink} strokeWidth="4.2" strokeLinecap="round">
        <Spark x={88} y={66} angle={-10} fill="#ffe563" />
        <Spark x={108} y={40} angle={-10} size={.45} />
        <Spark x={404} y={181} angle={11} fill="#ffe563" />
        <Spark x={425} y={155} angle={11} size={.45} />
        <path d="M72 156 52 151M73 170 56 176M361 66 375 49M369 80 391 76" />
        <circle cx="142" cy="52" r="4" fill={ink} stroke="none" />
        <circle cx="239" cy="221" r="5" fill={cream} stroke="none" />
        <circle cx="415" cy="110" r="4.5" fill={cream} stroke="none" />
      </g>
      <g className="main-toy">
        <MemoryTile x={240} y={88} angle={-5} back />
        <MemoryTile x={153} y={158} angle={-13} />
        <MemoryTile x={327} y={157} angle={14} />
      </g>
    </>
  );
}

const gems = ["#ff6556", "#62b8ff", "#58dfac", "#ffe05b", "#bd96ff"];

function Stone({ x, y, color, size = 1 }: { x: number; y: number; color: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} stroke={ink} strokeWidth="2.1">
      <circle r="6.7" fill={gems[color]} />
      <path d="M3-4Q5 3-3 4A5 5 0 0 0 3-4" stroke="none" fill={ink} opacity=".23" />
      <path d="M-3-1Q-3-3-1-3" fill="none" stroke="white" strokeLinecap="round" strokeWidth="1.9" />
    </g>
  );
}

const clusters = [
  [], [[0, 5]], [[-6, 5], [6, -4]], [[0, -7], [-7, 6], [7, 6]],
  [[-7, -7], [7, -7], [-7, 7], [7, 7]],
];

function Pit({ x, y, tokens, seed }: { x: number; y: number; tokens: number; seed: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy="3" rx="16.5" ry="21.5" fill="#ffda93" stroke="none" />
      <ellipse rx="16.5" ry="21.5" fill="#854638" strokeWidth="3" />
      <path d="M-15 2Q-11-13 0-13Q12-13 15 2C12 26-12 26-15 2Z" fill="#bc6840" stroke="none" />
      {clusters[tokens].map(([dx, dy], i) => (
        <Stone key={i} x={dx} y={dy} color={(seed + 2 * i) % gems.length} />
      ))}
    </g>
  );
}

function Bank({ right }: { right: boolean }) {
  return (
    <g transform={`translate(${right ? 137 : -137} 0)`}>
      <rect x="-17" y="-42" width="34" height="90" rx="17" fill="#ffda93" stroke="none" />
      <rect x="-17" y="-45" width="34" height="90" rx="17" fill="#854638" strokeWidth="3.5" />
      <rect x="-15" y="-37" width="30" height="80" rx="15" fill="#bc6840" stroke="none" />
      {[-24, -7, 10, 27].flatMap((y, row) => [-6.5, 6.5].map((x, col) => (
        <Stone key={row * 2 + col} x={x} y={y + (col ? 2 : -2)}
          color={(row + col * 3 + (right ? 2 : 0)) % gems.length} />
      )))}
    </g>
  );
}

export function MancalaArt() {
  // Thirty stones in the pits, sixteen in the end stores and two in flight.
  const rows = [[4, 2, 0, 3, 4, 2], [1, 4, 2, 3, 1, 4]];
  return (
    <>
      <g className="doodles" stroke={ink} strokeWidth="4.2" strokeLinecap="round" fill="none">
        <Spark x={77} y={70} angle={-14} fill="#ffe460" />
        <Spark x={98} y={45} angle={-14} size={.48} />
        <Spark x={407} y={201} angle={10} fill="#ffe460" />
        <Spark x={426} y={176} angle={10} size={.46} />
        <path d="M62 160 44 154M62 173 46 178M407 80 422 64M414 94 436 90" />
        <circle cx="107" cy="224" r="4.5" fill={cream} stroke="none" />
        <circle cx="261" cy="39" r="4" fill={ink} stroke="none" />
      </g>
      <g className="main-toy" stroke={ink} strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
        <g transform="translate(240 128) rotate(-12)">
          <rect x="-166" y="-51" width="332" height="126" rx="34" fill="#b05e39" />
          <rect x="-166" y="-63" width="332" height="126" rx="34" fill="#ffc16f" />
          <path d="M-158-31Q-155-55-129-55H-22" fill="none" stroke="#ffe5ac" strokeWidth="5.5" />
          <path d="M49-55Q66-51 80-55H104M-83 55H-22Q7 50 33 55T94 55M-117-3Q-79 2-48-2T8-2M28 1Q50-3 75 1T114-1"
            fill="none" stroke="#df8f4f" strokeWidth="3.1" />
          <path d="M-124 69H-33M28 69H91" stroke="#793c32" strokeWidth="2.6" fill="none" />
          <Bank right={false} />
          <Bank right />
          {rows.flatMap((row, i) => row.map((tokens, j) => (
            <Pit key={i * 6 + j} x={-95 + 38 * j} y={i ? 26 : -26} tokens={tokens} seed={i + j} />
          )))}
        </g>
        <path d="M175 44 196 49M173 56 184 61M305 218 293 213M304 229 283 224" fill="none" strokeWidth="3.7" />
        <Stone x={150} y={50} color={0} size={2.36} />
        <Stone x={328} y={217} color={1} size={2.45} />
      </g>
    </>
  );
}
