import type { ReactNode } from "react";
import type { Difficulty } from "../lib/bot.js";
import type { Scores, TableMode, TurnGame } from "../lib/local";
import type { TurnRoom } from "../lib/online";
import type { ArcadeActions } from "./Arcade";

// Only actions and the public view cross from the game shell into a board.
// Local and online rounds share the same input lock, results and game tools.
export type PackControls<G extends TurnGame = TurnGame> = {
  room: Extract<TurnRoom, { game: G }> | null;
  round: number;
  scores: G extends "ladders" ? number[] : Scores;
  title: string;
  id: string;
  tools: ReactNode;
  play: (move: number | string) => void;
  editing: (inProgress: boolean) => void;
  won: boolean;
  active: boolean;
  closed: boolean;
  done: boolean;
  message: string;
  offline: boolean;
  obscured: boolean;
  pending: boolean;
  solo: boolean;
  bots: number;
  botSeats: number[];
  difficulty: Difficulty;
};

export type RaceControls = ArcadeActions & {
  mode: TableMode;
  resume: boolean;
  play: (move: number | string) => Promise<void>;
  progress: (begun: boolean) => void;
};
