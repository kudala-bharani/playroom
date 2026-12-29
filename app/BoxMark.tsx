export const boxColors = ["#ff6a55", "#578cff", "#45cd9c", "#ffd35d"];
export const boxSymbols = ["Cross", "Circle", "Triangle", "Star"];

// A separate shape identifies each seat even without the edge color.
export function BoxMark({ seat, tile = false }: { seat:number; tile?:boolean }) {
  return <svg width="100%" height="100%" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    {tile && <g stroke="#201f2f" strokeWidth="3.2">
      <rect x="3" y="6" width="42" height="40" rx="10" fill="#201f2f"/>
      <rect x="3" y="2" width="42" height="40" rx="10" fill={boxColors[seat-1]}/>
      <path d="M9 14q0-6 6-6h13" fill="none" stroke="#fff" strokeOpacity=".55" strokeLinecap="round"/>
    </g>}
    <g transform={tile ? "translate(7.2 5.2) scale(.7)" : undefined} fill="none" stroke="#201f2f" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
      {seat === 1 && <path d="M11 11 37 37M37 11 11 37"/>}
      {seat === 2 && <circle cx="24" cy="24" r="15"/>}
      {seat === 3 && <path d="M24 7 42 38H6Z"/>}
      {seat === 4 && <path d="m24 5 6 12 13 2-9 10 2 13-12-6-12 6 2-13-9-10 13-2Z" strokeWidth="5.6"/>}
    </g>
  </svg>;
}
