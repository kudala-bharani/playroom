import type { DiscGame } from "../lib/local";

type Props = { game: DiscGame; seat: number; starter: number; king?: boolean };

export function DiscPiece({ game, seat, starter, king }: Props) {
  const checker = game === "checkers";
  const dark = !checker && seat === starter;
  const [face, edge, imprint, glint] = checker
    ? seat === 1 ? ["#ff6959","#c83845","#cf3842","#ffb58c"] : ["#53bdff","#3566cc","#257ac8","#b9eeff"]
    : dark ? ["#33334b","#18172a","#242238","#67667e"] : ["#fff9e7","#dbbf9b","#e7d7b4","#fff"];
  return <svg className="disc-piece" aria-hidden="true" viewBox="0 0 100 100" fill="none"
    stroke="#201f2f" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
    <ellipse cx="50" cy="54" rx="44" ry="41" fill={edge}/>
    <ellipse cx="50" cy="46" rx="44" ry="41" fill={face}/>
    <path d="M17 39a34 34 0 0 1 23-24m9-2h2" stroke={glint} strokeWidth="5.5"/>
    {checker ? <>
      <ellipse cx="50" cy="46" rx="27" ry="25" stroke={imprint} strokeWidth="3.6"/>
      {king ? <g className="disc-crown">
        <path d="M27 37l13 8 10-17 10 17 13-8-6 25H33Z" fill="#ffdc57" strokeWidth="3.7"/>
        <path d="M33 54h34" strokeWidth="3.3"/>
      </g> : seat === 1 ?
        <path d="M50 33l13 13-13 13-13-13z" stroke={imprint} fill={imprint} strokeWidth="2.5"/> :
        <circle cx="50" cy="46" r="11" fill={imprint} stroke="none"/>}
    </> : <path d="M64 78q14-5 19-18" stroke={imprint} strokeWidth="4"/>}
  </svg>;
}
