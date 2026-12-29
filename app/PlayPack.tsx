import { lazy, Suspense } from "react";
import { games, isPackGame, type PackGame } from "../lib/local";
import type { PackRoom, Room, TurnMove } from "../lib/online";
import type { PackLaunch } from "../lib/launch";
import type { ArcadeActions } from "./Arcade";

const loadRally = () => import("./RallyMatch").then(module => ({ default: module.RallyMatch }));
const loadMerge = () => import("./MergeMatch").then(module => ({ default: module.MergeMatch }));
const loadTurn = () => import("./PackMatch");
const Rally = lazy(loadRally);
const Merge = lazy(loadMerge);
const Turn = lazy(loadTurn);

export function warmPack(game: PackGame) {
  const requested = game === "rally" ? loadRally() : game === "merge" ? loadMerge() : loadTurn();
  void requested.catch(() => {}); // The game screen owns retries via the error boundary.
}

export function isPackRoom(room: Room | null): room is PackRoom {
  return !!room && isPackGame(room.game);
}

type Props = ArcadeActions & {
  options: PackLaunch | null;
  room: PackRoom | null;
  play: (move: TurnMove) => Promise<void>;
  progress: (started: boolean) => void;
};

export function PlayPack({ options, room, ...actions }: Props) {
  const game = room?.game ?? options!.game;
  const key = room ? [room.code, room.round].join(".") : [game, options!.mode].join(".");
  const mode = options?.mode ?? "online";
  const resume = options?.resume ?? true;
  return <Suspense fallback={<main className="waiting" role="status">Loading {games[game].title}…</main>}>
    {room?.game === "rally" || options?.game === "rally" ?
      <Rally {...actions} key={key} mode={mode} resume={resume} room={room?.game === "rally" ? room : null}
        speed={room?.game === "rally" ? room.position.speed : options?.game === "rally" ? options.speed : "classic"}/> :
     room?.game === "merge" || options?.game === "merge" ?
      <Merge {...actions} key={key} mode={mode} resume={resume} room={room?.game === "merge" ? room : null}
        target={room?.game === "merge" ? room.position.target : options?.game === "merge" ? options.target : 2048}/> :
      <Turn {...actions} key={key} options={options} room={room}/>}
  </Suspense>;
}
