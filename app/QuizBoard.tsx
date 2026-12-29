import { Zap } from "lucide-react";
import type { QuizView } from "../lib/quiz.js";
import { LETTERS, SHAPES, gridName } from "../lib/quizCards.js";

const paper = "#fffefa";
const palette = ["#ffdb58","#ff8378","#9fbdff","#c8a1ff","#82e7c4"];
const marks = [
  "M0-24L7-9L24-8L11 4L15 21L0 13L-15 21L-11 4L-24-8L-7-9Z",
  "M0 21C-5 17-24 4-24-7C-24-22-8-25 0-14C8-25 24-22 24-7C24 4 5 17 0 21Z",
  "M5-23A23 23 0 1 0 23 7A20 20 0 0 1 5-23Z",
  "M-9-11C-10-29 10-29 9-11C22-20 32-2 15 3C30 16 11 29 1 14C-8 29-28 19-15 4C-32-2-21-20-9-11Z",
  "M0-23C7-13 18-3 18 5A18 18 0 0 1-18 5C-18-3-7-13 0-23Z",
];

function range(n:number) {
  return Array.from({length:n},(_,i)=>i);
}

function Mark({shape,x,y,size=56}:{shape:number; x:number; y:number; size?:number}) {
  return <g transform={`translate(${x} ${y}) scale(${size/52})`} strokeWidth="3.4">
    <path d={marks[shape]} fill={palette[shape]}/>
    {shape===3 && <circle r="6.3" fill={palette[0]} strokeWidth="2.6"/>}
    {shape===4 && <path d="M-10 5Q-10 10-6 12" stroke={paper}/>}
  </g>;
}

function Label({x,y,value,size=42}:{x:number; y:number; value:string|number; size?:number}) {
  return <text x={x} y={y} dy=".34em" stroke="none" fontSize={size} textAnchor="middle" fill="currentColor">{value}</text>;
}

function Tile({x,y,width=69,height=76,fill=paper,r=15}:{x:number;y:number;width?:number;height?:number;fill?:string;r?:number}) {
  return <g transform={`translate(${x-width/2} ${y-height/2})`}>
    <rect width={width} height={height} y={4} rx={r} fill="currentColor"/>
    <rect width={width} height={height} rx={r} fill={fill}/>
  </g>;
}

function Clock({time}:{time:number}) {
  const h=Math.floor(time/60)||12, m=time%60;
  return <g transform="translate(230 150)" aria-label={`Hour ${h}, long hand at ${m/5||12}.`} role="img">
    <circle cy="4" r="137" fill="currentColor"/>
    <circle r="137" fill="#ffb25c"/>
    <circle r="121" fill={paper}/>
    {range(60).map(i=><path key={i} d={i%5 ? "M0-113V-110" : "M0-113V-106"}
      strokeWidth={i%5?1.5:3.5} transform={"rotate("+i*6+")"}/>)}
    {range(12).map(i=><Label key={i} x={87*Math.sin(i*Math.PI/6)} y={-87*Math.cos(i*Math.PI/6)}
      value={i||12} size={26}/>)}
    <g transform={"rotate("+time*.5+")"}>
      <path d="M0 9V-53" strokeWidth="17"/><path d="M0 9V-53" strokeWidth="10" stroke="#8870ef"/>
    </g>
    <g transform={"rotate("+time*6+")"}>
      <path d="M0 12V-73" strokeWidth="12"/><path d="M0 12V-73" strokeWidth="5" stroke={palette[1]}/>
    </g>
    <circle r="10" fill={palette[0]}/>
  </g>;
}

function Count({data}:{data:number[]}) {
  const [n,,...board] = data;
  const step=270/n;
  const describe = range(n).map(i=>board.slice(i*n,(i+1)*n).map(k=>SHAPES[k]).join(", ")).join(". ");
  return <g role="img" aria-label={describe}>{board.map((shape,i)=>
    <Mark key={i} shape={shape} x={230+(i%n-(n-1)/2)*step*1.17}
      y={150+(Math.floor(i/n)-(n-1)/2)*step} size={step*.84}/>)}</g>;
}

function Odd({data}:{data:number[]}) {
  const [n,...board] = data;
  const step=103/n;
  return <>{range(4).map(i=>{
    const shapes = board.slice(i*n*n,(i+1)*n*n);
    return <g key={i} transform={`translate(${132+i%2*196} ${73+Math.floor(i/2)*148})`}
      role="img" aria-label={"Card "+LETTERS[i]+", "+shapes.map(k=>SHAPES[k]).join(", ")}>
      <Tile x={9} y={0} width={157} height={126}/>
      <circle cx="-66" r="20" fill={palette[3]} strokeWidth={3.4}/>
      <Label x={-66} y={-1} value={LETTERS[i]} size={26}/>
      {shapes.map((shape,j)=><Mark key={j} shape={shape} size={step*.91}
        x={17+(j%n-(n-1)/2)*step} y={(Math.floor(j/n)-(n-1)/2)*step}/>)}
    </g>;
  })}</>;
}

function Balance({data}:{data:number[]}) {
  const [d,first,second]=data;
  const star="star", heart="heart";
  const rows = d===0 ? [[star,"+",star,"=",first],[star,"=","?"]] :
    d===1 ? [[star,"+",star,"=",first],[star,"+",heart,"=",second],[heart,"+",heart,"=","?"]] :
    [[star,"+",star,"+",heart,"=",first],[star,"+",heart,"+",heart,"=",second],[star,"×",heart,"=","?"]];
  const space = d===0 ? 69 : 58;
  return <g role="img" aria-label={rows.map(row=>row.join(" ")).join(". ")}>
    {rows.map((row,i)=><g key={i} transform={`translate(230 ${150+(i-(rows.length-1)/2)*91})`}>
      {i===rows.length-1 && <rect x={-row.length*space/2-18} y="-39" width={row.length*space+36} height="78" rx="18" fill="#fff0b4" stroke="none"/>}
      {row.map((entry,j)=>{
        const x=(j-(row.length-1)/2)*space;
        return entry===star || entry===heart ? <Mark key={j} shape={entry===star?0:1} x={x} y={0} size={space*.88}/> :
          <Label key={j} x={x+Number(typeof entry==="number")*3} y={-1} value={entry} size={42}/>;
      })}
    </g>)}
  </g>;
}

function Path({data}:{data:number[]}) {
  const [n,start,...steps]=data;
  const unit=183/n;
  const stepNames = steps.map(step=>["up","right","down","left"][step]);
  return <g role="img" aria-label={"Start at "+gridName(n,start)+", then "+stepNames.join(", ")+". Grid "+n+" by "+n+"."}>
    <g transform="translate(150 36)" strokeWidth="3">
      {range(n).map(i=><g key={i}>
        <Label x={unit*(i+.5)} y={-20} value={LETTERS[i]} size={25}/>
        <Label x={-20} y={unit*(i+.5)} value={i+1} size={25}/>
      </g>)}
      <rect width={183} height={183} rx={9} fill={paper}/>
      {range(n-1).map(i=><path key={i} d={`M${unit*(i+1)} 0v183M0 ${unit*(i+1)}h183`} strokeWidth="2"/>)}
      <Mark shape={0} x={(start%n+.5)*unit} y={(Math.floor(start/n)+.5)*unit} size={unit*.82}/>
    </g>
    {steps.map((step,i)=><g key={i} transform={`translate(${230+(i-(steps.length-1)/2)*62} 263)`}>
      <Tile x={0} y={0} width={50} height={49} fill={palette[4]} r={13}/>
      <path d="M0 12V-12M-10-2L0-12L10-2" strokeWidth="5" transform={"rotate("+step*90+")"}/>
    </g>)}
  </g>;
}

function Cipher({data}:{data:number[]}) {
  const [n,...rest]=data;
  const digits=rest.slice(0,n), code=rest.slice(n).map(i=>LETTERS[i]);
  const key=digits.map((digit,i)=>LETTERS[i]+" maps to "+digit).join(", ");
  return <g role="img" aria-label={key+". Read "+code.join(", ")+". "}>
    {digits.map((digit,i)=><g key={i} transform={`translate(${230+(i-(n-1)/2)*83} 88)`}>
      <Tile x={0} y={0} height={126} fill={palette[i]}/>
      <Label x={0} y={-32} value={LETTERS[i]}/>
      <path d="M-34 0H34" strokeWidth="3"/>
      <Label x={0} y={30} value={digit}/>
    </g>)}
    {code.map((letter,i)=><g key={i} transform={`translate(${230+(i-(n-1)/2)*73} 231)`}>
      <Tile x={0} y={0} height={70} width={60}/>
      <Label x={0} y={-1} value={letter}/>
    </g>)}
  </g>;
}

function Dice({data}:{data:number[]}) {
  const [d,...dice] = data;
  if (d===1) dice.push(0);
  const side=dice.length===2 ? 129 : dice.length===3 ? 114 : 91;
  const pips = [[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
  return <g role="img" aria-label={dice.map(n=>n?n+" dots":"question mark").join(", ")}>
    {dice.map((value,i)=>
      <g key={i} transform={`translate(${230+(i-(dice.length-1)/2)*(side+20)} 150) rotate(${i%2?4:-4})`}>
        <Tile x={0} y={0} width={side} height={side} r={side*.21} fill={value ? palette[i] : paper}/>
        {value ? pips[value].map(n=><circle key={n} cx={(n%3-1)*side*.245} cy={(Math.floor(n/3)-1)*side*.245}
          r={side*.083} stroke="none" fill="currentColor"/>) : <Label x={0} y={-1} value="?" size={70}/>}
      </g>)}
  </g>;
}

function PuzzleArt({question}:{question:QuizView["question"]}) {
  const {kind,data} = question;
  if (kind==="count") return <Count data={data}/>;
  if (kind==="odd") return <Odd data={data}/>;
  if (kind==="clock") return <Clock time={data[0]}/>;
  if (kind==="balance") return <Balance data={data}/>;
  if (kind==="cipher") return <Cipher data={data}/>;
  if (kind==="path") return <Path data={data}/>;
  if (kind==="dice") return <Dice data={data}/>;
  if (kind==="order") return <>{range(3).map(i=>{
    const [a,flip,b]=data.slice(i*3+1,i*3+4);
    return <g key={i} transform={`translate(230 ${56+i*91})`}>
      <Tile x={-90} y={0} fill={palette[a]} height={68}/>
      <Label x={-90} y={-1} value={LETTERS[a]}/>
      <Label x={0} y={-1} value={flip?"<":">"} size={50}/>
      <Tile x={90} y={0} fill={palette[b]} height={68}/>
      <Label x={90} y={-1} value={LETTERS[b]}/>
    </g>;
  })}</>;
  if (kind==="sequence") return <>
    <path d="M39 159H419" strokeWidth="5"/>
    {[...data,"?"].map((n,i)=><g key={i} transform={`translate(${56+i*87} 150)`}>
      <Tile x={0} y={0} fill={i===4 ? paper : palette[i]} width={75} height={95}/>
      <Label x={0} y={-1} size={43} value={n}/>
    </g>)}
  </>;
  const [d,a,b,c]=data;
  const expression = d===0 ? a+" + "+b : d===1 ? a+" × "+b+" + "+c : "("+a+" + "+b+") × "+c;
  return <g>
    <Tile x={230} y={150} width={410} height={134} fill="#ffedac" r={21}/>
    <Mark shape={0} x={65} y={80} size={61}/><Mark shape={0} x={400} y={219} size={51}/>
    <Label x={230} y={148} value={expression} size={d===0?77:d===1?58:48}/>
  </g>;
}

export function QuizBoard({view}:{view:QuizView}) {
  const {question,index,total}=view;
  return <div className="brain-frame quiz-board">
    <div className="quiz-sheet">
      <div className="quiz-heading">
        <h3><Zap fill="#ffcb44" aria-hidden/>{question.label}</h3>
        <span aria-label={"Question "+(index+1)+" of "+total}>{index+1} / {total}</span>
      </div>
      <h2>{question.ask}</h2>
      <svg viewBox="0 0 460 300" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" fill="none">
        <PuzzleArt question={question}/>
      </svg>
    </div>
  </div>;
}
