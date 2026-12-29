import { partyGames } from "./gameOptions.js";
import type { CurlingView } from "./curling.js";
import type { BankView } from "./bank.js";
import type { ConquestView } from "./conquest.js";
import type { AuctionView } from "./auction.js";
import type { SprintView } from "./sprint.js";
import type { EchoView } from "./echo.js";
import type { GameId } from "./local";
import type { PartyId } from "./partyTypes";
import type { SketchView } from "./sketch.js";
import type { SignalView } from "./signal.js";
import type { SyncView } from "./sync.js";
import type { TriviaView } from "./trivia.js";
import type { Game, Player, Position } from "./rules.js";
import type { Difficulty } from "./bot.js";
import type { SecretSubmission, SecretView } from "./secretWord.js";
import type { HangmanView } from "./hangman.js";
import type { AngleView } from "./angle.js";
import type { QuizView } from "./quiz.js";
import type { RallyPosition, RallySpeed } from "./rally.js";
import type { MergePosition, MergeTarget } from "./merge.js";
import type { LaddersPosition } from "./ladders.js";
import type { CheckersPosition } from "./checkers.js";
import type { ReversiPosition } from "./reversi.js";
import type { LinesView } from "./lines.js";
import type { BrainGame, DiscGame, Scores, TableGame, WordGame } from "./local";
import type { MancalaPosition } from "./mancala.js";
import type { SnakePosition, SnakeSpeed } from "./snake.js";
import type { SudokuView, SudokuLevel } from "./sudoku.js";
import type { VaultSize, VaultView } from "./vault.js";
import type { TrailsView } from "./trails.js";
import type { MemoryView } from "./memory.js";
import type { ChessPosition } from "./chess.js";
import type { BoxesPosition } from "./boxes.js";
import type { LudoPosition } from "./ludo.js";

export type Member = {
  id: number; name: string; wins: number; draws: number; played: number; watch: boolean; online: boolean; suggestion?: GameId|null;
};
export type Night = {
  host: number; me: number; lobby: boolean; keep: boolean; stage: number; completed: number;
  seats: (number|null)[]; members: Member[];
  history: {game: GameId; names: string[]; number: number; timeout: boolean}[];
};
export type GameRules = {
  level?: Difficulty; clock?: number; limit?: number; size?: number; seconds?: number; rounds?: number;
  speed?: SnakeSpeed; target?: MergeTarget;
};
export type SwitchGame = GameRules & {action:"switch"; players:number[]; bots:number; game:GameId};
export type NightCommand = SwitchGame | {action:"role"; watch:boolean} | {action:"name"; name:string}
  | {action:"suggest"; game:GameId|null} | {action:"remove"; member:number}
  | {action:"rules"; clock:number; limit:number} | {action:"lobby" | "claim"};
type RoomBase = {
  live?:boolean;
  night?: Night;
  serverTime?: number;
  offset?: number;
  deadline?: number;
  timedOut?: number;
  seriesOver?: boolean;
  needsLineup?: boolean;
  rules?: GameRules;
  code: string;
  token: string;
  status: "waiting" | "playing" | "ended" | "closed";
  version: number;
  round: number;
  expiresAt: number;
};
type PairRoom = RoomBase & {
  seat: Player;
  scores: Scores;
  rematch: [boolean, boolean];
  online: [boolean, boolean];
  left: 0 | Player;
};

export type ClassicRoom = PairRoom & { game: Game; position: Position };
export type MancalaRoom = PairRoom & { game: "mancala"; position: MancalaPosition };
export type SnakeRoom = PairRoom & { game: "snake"; position: SnakePosition };
export type SudokuRoom = PairRoom & { game: "sudoku"; position: SudokuView };
export type WordRoom = PairRoom & (
  { game: "vault"; position: VaultView } | { game: "trails"; position: TrailsView }
);
export type WordOptions = { game: WordGame; size: VaultSize };
export type TimedOptions = { game: "snake"; speed: SnakeSpeed } | { game: "sudoku"; level: SudokuLevel };
export type ArcadeOptions = TimedOptions | WordOptions;
export type BrainRoom = PairRoom & (
  { game: "hangman"; position: HangmanView } | { game: "angle"; position: AngleView } |
  { game: "quiz"; position: QuizView }
);
export type RallyRoom = PairRoom & { game: "rally"; position: RallyPosition };
export type MergeRoom = PairRoom & { game: "merge"; position: MergePosition };
export type RaceRoom = RallyRoom | MergeRoom;
export type RaceOptions = { game: "rally"; speed: RallySpeed } | { game: "merge"; target: MergeTarget };
export type BrainOptions = { game: BrainGame; level: Difficulty } | { game: "hangman"; count: number };
export type TurnMove = number | string | SecretSubmission;
export type QuickOptions = BrainOptions | RaceOptions;
export type DiscRoom = PairRoom & (
  { game: "checkers"; position: CheckersPosition } | { game: "reversi"; position: ReversiPosition }
);
export type LinesRoom = PairRoom & { game: "lines"; position: LinesView };
export type ChessRoom = PairRoom & {
  game: "chess";
  position: ChessPosition;
  offer: 0 | Player;
  ending: "agreement" | "resign" | null;
};
export type TableSeats = { count: number; bots: number; size?: number };
type TableBase = RoomBase & TableSeats & {
  seat: number;
  joined: number;
  botSeats: number[];
  occupied: boolean[];
  scores: number[];
  rematch: boolean[];
  online: boolean[];
  left: number;
};

export type LudoRoom = TableBase & { game: "ludo"; position: LudoPosition };
export type BoxesRoom = TableBase & { game: "boxes"; position: BoxesPosition };
export type MemoryRoom = TableBase & { game: "memory"; position: MemoryView };
export type LaddersRoom = TableBase & { game: "ladders"; position: LaddersPosition };
export type HangmanRoom = TableBase & { game: "hangman"; position: SecretView };
export type TurnRoom = BrainRoom | DiscRoom | LinesRoom | LaddersRoom | HangmanRoom;
export type PackRoom = TurnRoom | RaceRoom;
export type TableRoom = LudoRoom | BoxesRoom | MemoryRoom | LaddersRoom | HangmanRoom;
export type Room = ClassicRoom | ChessRoom | MancalaRoom | TableRoom | SnakeRoom | SudokuRoom | WordRoom | PackRoom;

export type PartyRoom = TableBase & (
  {game:"curling"; position:CurlingView} |
  {game:"bank"; position:BankView} |
  {game:"conquest"; position:ConquestView} |
  {game:"auction"; position:AuctionView} |
  {game:"sprint"; position:SprintView} |
  {game:"echo"; position:EchoView} |
  {game:"sketch"; position:SketchView} | {game:"signal"; position:SignalView} |
  {game:"sync"; position:SyncView} | {game:"trivia"; position:TriviaView}
);
export type LobbyRoom = RoomBase & {
  game:"lobby"; position:{game:"lobby";turn:0}; seat:number; online:boolean[]; rematch:boolean[];
};
export type Session = Room | PartyRoom | LobbyRoom;
export type PartyOptions = GameRules & { game: PartyId; count:number; bots:number };
export function isPartyRoom(room: Session | null): room is PartyRoom {
  return !!room && partyGames.includes(room.game);
}

export type Message = (
  | ({ action:"create"; requestId:string } & (PartyOptions | {game:"lobby"; name:string}))
  | ({ code:string; token:string; version:number; round:number } & NightCommand)
  | ({ action: "create"; requestId: string } & (ArcadeOptions | QuickOptions))
  | { action: "create"; game: Game | "chess" | "mancala" | "lines" | DiscGame; requestId: string }
  | ({ action: "create"; game: TableGame; requestId: string } & TableSeats)
  | { action: "join"; code: string; requestId: string; name?:string; watch?:boolean }
  | ({ code: string; token: string } & (
    { action: "sync" | "leave"; since?:number } |
    { action: "roll"; version: number; round?: number } |
    { action: "fill" | "offer" | "accept" | "decline" | "resign"; version: number } |
    { action: "move"; move: unknown; version: number; round?: number } |
    { action: "rematch"; round: number }
  ))) & { night?:boolean; stage?:number };

export function normalizeCode(input: string) {
  let code = input;
  if (/^https?:/i.test(input.trim())) {
    try { code = new URL(input).searchParams.get("room") || ""; } catch { return ""; }
  }
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

// crypto.randomUUID is only exposed to pages in a secure context. The fallback
// allows testing on a phone using an HTTP development server on the LAN.
export function newRequest() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export class RoomError extends Error {
  constructor(public kind: string, message: string, public room?: Session) { super(message); }
}

type Presence = {unchanged:true; version:number; serverTime:number; expiresAt:number; members:boolean[]};

export const roomEndpoint = import.meta.env?.VITE_ROOMS_URL || "/api/rooms";

export async function requestRoom(body: Message, signal?: AbortSignal, cached?:Session,
  updates?:import("./roomUpdates").Updates): Promise<Session> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timeout = window.setTimeout(cancel, 8500);
  signal?.addEventListener("abort", cancel, {once: true});
  try {
    if (signal?.aborted) controller.abort();
    const sent = Date.now();
    const streamed = updates ? await updates.read(body,controller.signal) : undefined;
    const response = streamed ?? await fetch(roomEndpoint, {
      referrerPolicy: "no-referrer",
      credentials: "omit",
      redirect: "error",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
      keepalive: body.action === "leave",
      cache: "no-store",
    });
    const result = await response.json() as Session | Presence | { error: string; message: string; room?: Session };
    const live = response.headers.get("Playroom-Updates") === "websocket-v1";
    if ("error" in result) {
      if (result.room) result.room.live = live;
      if (result.room?.serverTime) result.room.offset = result.room.serverTime - Math.round((sent+Date.now())/2);
      throw new RoomError(result.error, result.message, result.room);
    }
    if ("unchanged" in result) {
      if (!cached?.night || cached.version !== result.version || cached.night.members.length !== result.members.length) {
        throw new Error("Missing cached room");
      }
      const night = {...cached.night, members:cached.night.members.map((member,i)=>({...member,online:result.members[i]}))};
      const online = cached.online.map((_,i)=> {
        if ("botSeats" in cached && cached.botSeats.includes(i+1)) return true;
        return !!night.members.find(m=>m.id===night.seats[i])?.online && (!("left" in cached) || cached.left!==i+1);
      });
      return {...cached,night,online,expiresAt:result.expiresAt,serverTime:result.serverTime,
        offset:result.serverTime-Math.round((sent+Date.now())/2)} as Session;
    }
    if (!response.ok || !result?.position || !result.token) throw new Error("Invalid response");
    result.live = live;
    if (result.serverTime) result.offset = result.serverTime - Math.round((sent+Date.now())/2);
    return result;
  } catch (error) {
    if (error instanceof RoomError) throw error;
    throw new RoomError("network", "Couldn’t reach the room. Check your connection and try again.");
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
  }
}

export function roomName(room:Session,seat:number,short=true,fallback="Friend") {
  const n=room.night;
  const p=n?.members.find(m=>m.id===n.seats[seat-1]);
  if (room.seat===seat) return "You";
  if (n && p && (n.keep || !room.seat || p.name!=="Player "+p.id)) {
    const letters=Array.from(p.name);
    return short && letters.length>10 ? letters.slice(0,9).join("").trimEnd()+"…" : p.name;
  }
  return fallback;
}
