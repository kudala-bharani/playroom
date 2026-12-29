import { Trophy, WifiOff } from "lucide-react";
import { BoxMark, boxColors, boxSymbols } from "./BoxMark";

type Tally = { points: number[]; unit: "boxes" | "pairs" };

export function TableScores({ names, points, scores, online, active, finished, closed, unit }: Tally & {
  names: string[]; scores: number[]; online?: boolean[]; active: number; finished: boolean; closed: boolean;
}) {
  return <section className="box-players" aria-label="Players" data-players={names.length}>
    {names.map((name, i) => {
      const current = !closed && (finished ? points[i] === Math.max(...points) : active === i+1);
      return <div className="box-player" key={i} aria-current={current ? "true" : undefined}>
        <span className="box-avatar"><BoxMark seat={i+1} tile/></span>
        <strong>{name}<span className="sr-only">, {boxSymbols[i]}</span></strong>
        {online && !closed && !online[i] && <WifiOff className="away" size={15} aria-label="Disconnected"/>}
        {!!scores[i] && <span className="won"><Trophy size={15} fill="#ffe075"/>{scores[i]}<span className="sr-only"> wins</span></span>}
        <b className="box-points">{points[i]}<span className="sr-only"> {unit}</span></b>
      </div>;
    })}
  </section>;
}

export function TableProgress({ points, total, unit, detail }: Tally & { total: number; detail: string }) {
  return <div className="box-progress">
    <div className="boxes-meter" aria-hidden>
      {points.map((value,i)=><span key={i} style={{ backgroundColor:boxColors[i], width:100*value/total+"%" }}/>)}
    </div>
    <span>{points.reduce((a,b) => a+b, 0)} of {total} {unit}</span><span>{detail}</span>
  </div>;
}
