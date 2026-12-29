import { roomName } from "../lib/online";
import { CircleHelp, MousePointerClick, RotateCcw, SquareCheck, Trophy, Undo2 } from "lucide-react";
import { canUndoBoxes, type LocalBoxes } from "../lib/boxesLocal";
import type { BoxesRoom } from "../lib/online";
import { botPositions, seatName } from "../lib/seats.js";
import { BoxesBoard, bordering } from "./BoxesBoard";
import { TableScores, TableProgress } from "./TableScores";
import { Confetti } from "./Match";
import { StrategyTitle, TurnNotice, ResultAction, useMoveSound, type MatchActions } from "./Strategy";

export function BoxesRules({ close }: { close:()=>void }) {
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>Claim the most boxes to win.</p>
    <ul className="rules boxes-rules">
      <li><MousePointerClick/><span>Tap a line, drag between neighboring dots, or tap two dots in a row or column.</span></li>
      <li><SquareCheck/><span>Draw the fourth side of a box to claim it. One line can complete two boxes.</span></li>
      <li><RotateCcw/><span>Score a box and <b>go again</b>. Keep playing until a line earns no points.</span></li>
      <li><Trophy/><span>Once every line is drawn, compare your totals. Equal top scores mean a tie.</span></li>
    </ul>
    <p className="keyboard-hint">Use the arrow keys to find an open line and Enter to draw it.</p>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}

interface Props extends MatchActions {
  local:LocalBoxes|null;
  room:BoxesRoom|null;
  act:(edge:number)=>void;
}

export function BoxesMatch(props:Props) {
  const { local,room,act,undo,again,rules,pending,reconnecting,error,expired } = props;
  const { position, round, scores, bots } = room || local!;
  const { winner,draw,count,points,turn,size,last,edges,cells,moves } = position;
  const solo = local?.mode === "solo";
  const seat = room?.seat ?? (solo ? 1 : 0);
  const botSeats = room?.botSeats ?? botPositions(count,bots);
  const names = scores.map((_,i)=>room && !botSeats.includes(i+1) ? roomName(room,i+1,true,"Player "+(i+1)) : seatName(i+1,seat,botSeats));
  const mine = !botSeats.includes(turn) && (!seat && !room || turn===seat);
  const closed = room?.status === "closed" || expired;
  const finished = !!winner || draw;
  const enabled = !closed && !finished && !pending && !reconnecting && mine;
  const celebrate = !!winner && !closed && (!seat || seat===winner);
  const earned = bordering(last,size).filter(i=>cells[i]).length;
  const votes = room?.rematch.filter(Boolean).length ?? 0;
  const away = room && !room.online[turn-1] && !closed && !finished;
  const title = closed ? expired ? "Room expired" : "Room closed" :
    winner ? winner===seat ? "You win!" : names[winner-1]+" wins!" :
    draw ? "It’s a tie!" : turn===seat ? "Your turn" : names[turn-1]+"’s turn";
  const detail = closed ? room?.left ? names[room.left-1]+" left the game" : "Start a new room to continue" :
    reconnecting ? "Reconnecting…" : error || (
      finished ? votes ? votes+" of "+(count-bots)+" ready to play again" : draw ? "Shared lead with "+Math.max(...points)+" boxes" :
        points[winner-1]+" of "+size**2+" boxes" :
      pending ? "Drawing line…" : away ? "Waiting for "+names[turn-1]+" to reconnect" :
      earned ? (earned===2 ? "Double box!" : "Box claimed!") + (mine ? " Go again" : " Extra turn") :
      !mine ? botSeats.includes(turn) ? "Thinking…" : "Choosing a line…" : "Tap a line or connect two dots"
    );
  useMoveSound(moves.length,celebrate,earned>0);
  return (
    <main className="strategy boxes-match">
      <StrategyTitle game="boxes" code={room?.code} solo={solo} difficulty={local?.difficulty} round={round}/>
      <div className="strategy-stage">
        <div className="boxes-frame">
          <BoxesBoard position={position} enabled={enabled} play={act}/>
        </div>
        {celebrate && <Confetti/>}
      </div>
      <div className="strategy-rail">
        <TableScores names={names} points={points} scores={scores} online={room?.online}
          active={turn} finished={finished} closed={closed} unit="boxes"/>
        <TurnNotice title={title} detail={detail} win={!!winner && !closed} offline={!!away}/>
        {!finished && !closed && <TableProgress points={points} total={cells.length} unit="boxes"
          detail={edges.length-moves.length + (moves.length===edges.length-1 ? " line left" : " lines left")}/>}
        <div className="strategy-tools">
          {(finished || closed) && <ResultAction room={room} closed={closed} actions={props}/>}
          {local && !finished && <>
            <button className="tool" disabled={!canUndoBoxes(local)} onClick={undo}><Undo2/>Undo</button>
            <button className="tool" onClick={again}><RotateCcw/>Restart</button>
          </>}
          <button className="tool" onClick={rules}><CircleHelp/>How to play</button>
        </div>
      </div>
    </main>
  );
}
