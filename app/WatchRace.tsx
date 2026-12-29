import { Apple, Eye, Star, Trophy } from "lucide-react";
import { games } from "../lib/local";
import type { RaceRoom, SnakeRoom } from "../lib/online";
import { MERGE_LIMIT } from "../lib/merge.js";
import { MergeBoard } from "./MergeMatch";
import { RallyBoard } from "./RallyMatch";
import { SnakeBoard } from "./SnakeBoard";
import "./watchRace.css";

type Room = SnakeRoom | RaceRoom;
type Side = 0 | 1;

// Reuse the players' renderers, including Snake and Rally's replay of turns
// between polls. No player input, prediction or upload hooks run in this view.
const idle = () => {};
function Feed({room,side}:{room:Room; side:Side}) {
  const viewer = {ready:false, watching:true, label:"", start:idle, steer:idle};
  if (room.game==="snake") return <SnakeBoard run={room.position.runs[side]} running={false} {...viewer}/>;
  if (room.game==="rally") return <RallyBoard live={room.position.runs[side]} driving={false} {...viewer}/>;
  return <MergeBoard run={room.position.runs[side]} active={false} pass={false} seat={side+1} begin={idle} move={idle}/>;
}

export default function WatchRace({room}:{room:Room}) {
  const { game,position,round,night }=room;
  const { runs,winner,draw }=position;
  const sides = [0,1] as const;
  const players=sides.map(i=>night?.members.find(person=>person.id===night.seats[i])?.name??"Player "+(i+1));
  const apple=game==="snake";
  const Unit=apple?Apple:Star;
  const setting=position.game==="merge"?"Goal "+position.target:position.speed;
  return <main className="watch-race" data-game={game}>
    <header className="watch-title">
      <h1>{games[game].title}</h1>
      <p role="status">
        {winner?<><Trophy fill="var(--gold)"/>{players[winner-1]} wins!</>:draw?"It’s a tie!":<strong><Eye/>Watching</strong>}
        <i/>Round {round}<i/><span>{setting}</span>
      </p>
    </header>
    <div className="watch-feeds" key={[room.code,night?.stage,game,round,position.seed].join(".")}>
      {sides.map(side=>{
        const run=runs[side];
        const won=winner===side+1;
        const left=MERGE_LIMIT-run.ticks;
        const status=won?"Winner":run.over?"Finished":!run.ticks?"Ready":
          game==="merge"?left+(left===1?" move left":" moves left"):"In play";
        return <section key={side} className="watch-feed" data-seat={side+1} aria-label={players[side]}>
          <div className="watch-score">
            <h2 title={players[side]}>{players[side]}</h2>
            <span>{won && <Trophy size={16} fill="var(--gold)"/>}{status}</span>
            <b>
              {game!=="rally" && <Unit size={18} fill={apple?"#ff7662":"var(--gold)"}/>}
              <span className="sr-only">Score </span>{run.score}
              {game==="rally" && <small>pts</small>}
            </b>
          </div>
          <div className={"watch-board"+(game==="merge"?" merge-match":"")}>
            <Feed room={room} side={side}/>
          </div>
        </section>;
      })}
    </div>
  </main>;
}
