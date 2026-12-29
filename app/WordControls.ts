import type { ReactNode } from "react";
import type { Scores } from "../lib/local";
import type { WordRoom } from "../lib/online";

export type WordControls = {
  room: WordRoom | null;
  scores: Scores;
  id: string;
  tools: ReactNode;
  play: (move: string) => void;
  available: boolean;
  closed: boolean;
  done: boolean;
  won: boolean;
  message: string;
  title: string;
  offline: boolean;
  obscured: boolean;
  editing: (inProgress: boolean) => void;
};
