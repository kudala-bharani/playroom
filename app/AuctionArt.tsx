import { Spark } from "./Art";
import { GoldCoin } from "./BankArt";

const ink="#201f2f";
const palettes = [
  ["#ffb630","#ffe991","#ed7b28","#fff3c1"],
  ["#34cca1","#86f9bf","#168883","#c5ffee"],
  ["#419bff","#82e3ff","#4855c6","#daf6ff"],
  ["#ff586e","#ffa6bd","#bc305b","#ffdfd9"],
];

// The four silhouettes and values are visible without having to name a color.
export function Jewel({kind}:{kind:number}) {
  const [main,lit,dark,pale]=palettes[kind];
  const shapes=[
    [[0,-51],[44,-25],[44,25],[0,51],[-44,25],[-44,-25]],
    [[-29,-45],[29,-45],[46,-27],[46,29],[29,45],[-29,45],[-46,29],[-46,-27]],
    [[0,-54],[42,-11],[42,9],[0,54],[-42,9],[-42,-11]],
    [[-30,-38],[30,-38],[54,-10],[0,46],[-54,-10]],
  ];
  const points=shapes[kind];
  return <g stroke={ink} strokeLinejoin="round" strokeLinecap="round" strokeWidth={4}>
    {kind===3 ? <>
      <path d="M-54-10 -30-38H30L54-10 0 46Z" fill={main}/>
      <path d="M-54-10 -30-38 -17-10 0 46Z" fill={lit} strokeWidth="2.6"/>
      <path d="M54-10 30-38 17-10 0 46Z" fill={dark} strokeWidth="2.6"/>
      <path d="M-30-38H30L17-10H-17Z" fill={lit} strokeWidth={2.6}/>
      <path d="M-17-10 0-38 17-10Z" fill={pale} strokeWidth="2.6"/>
      <path d="M-54-10H54" strokeWidth="2.6"/>
      <path d="M-31-30 -41-17" stroke="#fff" strokeWidth="5"/>
    </> : <>
      {points.map(([x,y],i)=>{
        const [a,b]=points[(i+1)%points.length];
        const color=(x+a)+(y+b)*1.3;
        return <polygon key={i} points={[[x,y],[a,b],[a*.58,b*.58],[x*.58,y*.58]].join(" ")}
          fill={color>45?dark:color<-88?pale:color<30?lit:main} strokeWidth={2.4}/>;
      })}
      <polygon points={points.map(([x,y])=>[x*.58,y*.58]).join(" ")} fill={main} strokeWidth={2.6}/>
      <path d="M-14-4l11-12" stroke={pale} strokeWidth={6}/>
      <polygon points={points.join(" ")} fill="none"/>
    </>}
  </g>;
}

export function AuctionArt() {
  return <>
    <g className="doodles" stroke={ink} strokeWidth={5} strokeLinecap="round">
      <Spark x={88} y={122} s={1.15} color="#fff7dd"/>
      <Spark x={392} y={116} s={.86} color="#ffdf51" angle={14}/>
      <Spark x={205} y={44} s={.82} color="#fff" angle={-11}/>
      <path d="M126 89l-20-18m39 6-7-24m208 21 21-26m-15 45 23-8"/>
      <circle cx={100} cy={203} r={5} fill={ink} stroke="none"/>
    </g>
    <g className="main-toy" stroke={ink} strokeWidth={5.6} strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx={241} cy={232} rx={142} ry={12} fill="#8b62cb" opacity=".48" stroke="none"/>
      <g transform="translate(292 89) rotate(29)">
        <path d="M-12 24L-16 136Q-17 155 1 155T17 136L12 24Z" fill="#b47648"/>
        <path d="M-5 59V132" stroke="#f2b275" strokeWidth={6}/>
        <rect x={-19} y={26} width={38} height={22} rx={7} fill="#ffca46"/>
        <rect x={-63} y={-34} width={126} height={68} rx={17} fill="#be7143"/>
        <rect x={-41} y={-38} width={82} height={76} rx={10} fill="#ffbf37"/>
        <path d="M-33-24H32" stroke="#fff1a8" strokeWidth={9}/>
        <path d="M-34 27H29" stroke="#e18829" strokeWidth={8}/>
        <path d="M-13 3L-3 13 16-9" strokeWidth={8}/>
        {[-56,56].map(x=><rect key={x} x={x-13} y={-44} width={26} height={88} rx={10} fill="#9c5b40"/>)}
        <path d="M-60-31V-17M52-30V-17" stroke="#ea9d62" strokeWidth={6}/>
      </g>
      <path d="M121 194H292V213Q290 231 207 231T121 213Z" fill="#e2883c"/>
      <ellipse cx={206} cy={194} rx={85} ry={20} fill="#ffdc60"/>
      <path d="M132 191Q132 160 207 159T281 191Q281 204 207 204T132 191" fill="#a75099"/>
      <g transform="translate(199 123) rotate(-11) scale(1.42)"><Jewel kind={3}/></g>
      <g transform="translate(328 200) rotate(13) scale(1.22)"><GoldCoin/></g>
      <Spark x={145} y={111} color="#fff" s={.84}/>
    </g>
  </>;
}
