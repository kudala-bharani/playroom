import { roomName } from "../lib/online";
import { useRecord } from "./useRecord";
import { useEffect, useState, type KeyboardEvent } from "react";
import { Award, CircleHelp, Copy, MousePointerClick, RotateCcw, Trophy } from "lucide-react";
import { memoryView, type MemoryView } from "../lib/memory.js";
import type { MemoryRoom } from "../lib/online";
import type { LocalMemory } from "../lib/pocketLocal";
import { botPositions, seatName } from "../lib/seats.js";
import { BoxMark } from "./BoxMark";
import { Confetti } from "./Match";
import { MemoryBack, MemoryFace, foodNames, foodColors } from "./PocketArt";
import { StrategyTitle, TurnNotice, ResultAction, useMoveSound, type MatchActions } from "./Strategy";
import { TableProgress, TableScores } from "./TableScores";

export function MemoryRules({ close }: { close:()=>void }) {
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>Find the matching snacks.</p>
    <ul className="rules boxes-rules">
      <li><MousePointerClick/><span>Turn over two cards. Each pair of flips counts as one try.</span></li>
      <li><Copy/><span>If the pictures match, claim the pair and <b>go again</b>.</span></li>
      <li><RotateCcw/><span>Missed pairs turn back over. Remember where they were! The next player goes.</span></li>
      <li><Trophy/><span>Find the most pairs to win. When you play alone, aim for the fewest tries. Each deck size has its own record on this device.</span></li>
    </ul>
    <p className="keyboard-hint">Move with the arrow keys and press Enter to flip.</p>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}

function navigate(e: KeyboardEvent<HTMLButtonElement>, index: number) {
  const grid = e.currentTarget.parentElement!;
  const n = grid.childElementCount;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
  const offset = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 :
    e.key === "ArrowUp" ? -cols : e.key === "ArrowDown" ? cols : 0;
  if (!offset && e.key !== "Home" && e.key !== "End") return;
  e.preventDefault();
  const next = e.key === "Home" ? 0 : e.key === "End" ? n-1 : (index + n + offset) % n;
  (grid.children[next] as HTMLButtonElement).focus({ preventScroll: true });
}

// The card back is identical for all hidden tiles. Retain a previously shown
// picture just long enough for a closing flip, then unmount it.
function Face({ id }: { id: number }) {
  const [previous, setPrevious] = useState(id);
  if (id !== -1 && previous !== id) setPrevious(id);
  useEffect(() => {
    if (id !== -1 || previous === -1) return;
    const timer = window.setTimeout(() => setPrevious(-1), 210);
    return () => window.clearTimeout(timer);
  }, [id, previous]);
  const shown = id < 0 ? previous : id;
  return <span className="snack-front" style={{ backgroundColor: foodColors[shown] }}>
    {shown >= 0 && <MemoryFace id={shown}/>}
  </span>;
}

function Deck({ position, names, enabled, flip }: {
  position: MemoryView; names: string[]; enabled: boolean; flip: (tile:number)=>void;
}) {
  const { size, owners, faces, open, last } = position;
  const [focus, setFocus] = useState(0);
  return <div className="snack-deck" data-pairs={size} role="group" aria-label="Memory cards">
    {faces.map((face, i) => {
      const up = face >= 0;
      const owner = owners[i];
      const legal = enabled && !up;
      const label = "Card " + (i+1) + ", " + (up ? foodNames[face] : "face down") +
        (owner ? ", matched by " + names[owner-1] : "");
      return <button key={i} className="snack" data-tile={i}
        data-state={owner ? "matched" : open.includes(i) ? "open" : "down"}
        data-latest={owner && face === faces[last] ? "true" : undefined}
        aria-label={label} aria-disabled={!legal} tabIndex={focus === i ? 0 : -1}
        onFocus={() => setFocus(i)} onKeyDown={e => navigate(e, i)} onClick={() => { if (legal) flip(i); }}>
        <span className="snack-flip" aria-hidden>
          <span className="snack-back"><MemoryBack/></span>
          <Face id={face}/>
        </span>
        {owner > 0 && names.length > 1 && <span className="snack-owner"><BoxMark seat={owner} tile/></span>}
      </button>;
    })}
  </div>;
}

interface Props extends Omit<MatchActions, "undo"> {
  local: LocalMemory | null;
  room: MemoryRoom | null;
  act: (tile: number) => void;
}

export function MemoryMatch(props: Props) {
  const { local, room, act, again, rules, pending, reconnecting, error, expired } = props;
  const { round, scores, bots } = room || local!;
  const position = room?.position ?? memoryView(local!.position);
  const { winner, draw, count, points, turn, size, last, owners, faces, open, attempts, flips } = position;
  const solo = local?.mode === "solo";
  const practice = count === 1;
  const seat = room?.seat ?? (solo ? 1 : 0);
  const botSeats = room?.botSeats ?? botPositions(count, bots);
  const names = scores.map((_,i) =>room && !botSeats.includes(i+1) ? roomName(room,i+1,true,"Player "+(i+1)) : seatName(i+1, seat, botSeats));
  const mine = !botSeats.includes(turn) && (!seat && !room || turn === seat);
  const closed = room?.status === "closed" || expired;
  const finished = !!winner || draw;
  const missed = open.length === 2;
  const matched = !!owners[last];
  const enabled = !closed && !finished && !pending && !reconnecting && !missed && mine;
  const celebrate = !!winner && !closed && (!seat || seat === winner);
  const votes = room?.rematch.filter(Boolean).length ?? 0;
  const away = room && !room.online[turn-1] && !closed && !finished;
  const best = useRecord("playroom.memory.best." + size, practice && finished ? attempts : null, true, size);
  const tries = attempts + (attempts === 1 ? " try" : " tries");
  const active = names[turn-1];
  const title = closed ? expired ? "Room expired" : "Room closed" :
    practice && winner ? attempts === size ? "Perfect round!" : "All pairs found!" :
    winner ? winner === seat ? "You win!" : names[winner-1] + " wins!" :
    draw ? "It’s a tie!" : missed ? "No match" :
    practice ? matched ? "It’s a match!" : open.length ? "Find its match" : "Find the pairs" :
    turn === seat ? "Your turn" : active + "’s turn";
  const detail = closed ? room?.left ? names[room.left-1] + " left the game" : "Start a new room to continue" :
    reconnecting ? "Reconnecting…" : error || (
      finished ? votes ? votes+" of "+(count-bots)+" ready to play again" :
        practice ? size+" pairs in "+tries : (draw ? "Shared lead • " : "")+Math.max(...points)+" of "+size+" pairs" :
      pending ? "Flipping card…" :
      missed ? foodNames[faces[open[0]]] + " and " + foodNames[faces[open[1]]].toLowerCase() :
      away ? "Waiting for "+active+" to reconnect" :
      matched ? (practice ? "Keep going!" : (mine ? "Pair claimed! Go again" : "Pair claimed! Extra turn")) :
      open.length === 1 ? foodNames[faces[open[0]]] + (mine ? " • Flip one more card" : " • One card to go") :
      mine ? "Flip two cards to find a match" : "Choosing a card…"
    );
  useMoveSound(flips, celebrate, matched);
  return <main className="strategy memory-match">
    <StrategyTitle game="memory" code={room?.code} solo={solo} difficulty={bots ? local?.difficulty : undefined} round={round}/>
    <div className="strategy-stage">
      <Deck key={size+"-"+round} position={position} names={names} enabled={enabled} flip={act}/>
      {celebrate && <Confetti/>}
    </div>
    <div className="strategy-rail">
      {practice ? <section className="snack-record" aria-label="Your score">
        <span><strong>{attempts}</strong>Tries</span>
        <span><strong><Award size={26}/>{best ?? "–"}</strong>Best</span>
      </section> : <TableScores names={names} scores={scores} points={points} online={room?.online}
        finished={finished} closed={closed} active={turn} unit="pairs"/>}
      <TurnNotice title={title} detail={detail} win={!!winner && !closed} offline={!!away}/>
      {!finished && !closed && <TableProgress points={points} total={size} unit="pairs"
        detail={practice ? (size-points[0]) + " left" : tries}/>}
      <div className="strategy-tools">
        {(finished || closed) && <ResultAction room={room} closed={closed} actions={props}/>}
        {local && !finished && <button className="tool" onClick={again}><RotateCcw/>Restart</button>}
        <button className="tool" onClick={rules}><CircleHelp/>How to play</button>
      </div>
    </div>
  </main>;
}
