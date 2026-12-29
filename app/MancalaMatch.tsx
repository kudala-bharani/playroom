import { roomName } from "../lib/online";
import { useState } from "react";
import { CircleHelp, HandCoins, MoveRight, RotateCcw, Trophy, Undo2 } from "lucide-react";
import { stepMancala } from "../lib/mancala.js";
import { canUndoMancala, type LocalMancala } from "../lib/pocketLocal";
import type { MancalaRoom } from "../lib/online";
import { Confetti } from "./Match";
import { SowBoard, useSowing } from "./SowBoard";
import { StrategyTitle, TurnNotice, ResultAction, type MatchActions } from "./Strategy";

export function MancalaRules({ close }: { close:()=>void }) {
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>Collect the most stones in your store.</p>
    <ul className="rules boxes-rules">
      <li><MoveRight/><span>Choose a pit on your row. Its stones drop one by one around the board, following the arrows and skipping the other store.</span></li>
      <li><RotateCcw/><span>Drop your last stone in your own store to <b>go again</b>.</span></li>
      <li><HandCoins/><span>Land in an empty pit on your side to capture the stones directly opposite, plus your last stone. The opposite pit must contain stones.</span></li>
      <li><Trophy/><span>Once either row is empty, the other player takes the stones left on their side. The larger store wins. A 24–24 finish is a draw.</span></li>
    </ul>
    <p className="keyboard-hint">Hover or use the arrow keys to preview. Tap a pit or press Enter to play.</p>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}

interface Props extends MatchActions {
  local: LocalMancala | null;
  room: MancalaRoom | null;
  act: (pit: number) => void;
}

export function MancalaMatch(props: Props) {
  const { local, room, act, undo, again, rules, pending, reconnecting, error, expired } = props;
  const { position, scores, round } = room || local!;
  const { winner, draw, extra, captured, board } = position;
  const [hovered, preview] = useState(-1);
  const solo = local?.mode === "solo";
  const seat = room?.seat ?? (solo ? 1 : 0);
  const near = seat || 1;
  const names = [1,2].map(i=>room ? roomName(room,i,true,"Player "+i) : i === seat ? "You" : solo ? "Computer" : "Player " + i);
  const closed = room?.status === "closed" || expired;
  const won = !!winner && !closed && (!seat || seat === winner);
  const frame = useSowing(position, round, won);
  const turn = frame?.turn ?? position.turn;
  const mine = (!seat && !room) || turn === seat;
  const finished = !frame && (!!winner || draw);
  const enabled = !frame && mine && !closed && !finished && !pending && !reconnecting;
  const celebrate = finished && won;
  const waiting = room && room.rematch[room.seat-1];
  const away = room && !room.online[turn-1] && !closed && !finished;
  const hint = enabled && hovered >= 0 ? stepMancala(position, hovered) : null;
  const active = names[turn-1];
  const title = closed ? expired ? "Room expired" : "Room closed" :
    finished ? draw ? "It’s a draw!" : winner === seat ? "You win!" : names[winner-1]+" wins!" :
    seat === turn ? "Your turn" : active + "’s turn";
  const detail = closed ? room?.left ? names[room.left-1] + " left the game" : "Start a new room to continue" :
    reconnecting ? "Reconnecting…" : error || (
      finished ? waiting ? "Waiting for a rematch" : room?.rematch.some(Boolean) ? "Rematch requested" :
        room?.timedOut ? "Time’s up" : Math.max(board[6],board[13]) + "–" + Math.min(board[6],board[13]) + " stones" :
      pending ? "Sending move…" : away ? "Waiting for "+active+" to reconnect" :
      frame ? frame.next >= 0 ? "Sowing stones…" : captured ? "Capturing "+captured+" stones!" : "Last stone" :
      hint ? hint.captured ? "Capture "+hint.captured+" stones" : hint.extra ? "Land in your store • Go again" :
        "Sow "+board[hovered]+(board[hovered] === 1 ? " stone" : " stones") :
      extra ? mine ? "Last stone in your store! Go again" : active+" gets another turn" :
      captured ? names[2-turn]+" captured "+captured+" stones" :
      !mine ? solo ? "Thinking…" : "Choosing a pit…" :
      "Choose a pit on the " + (turn === near ? "bottom" : "top") + " row"
    );
  return <main className="mancala-match">
    <StrategyTitle game="mancala" code={room?.code} solo={solo} difficulty={local?.difficulty} round={round}/>
    <TurnNotice title={title} detail={detail} win={finished && !!winner && !closed} offline={!!away}/>
    <div className="sow-zone">
      <SowBoard position={position} frame={frame} enabled={enabled} near={near} names={names}
        scores={scores} online={room?.online} closed={closed} play={act} hovered={hovered} preview={preview}/>
      {celebrate && <Confetti/>}
    </div>
    <div className="strategy-tools">
      {(finished || closed) && <ResultAction room={room} closed={closed} actions={props}/>}
      {local && !finished && <>
        <button className="tool" disabled={!canUndoMancala(local)} onClick={undo}><Undo2/>Undo</button>
        <button className="tool" onClick={again}><RotateCcw/>Restart</button>
      </>}
      <button className="tool" onClick={rules}><CircleHelp/>How to play</button>
    </div>
  </main>;
}
