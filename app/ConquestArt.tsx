import { Spark } from "./Art";

const ink = "#201f2f";
export const stones = [
  { name:"Heart", tint:"#ffccd7", fill:"#ff557f", shade:"#ba3259",
    mark:"M0 17C-3 14-18 4-18-5C-18-17-5-20 0-11C6-20 18-16 18-5C18 4 3 14 0 17Z", glint:"M-12-5Q-12-10-8-10" },
  { name:"Diamond", tint:"#c4e8ff", fill:"#53acff", shade:"#3372db",
    mark:"M0-19L16 0L0 19L-16 0Z", glint:"M-8-1L-2-8" },
  { name:"Star", tint:"#ffeda8", fill:"#ffc934", shade:"#cd8217",
    mark:"M0-19L6-7L19-5L10 4L12 17L0 11L-12 17L-10 4L-19-5L-6-7Z", glint:"M-8-3L-4-4" },
  { name:"Clover", tint:"#bcf3dd", fill:"#3ed5a1", shade:"#188f70",
    mark:"M-8-8C-10-21 10-21 8-8C21-10 21 10 8 8C10 21-10 21-8 8C-21 10-21-10-8-8Z", glint:"M-3-9Q-3-12 0-12" },
  { name:"Moon", tint:"#e1d3ff", fill:"#a57aff", shade:"#7651ce",
    mark:"M6-17C-4-4 7 7 17 5C9 26-20 18-16-5C-14-14-4-20 6-17Z", glint:"M-10-3Q-9-8-6-9" },
  { name:"Sun", tint:"#ffddbd", fill:"#ff8c3b", shade:"#d55a21",
    mark:"M17 0A17 17 0 1 1-17 0A17 17 0 1 1 17 0Z", glint:"M-10-3Q-9-8-4-10" },
];

export function ConquestStone({color}:{color:number}) {
  const {fill,shade,mark,glint}=stones[color];
  return <g strokeLinecap="round" strokeLinejoin="round">
    <path d={mark} fill={shade} stroke={ink} strokeWidth="3" transform="translate(0 2)"/>
    <path d={mark} fill={fill} stroke={ink} strokeWidth="2.7"/>
    <path d={glint} fill="none" stroke="white" opacity=".88" strokeWidth="3.7"/>
  </g>;
}

export function ConquestArt() {
  const tiles=[[201,96,1],[279,96,0],[162,147,2],[240,147,3],[318,147,4],[201,198,0],[279,198,1]];
  return <>
    <g className="doodles" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round">
      <Spark x={96} y={118} angle={-8} s={1.07}/>
      <Spark x={370} y={77} angle={9} color="#ffda65"/>
      <Spark x={396} y={171} s={.7}/>
      <path d="M131 75l-15-13m29 5-6-22m200 160 9 17m3-28 18 8"/>
      <circle cx="109" cy="199" r="5" fill="#fff"/>
      <circle cx="329" cy="45" r="4" fill={ink}/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="239" cy="232" rx="104" ry="12" fill="#2e8276" opacity=".3" stroke="none"/>
      <g transform="rotate(-7 240 144)">
        {tiles.map(([x,y,c])=><g transform={`translate(${x} ${y})`} key={x+"-"+y}>
          <path d="M-39-16L0-34L39-16V26L0 44L-39 26Z" fill={stones[c].fill}/>
          <path d="M-39-16L0-34L39-16V16L0 34L-39 16Z" fill={stones[c].tint}/>
          <path d="M-30-13l17-8" stroke="white" strokeWidth="4"/>
          {c!==3 && <g transform="scale(1.1 .97)"><ConquestStone color={c}/></g>}
        </g>)}
      </g>
      <g transform="translate(238 127) rotate(5)">
        <path d="M0-44V-102" strokeWidth="6"/>
        <path d="M0-98C25-111 40-91 62-96C55-65 30-82 0-66Z" fill="#ff6254"/>
        <path d="M9-92q6-3 15-1" stroke="#ffb198" fill="none"/>
        <path d="M-31-38H31L34 16Q0 34-34 16Z" fill="#ffd065"/>
        <path d="M-29-33V11Q-14 18 10 16V-33Z" fill="#fff0b6" stroke="none"/>
        <path d="M-40-66h17v12h14v-14H9v14h14v-12h17v25Q0-25-40-41Z" fill="#fff5ca"/>
        <path d="M-40-48Q0-32 40-48" strokeWidth="3" fill="none"/>
        <path d="M-12 22V4C-12-14 12-14 12 4V22Z" fill="#79579e"/>
        <path d="M-30-13h11m39 10h11m-11-19h7" strokeWidth="4" stroke="#b87533"/>
      </g>
    </g>
  </>;
}
