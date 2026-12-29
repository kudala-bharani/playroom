/// <reference types="vite/client" />
import workerUrl from "../lib/bot-worker.js?worker&url";
import { useEffect, type Dispatch, type SetStateAction } from "react";
import { chooseMove } from "../lib/bot.js";
import { advance, type LocalMatch } from "../lib/local";

// Don't let an answer from a previous position apply to an undone or new game.
export function useComputer(match: LocalMatch | null, setMatch: Dispatch<SetStateAction<LocalMatch | null>>) {
  useEffect(() => {
    const position = match?.history.at(-1);
    if (!match || !position || match.mode !== "solo" || position.turn !== 2 || position.winner || position.draw) return;
    const { difficulty } = match;
    const delay = position.game === "four" ? 720 : 510;
    let worker: Worker | undefined;
    let answer: number | null = null;
    try {
      worker = new Worker(workerUrl, { type: "module" });
      worker.onmessage = event => { answer = event.data; };
      worker.onerror = event => event.preventDefault();
      worker.postMessage({ position, difficulty });
    } catch { /* A short, bounded synchronous search also works without workers. */ }

    const timer = window.setTimeout(() => {
      const move = answer ?? chooseMove(position, difficulty);
      if (move !== null) setMatch(current => current === match ? advance(match, move) : current);
    }, delay);
    return () => { window.clearTimeout(timer); worker?.terminate(); };
  }, [match, setMatch]);
}
