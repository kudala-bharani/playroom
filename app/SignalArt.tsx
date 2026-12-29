const ink = "#201f2f";
const cream = "#fffdf6";
const colors = [
  ["#ff7960", "#e34343", "#ffcf99"],
  ["#65b5ff", "#3d74dd", "#d3f7ff"],
  ["#5ae1bd", "#25a694", "#bbffdd"],
  ["#ffce50", "#f49533", "#fff2b2"],
  ["#bd97fa", "#8650ce", "#f3dfff"],
  ["#ff92c3", "#e5579d", "#ffdeee"],
  ["#ffaa53", "#e57420", "#ffe1a7"],
  ["#53d9e2", "#1597b3", "#b9fbff"],
];

function Radio({ color, odd = false }: { color: number; odd?: boolean }) {
  const [paint, shadow, shine] = colors[color];
  return <g stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M0 -27V-55" strokeWidth="7"/>
    <circle cy="-60" r="8.6" fill={odd ? "#ffda59" : "#ff6757"}/>
    <path d="M-4-62Q-4-65-1-65" fill="none" stroke={cream} strokeWidth="2.4"/>
    <rect x="-15" y="-42" width="30" height="16" rx="6" fill={shadow}/>
    {[-1, 1].map(flip => <g key={flip} transform={"scale(" + flip + " 1)"}>
      <rect x="42" y="-13" width="20" height="35" rx="8" fill="#685d91"/>
      <path d="M56-6V5" stroke="#c4b9ee" strokeWidth="3.2"/>
    </g>)}
    <rect x="-51" y="-30" width="102" height="78" rx="24" fill={shadow}/>
    <rect x="-51" y="-35" width="102" height="76" rx="24" fill={paint}/>
    <path d="M-40-21Q-36-28-26-28H-17M-8-28H-6" stroke={shine} strokeWidth="4.8" fill="none"/>
    <rect x="-41" y="-19" width="82" height="49" rx="19" fill="#393556" strokeWidth="3.5"/>
    <path d="M-34-8Q-30-14-21-14H-8L-30 13Q-36 7-34-8ZM-1-14H9L-18 21H-28Z" stroke="none" fill="#4e4a72"/>
    {odd ? <>
      <path d="M-18 2V7M18 1V6" stroke={cream} strokeWidth="8"/>
      <path d="M-24-9L-14-6M13-7L22-10" stroke="#ffda59" strokeWidth="3.6"/>
      <path d="M-6 16Q3 14 6 17" stroke={cream} strokeWidth="3.7" fill="none"/>
    </> : <>
      <path d="M-18-2V5M18-2V5" stroke={cream} strokeWidth="8"/>
      <path d="M-7 12Q0 20 7 12" stroke={cream} fill="none"/>
    </>}
    <path d="M-27 14H-22M22 14H27" stroke="#ff96a3" strokeWidth="4.5"/>
  </g>;
}

export function SignalFace({ seat, odd = false }: { seat: number; odd?: boolean }) {
  return <svg aria-hidden viewBox="-66 -72 132 124" fill="none">
    <Radio color={[0, 1, 3, 2, 4, 5, 6, 7][seat - 1]} odd={odd}/>
  </svg>;
}

export function SignalArt() {
  return <>
    <g className="doodles" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M72 68Q47 90 51 119M83 81Q66 95 67 115M404 93Q418 109 413 128M417 84Q438 107 430 133"/>
      <path d="M75 179Q78 195 90 197Q78 200 75 216Q72 200 60 197Q72 195 75 179ZM402 170Q405 184 415 186Q405 188 402 202Q399 188 389 186Q399 184 402 170Z" fill="#ffdb61" strokeWidth="3.6"/>
      <circle cx="95" cy="165" r="4.5" fill={cream} stroke="none"/>
      <circle cx="390" cy="215" r="5" fill={cream} stroke="none"/>
      <circle cx="193" cy="43" r="4" fill={ink} stroke="none"/>
      <path d="M138 211L120 224M151 221L146 233M343 209L356 220"/>
    </g>
    <g className="main-toy">
      <ellipse cx="240" cy="235" rx="104" ry="11" stroke="none" fill="#6357bd" opacity=".33"/>
      <g transform="translate(151 130) rotate(-15) scale(1.09)"><Radio color={2}/></g>
      <g transform="translate(328 130) rotate(15) scale(1.09)"><Radio color={2}/></g>
      <g transform="translate(239 171) rotate(-5) scale(1.36)"><Radio color={0} odd/></g>
      <g transform="translate(255 52) rotate(9)" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-20 21L-32 38L-7 30Q34 31 34 1Q34-29 0-29Q-33-29-33 1Q-33 13-20 21Z" fill={cream}/>
        <path d="M-10-8C-9-20 11-18 10-8C10-1 0-3 0 5M0 16V17" strokeWidth="7.5"/>
      </g>
    </g>
  </>;
}
