const ink = "#201f2f";
export const runners = [
  { animal:"Fox", color:"#ff8860", pale:"#ffe2ce" },
  { animal:"Bear", color:"#76bafa", pale:"#d8ecff" },
  { animal:"Frog", color:"#70db9b", pale:"#d8f9dd" },
  { animal:"Chick", color:"#ffd15a", pale:"#ffefb2" },
];

// The four avatars differ in silhouette as well as color. Their faces are
// centered at the origin so that the same drawings fit the board and rail.
export function Face({ seat }: { seat:number }) {
  const { color, pale } = runners[seat-1];
  return <g stroke={ink} strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="0" cy="11" rx="39" ry="29" fill={ink}/>
    {seat === 1 && <path d="M-39 5Q-41-11-34-34Q-32-41-25-36L-11-25Q0-28 11-25L25-36Q32-41 34-34Q41-11 39 5Z" fill={color}/>}
    {seat === 2 && [-1,1].map(s => <g key={s}>
      <circle cx={s*28} cy="-22" r="14" fill={color}/><circle cx={s*28} cy="-22" r="7" fill={pale} stroke="none"/>
    </g>)}
    {seat === 3 && [-1,1].map(s => <circle key={s} cx={s*20} cy="-19" r="17" fill={color}/>)}
    {seat === 4 && <path d="M-12-23Q-24-41-11-40Q-4-40 0-31Q5-43 13-39Q20-36 11-22" fill={color}/>}
    <ellipse cx="0" cy="4" rx="40" ry="31" fill={color}/>
    {seat === 1 && <>
      <path d="M-36-1Q-36-9-34-16H34Q36-9 36-1Z" fill={color} stroke="none"/>
      <path d="M-36 8Q-16 1 0 17Q16 1 36 8Q33 31 0 32Q-33 31-36 8Z" fill={pale} stroke="none"/>
    </>}
    {seat === 2 && <ellipse cy="14" rx="20" ry="15" fill={pale} stroke="none"/>}
    {seat === 3 && <path d="M-34-11Q-35-30-21-31Q-9-31-8-18H8Q9-31 21-31Q35-30 34-11" fill={color} stroke="none"/>}
    {[-1,1].map(s=><g key={s}>
      {seat===3 && <circle cx={s*20} cy="-17" r="10" fill="white" stroke="none"/>}
      <ellipse cx={s*(seat===3 ? 20 : 18)} cy={seat===3 ? -17 : -1.5} rx="4.7" ry="6.1" fill={ink} stroke="none"/>
      <ellipse cx={s*28} cy={seat===3 ? 2 : 9} rx="5" ry="3.6" fill="#ec5b58" opacity=".65" stroke="none"/>
    </g>)}
    {seat <= 2 ? <><path d="M-6 9H6L0 14Z" fill={ink} strokeWidth="3.7"/><path d="M-8 18Q-4 21 0 16Q4 21 8 18" fill="none" strokeWidth="3.7"/></> :
      seat === 3 ? <path d="M-13 9Q0 21 13 9" strokeWidth="4.5" fill="none"/> :
        <path d="M-12 10Q0-3 12 10Q0 26-12 10Z" strokeWidth="4" fill="#ff904a"/>}
  </g>;
}

export function Runner({ seat }: { seat:number }) {
  return <svg aria-hidden viewBox="-47 -47 94 94"><Face seat={seat}/></svg>;
}
