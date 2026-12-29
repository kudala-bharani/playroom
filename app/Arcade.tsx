import { roomName } from "../lib/online";
import { Check, Trophy } from "lucide-react";
import type { Scores } from "../lib/local";
import type { SnakeRoom, SudokuRoom, WordRoom, BrainRoom, RaceRoom, LinesRoom } from "../lib/online";
import type { MatchActions } from "./Strategy";

type DuelRoom = SnakeRoom | SudokuRoom | WordRoom | BrainRoom | RaceRoom | LinesRoom;
export type ArcadeActions = Omit<MatchActions, "undo"> & { obscured: boolean };

export function playerName(seat: number, room?: DuelRoom | null) {
  return room ? roomName(room,seat) : "Player " + seat;
}

export function DuelScores({ points, scores, room, active, finished }: {
  points: [number, number]; scores: Scores; room: DuelRoom | null; active?: number; finished?: boolean[];
}) {
  return <div className="duel-scores">
    {([1, 2] as const).map(seat =>
      <div key={seat} className={"duel-player player-" + seat} aria-current={active === seat || undefined}>
        <div>
          <strong>{playerName(seat, room)}{finished?.[seat-1] && <Check size={16} aria-label="Finished"/>}</strong>
          <span><Trophy size={13}/>{scores[seat-1]} {scores[seat-1] === 1 ? "win" : "wins"}</span>
        </div>
        <b>{points[seat-1]}</b>
      </div>)}
  </div>;
}

export function roomStatus(room: DuelRoom | null, actions: ArcadeActions) {
  const closed = actions.expired || room?.status === "closed";
  const offline = !!room && !!room.seat && !room.online[2 - room.seat];
  const waiting = !!room && room.rematch[room.seat - 1];
  const invited = !!room && room.rematch[2 - room.seat];
  const message = closed ? actions.expired ? "This room expired." : "Your friend left the room." :
    actions.reconnecting ? "Reconnecting…" : actions.error || (offline ? "Your friend is offline." :
    waiting ? "Waiting for your friend…" : invited ? "Your friend wants to play again." : "");
  return { closed, offline, message };
}
