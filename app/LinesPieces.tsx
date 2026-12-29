// Six illustrated suits. Each silhouette is distinct at the smaller scale
// on the board, and the same drawing appears on its corresponding card.
export const LINE_PAPER = ["#fff1b4", "#e6dcff", "#d5eeff", "#cbf4dc", "#ffd8d7", "#ffe0ef", "#fff1a5"];
export const LINE_CHIP = ["#ff765e","#63a7ff"];

export function GardenMark({ suit }: { suit:number }) {
  return <svg aria-hidden="true" viewBox="0 0 80 80" fill="none" stroke="#201f2f"
    strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round">
    {suit===0 && <>
      <g strokeWidth="5.7">{Array.from({length:8},(_,i)=>
        <path key={i} d="M40 6V12" transform={"rotate("+45*i+" 40 40)"}/>)}</g>
      <circle cx="40" cy="40" r="21" fill="#ffcd46"/>
      <path d="M26 41Q26 29 37 27" stroke="#fff5ae" strokeWidth="5"/>
    </>}
    {suit===1 && <>
      <path d="M44 9C21 26 34 62 66 53A30 30 0 1 1 44 9Z" fill="#b79af7"/>
      <path d="M18 33Q14 45 24 54" stroke="#f3deff" strokeWidth="5"/>
      <path d="M57 11Q58 22 69 25Q58 27 57 39Q55 29 45 25Q55 22 57 11Z" fill="#ffdb63" strokeWidth="3.8"/>
    </>}
    {suit===2 && <>
      <path d="M23 61Q9 61 9 48Q8 36 20 33Q22 16 39 16Q54 16 58 32Q72 33 72 47Q72 61 57 61Z" fill="#85ceff"/>
      <path d="M23 53Q17 52 17 46M27 33Q30 24 39 24" stroke="#def6ff" strokeWidth="5.5"/>
      <path d="M19 33Q24 32 28 35M57 32Q52 32 49 35"/>
    </>}
    {suit===3 && <>
      <path d="M18 58C4 22 41 18 65 10C69 42 58 71 21 61Z" fill="#6bdaa0"/>
      <path d="M10 70L50 29M31 49L31 37M36 44L49 44"/>
      <path d="M22 38Q27 27 44 25" stroke="#c7ff9c" strokeWidth="5.5"/>
    </>}
    {suit===4 && <>
      <path d="M23 49Q25 22 38 14Q56 20 57 42"/>
      <path d="M38 14Q56 1 69 16Q57 27 38 14Z" fill="#6ad49e" strokeWidth="4"/>
      <circle cx="24" cy="54" r="16" fill="#ff735e"/>
      <circle cx="55" cy="49" r="16" fill="#ff625f"/>
      <path d="M16 52Q16 48 21 47M47 48Q48 43 52 42" stroke="#ffd7c6" strokeWidth="4.5"/>
    </>}
    {suit===5 && <>
      <path d="M40 19C46-1 70 14 58 30C80 29 78 55 58 51C70 69 45 80 40 61C31 80 11 66 22 51C0 54 2 26 22 30C11 10 34 3 40 19Z" fill="#ff9cc8"/>
      <ellipse cx="40" cy="40" rx="11.5" ry="11" fill="#ffdb64"/>
      <path d="M24 22Q22 19 26 17" stroke="#ffdae4"/>
    </>}
    {suit===6 && <>
      <path d="M39 8Q44 8 51 27L69 31Q76 33 68 41L57 51L60 66Q60 73 53 69L39 61L24 69Q16 73 19 63L21 50L9 38Q2 31 12 30L28 27Q37 7 39 8Z" fill="#ffce45"/>
      <path d="M31 39Q39 31 47 39L39 48Z" fill="#ff8471" strokeWidth="3.6"/>
      <path d="M17 11V23M11 17H23M65 10V18M61 14H69" strokeWidth="4"/>
    </>}
  </svg>;
}

export function LineChip({ seat }: { seat:number }) {
  return <svg aria-hidden viewBox="0 0 80 80" fill="none" stroke="#201f2f" strokeWidth="4.8" strokeLinejoin="round">
    <circle cx="40" cy="43" r="34" fill={seat===1 ? "#d8423a" : "#4062bb"}/>
    <circle cx="40" cy="37" r="33" fill={LINE_CHIP[seat-1]}/>
    <path d="M15 32Q19 15 35 12" stroke="white" strokeLinecap="round" strokeOpacity=".72"/>
    {seat===1 ? <path d="M40 19L57 37L40 55L23 37Z" fill="#fff3df" strokeWidth="4"/> :
      <circle cx="40" cy="37" r="14.5" fill="#e6f7ff" strokeWidth="4"/>}
  </svg>;
}
