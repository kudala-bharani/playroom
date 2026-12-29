import { Spark } from "./Art";

export const padColors=["#ff8e87","#ffe07a","#83e6c6","#90d6ff","#c5a6ff","#ffafce","#ffb174","#9be5ea","#bfeb84"];
const ink="#201f2f";

export function EchoArt() {
  return <>
    <g className="doodles" stroke={ink} strokeLinecap="round" strokeLinejoin="round" strokeWidth={5.4}>
      <Spark x={109} y={85} s={1.08} color="#fff8db" angle={-14}/>
      <Spark x={386} y={148} s={.8} angle={5}/>
      <Spark x={133} y={201} s={.72} color="#ffe465"/>
      <path d="M110 114Q92 139 115 163M91 104Q62 140 96 177M360 113Q371 95 351 77M382 121Q402 83 363 58"/>
      <circle cx="373" cy="203" r="5" fill={ink} stroke="none"/>
    </g>
    <g className="main-toy" stroke={ink} strokeLinecap="round" strokeLinejoin="round" strokeWidth={5}>
      <ellipse cx={240} cy={236} rx={116} ry={11} opacity=".35" fill="#b65789" stroke="none"/>
      <g transform="translate(238 129) rotate(-11)">
        <rect x={-92} y={-82} width={196} height={192} rx={32} fill="#7960bf"/>
        <rect x={-98} y={-95} width={196} height={192} rx={32} fill="#fff7df" strokeWidth={6}/>
        {padColors.map((color,i)=>{
          const x=(i%3-1)*55, y=(Math.floor(i/3)-1)*55;
          const bright=i===2;
          return <g transform={"translate("+x+" "+y+")"} key={i}>
            <rect x={-23} y={-19} width={46} height={46} rx={12} fill={ink} strokeWidth={4}/>
            <rect x={-23} y={-23} width={46} height={46} rx={12}
              strokeWidth={3.8} fill={bright?"#fff0a8":color}/>
            <path d="M-14-8Q-14-14-8-14" stroke="#fff" opacity=".92" strokeWidth={5}/>
            {i===4 ? <>
              <path d="M-9-4v3M9-4v3M-4 6Q0 10 4 6" strokeWidth={4.4}/>
            </> : bright ? <Spark x={0} y={0} color="#ffd74b" s={.83}/> :
              <circle r="5" fill={ink} opacity=".73" stroke="none"/>}
          </g>;
        })}
        <g transform="translate(55 -55)" strokeWidth={5}>
          <path d="M-3-32v-20M26-25l19-16M35 1l20-3" stroke="#fff8e9" strokeWidth={13}/>
          <path d="M-3-32v-20M26-25l19-16M35 1l20-3"/>
        </g>
      </g>
    </g>
  </>;
}
