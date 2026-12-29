import { useEffect, useMemo, useState } from "react";
import { CircleHelp, Plus } from "lucide-react";
import { readSession, writeSession } from "../lib/local";
import { loadWords, newWords, playWords, type WordLaunch } from "../lib/wordLocal";
import { vaultView } from "../lib/vault.js";
import { trailsView } from "../lib/trails.js";
import type { WordRoom } from "../lib/online";
import { Confirm, Dialog } from "./Dialogs";
import { playerName, roomStatus, type ArcadeActions } from "./Arcade";
import { ResultAction, StrategyTitle, useMoveSound } from "./Strategy";
import { VaultMatch } from "./VaultMatch";
import { TrailsMatch } from "./TrailsMatch";

type Props = ArcadeActions & {
  options: WordLaunch | null;
  room: WordRoom | null;
  send: (move: string) => void;
  progress: (begun: boolean) => void;
};

export default function WordMatch({ options, room, send, progress, ...actions }: Props) {
  const [match, setMatch] = useState(() => {
    if (!options) return null;
    const saved = options.resume ? loadWords(readSession(options.game), options, options.mode) : null;
    return saved ?? newWords(options, options.mode);
  });
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const position = match?.position;
  const { round, scores } = room ?? match!;
  const view = useMemo(() => room?.position ?? (position?.game === "vault" ?
    vaultView(position) : trailsView(position!)), [position, room?.position]);
  const { game, size, solo, moves, turn, draw, winner } = view;
  const { closed, message, offline } = roomStatus(room, actions);
  const done = !!winner || draw;
  const won = !!winner && !closed && (!room || winner === room.seat);
  const mine = !room || room.seat === turn;
  const obscured = actions.obscured || confirm;
  const available = !obscured && !done && mine && !closed && !actions.pending && !actions.reconnecting;
  const title = closed ? "Room closed" : done ?
    solo ? game === "trails" ? "All words found!" : winner ? "Vault opened!" : "Out of guesses" :
      draw ? "It’s a tie!" : room && won ? "You win!" : playerName(winner, room) + " wins!" :
    room && mine ? "Your turn" : playerName(turn,room) + "’s turn";
  const id = room ? [room.code,room.night?.stage,room.seat,round].join(".") :
    options!.mode + "." + round + "." + (position?.game === "vault" ? position.answer : position!.board.join(""));
  useMoveSound(moves.length, won, game === "trails" || !!view.marks.at(-1)?.includes(2));
  useEffect(() => {
    if (match) writeSession(match.position.game, JSON.stringify(match));
  }, [match]);
  useEffect(() => {
    progress(!done && (moves.length > 0 || editing));
  }, [progress, moves.length, done, editing]);

  function play(move: string) {
    if (!available) return;
    if (room) send(move);
    else setMatch(current => current && playWords(current, move));
  }
  function another() {
    if (!options || !match) return;
    setMatch(newWords(options, match.mode, match));
    setEditing(false);
    setConfirm(false);
  }
  const tools = <>
    {done || closed ? <ResultAction room={room} closed={closed} actions={{ ...actions, again: room ? actions.again : another }}/> :
      !room && <button className="tool" onClick={() => setConfirm(true)}><Plus/>New puzzle</button>}
    <button className="tool help" aria-label="How to play" onClick={actions.rules}><CircleHelp/></button>
  </>;
  const controls = { room, scores, id, tools, play, available, closed, done, won, message, title,
    offline: !closed && (offline || actions.reconnecting), obscured, editing: setEditing };
  return <main className={"strategy arcade word-match " + game + "-match"}>
    <StrategyTitle game={game} solo={solo} code={room?.code} round={round}
      setting={game === "vault" ? size + " letters" : size + " × " + size}/>
    {view.game === "vault" ? <VaultMatch key={id} view={view} {...controls}/> : <TrailsMatch key={id} view={view} {...controls}/>}
    {confirm && <Dialog close={() => setConfirm(false)}>
      <Confirm online={false} puzzle restart close={() => setConfirm(false)} proceed={another}/>
    </Dialog>}
  </main>;
}
