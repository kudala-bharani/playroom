import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { CircleHelp, RotateCcw } from "lucide-react";
import { readSession, writeSession } from "../lib/local";
import {
  anotherRace, loadPendingRace, loadRace, playRace, predictedRace, raceOver, saveRace, startRace,
  type PendingRace, type RacePosition,
} from "../lib/rallyLocal";
import type { RaceOptions, RaceRoom } from "../lib/online";
import { DuelScores, playerName, roomStatus } from "./Arcade";
import { Confirm, Dialog } from "./Dialogs";
import { ResultAction } from "./Strategy";
import { useRecord } from "./useRecord";
import type { RaceControls } from "./PackControls";

type RaceRunFor<Game extends RaceOptions["game"]> = Extract<RacePosition, {game:Game}>["runs"][number];

// Road Rally and Merge 2048 use the same independent-run protocol. Each
// player can move immediately while a prior batch is on its way to the room.
export function useRaceSession<Options extends RaceOptions>(
  options: Options, controls: RaceControls & { room: RaceRoom | null },
) {
  const { game } = options;
  const { mode, room, resume, progress, play, pending, reconnecting, error } = controls;
  const [local,setLocal] = useState(() => {
    if (mode === "online") return null;
    const saved = resume ? loadRace(readSession(game), options, mode) : null;
    return saved ?? startRace(options, mode);
  });
  const [confirm,setConfirm] = useState(false);
  const { round, position, scores } = room ?? local!;
  const { closed, message, offline } = roomStatus(room, controls);
  const { runs, seed, turn, solo, winner, draw } = position;
  const done = raceOver(position);
  const seat = room?.seat ?? (done && !solo ? position.starter === 1 ? 2 : 1 : turn);
  const server = runs[seat - 1];
  const other = runs[2 - seat] as RaceRunFor<Options["game"]>;
  const key = [game, room?.code ?? mode, round, seat, seed].join(".");
  const cache = game + ".trail";
  const [trail,setTrail] = useState<PendingRace | null>(() => room ? loadPendingRace(readSession(cache),key) : null);
  const prediction = useMemo(() => predictedRace(server, trail), [server, trail]);
  const { digits } = prediction;
  const run = prediction.run as RaceRunFor<Options["game"]>;
  const tick = server.ticks;
  const won = !closed && (solo ? run.won : !!winner && (!room || winner === seat));
  const started = !!run.ticks || !!other.ticks;
  const blocked = controls.obscured || confirm || closed || reconnecting || !!error || digits.length >= 64;
  const active = !blocked && !run.over;
  const handoff = !room && !solo && other.over && !run.ticks;
  const watching = !!room && !closed && run.over && !other.over && other.ticks > 0;
  const setting = options.game === "rally" ? options.speed : options.target;
  const best = useRecord("playroom." + game + ".best." + setting, solo && run.over ? run.score : null);
  const score: [number,number] = [runs[0].score, runs[1].score];
  score[seat-1] = run.score;
  const complete = runs.map(value => value.over);
  complete[seat-1] = run.over;
  const title = closed ? "Room closed" : done ? solo ? undefined : draw ? "It’s a tie!" :
    room && won ? "You win!" : playerName(winner, room) + " wins!" : run.over ? "Run complete" :
    handoff ? "Player " + seat + " is up" : room ? "Your run" : !solo ? "Player " + seat + "’s run" : undefined;
  const spectating = watching && !message && !digits;
  const detail = message || (done && !solo ? "Final score  " + score[0] + " – " + score[1] :
    run.over && room ? digits ? "Saving your score…" : watching ? "Watching your friend’s run." : "Waiting for your friend…" :
    handoff ? "Pass the device to Player " + seat + "." : "");
  const scoreboard = !solo && <DuelScores points={score} scores={scores} room={room}
    active={!closed && !run.over ? seat : undefined} finished={complete}/>;

  useEffect(() => {
    if (local) writeSession(game, saveRace(local));
  }, [game,local]);
  useEffect(() => {
    progress(!done && started);
  }, [done,started,progress]);
  useEffect(() => {
    if (room) writeSession(cache, !closed && digits ? JSON.stringify({ id:key, start:tick, digits }) : undefined);
  }, [cache,closed,key,tick,digits,room]);

  // Send several steering samples at a time. On pause the idle timeout
  // flushes a short tail. Room version changes never reset the driver clock.
  const upload = useEffectEvent(() => { void play(tick + ":" + digits); });
  const online = !!room && !pending && !closed && !reconnecting;
  useEffect(() => {
    if (!online || !digits) return;
    const delay = error ? 1200 : game === "rally" && !run.over && digits.length < 8 ? 160 : 0;
    if (!delay) { upload(); return; }
    const timer = window.setTimeout(upload, delay);
    return () => window.clearTimeout(timer);
  }, [tick,digits,run.over,online,error,game]);

  function input(digit: number) {
    if (!active) return;
    if (room) setTrail({ start:tick, digits:digits + digit });
    else setLocal(before => before && playRace(before,seat,run.ticks,digit));
  }
  function another() {
    setLocal(before => before && anotherRace(before));
    setConfirm(false);
  }
  const toolbar = <>
    {closed || done ? <ResultAction room={room} closed={closed} actions={room ? controls : { ...controls, again:another }}/> :
      !room && <button className="tool" disabled={!started} onClick={() => setConfirm(true)}><RotateCcw/>Restart</button>}
    <button className="tool help" aria-label="How to play" onClick={controls.rules}><CircleHelp/></button>
  </>;
  const dialog = confirm && <Dialog close={() => setConfirm(false)}>
    <Confirm restart online={false} close={() => setConfirm(false)} proceed={another}/>
  </Dialog>;
  return { round, key, solo, seat, run, other, done, won, closed, title, detail, active, handoff, watching, best,
    paused:confirm || controls.obscured, spectating, offline:!closed && (offline || reconnecting),
    scoreboard, toolbar, dialog, input };
}
