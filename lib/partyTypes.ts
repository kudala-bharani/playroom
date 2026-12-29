import type { Difficulty } from "./bot.js";
import type { TableMode } from "./local";

export type PartyId = "sketch" | "signal" | "sync" | "trivia" | "curling" | "bank" | "conquest" | "auction" | "sprint" | "echo";
export type PartySettings = {
  count: number;
  botSeats: number[];
  mode: TableMode;
  seconds: number;
  rounds: number;
  level: Difficulty;
  starter: number;
};
export type PartyState = PartySettings & {
  game: PartyId;
  turn: number;
  winner: number;
  draw: boolean;
  points: number[];
  winners?: number[];
};
export type PartyProps<View> = {
  view: View;
  seat: number;
  names: string[];
  mode: TableMode;
  now: number;
  pending: boolean;
  disabled: boolean;
  send: (move: unknown) => Promise<void>;
};
