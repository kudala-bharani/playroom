const ink = "#201f2f";
const cream = "#fffdf6";
const colors = [
  ["#ffd95a", "#f5a030", "#fff5b3"],
  ["#63dfc1", "#2bb09c", "#c7ffde"],
  ["#78beff", "#4274df", "#d6eeff"],
  ["#ff9b89", "#e65f50", "#ffd3bb"],
  ["#bd97fa", "#8650ce", "#f3dfff"],
  ["#ff92c3", "#e5579d", "#ffdeee"],
  ["#ffaa53", "#e57420", "#ffe1a7"],
  ["#53d9e2", "#1597b3", "#b9fbff"],
];

function Bubble({ color, wink = false }: { color: number; wink?: boolean }) {
  const [paint, shade, shine] = colors[color];
  const outline = "M-72-5C-72-43-41-63 0-63S72-42 72-5Q72 50 5 53Q-10 78-45 76Q-27 61-31 49Q-72 37-72-5Z";
  return <g stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path d={outline} transform="translate(0 6)" fill={shade}/>
    <path d={outline} fill={paint}/>
    <path d="M-53-31Q-45-43-23-50M-12-52H-8" fill="none" stroke={shine} strokeWidth="7"/>
    <path d="M-26-9V-1" strokeWidth="10"/>
    {wink ? <path d="M19-12L32-6L20 0" fill="none" strokeWidth="6"/> :
      <path d="M26-9V-1" strokeWidth="10"/>}
    <path d="M-16 7Q0 14 16 7Q16 28 0 28Q-16 28-16 7Z" fill={ink}/>
    <path d="M-9 21Q-4 14 10 20Q1 31-9 21Z" stroke="none" fill="#ff808a"/>
    <path d="M-44 9H-34M34 9H44" stroke="#ff8875" strokeWidth="10"/>
  </g>;
}

export function SyncFace({ seat }: { seat: number }) {
  return <svg aria-hidden viewBox="-76 -68 152 155" fill="none">
    <Bubble color={[3, 2, 0, 1, 4, 5, 6, 7][seat - 1]} wink={seat % 2 === 0}/>
  </svg>;
}

export function SyncArt() {
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M72 79L54 66M82 66L75 51M408 95L423 79M414 108L434 103"/>
      <path d="M80 156Q83 172 95 174Q83 177 80 193Q77 177 65 174Q77 172 80 156ZM387 33Q390 47 400 49Q390 51 387 65Q384 51 374 49Q384 47 387 33Z" fill={cream} strokeWidth="3.6"/>
      <circle cx="113" cy="202" r="5.5" fill={cream} stroke="none"/>
      <circle cx="408" cy="186" r="4" fill={ink} stroke="none"/>
      <circle cx="172" cy="33" r="4" fill={ink} stroke="none"/>
      <circle cx="333" cy="214" r="5.5" fill={cream} stroke="none"/>
      <path d="M209 210L196 225M232 217V237M255 210L268 225"/>
    </g>
    <g className="main-toy">
      <g transform="translate(309 136) rotate(10) scale(-1.22 1.22)"><Bubble color={1} wink/></g>
      <g transform="translate(176 131) rotate(-10) scale(1.19)"><Bubble color={0}/></g>
      <g transform="translate(249 50) rotate(6)" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 36C-9 27-38 13-38-6C-38-28-13-36 0-17C15-35 38-28 38-6Q38 13 0 36Z" fill="#ff5b59"/>
        <path d="M-27-7Q-26-16-17-15" stroke={cream} strokeWidth="6"/>
      </g>
    </g>
  </>;
}
