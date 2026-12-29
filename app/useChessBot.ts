/// <reference types="vite/client" />
import workerUrl from "../lib/chess-worker.js?worker&url";
import { useEffect, type Dispatch, type SetStateAction } from "react";
import { playChess, type LocalChess } from "../lib/chessLocal";
import { legalChess } from "../lib/chess.js";

export function useChessBot(match: LocalChess | null, setMatch: Dispatch<SetStateAction<LocalChess | null>>) {
  useEffect(() => {
    if (match?.mode !== "solo") return;
    const { position, difficulty } = match;
    if (position.turn !== 2 || position.winner || position.draw) return;
    let worker: Worker | undefined;
    let canceled = false;
    let answered = false;
    const start = performance.now();
    let timer: number;
    const finish = (answer: string | null) => {
      if (canceled || answered) return;
      answered = true;
      window.clearTimeout(timer);
      worker?.terminate();
      const legal = legalChess(position);
      const move = answer && legal.includes(answer) ? answer : legal[0];
      if (!move) return;
      timer = window.setTimeout(() => {
        setMatch(current => current === match ? playChess(current, move, true) : current);
      }, Math.max(0, 570 - (performance.now() - start)));
    };
    const fallback = async () => {
      if (canceled || answered) return;
      try {
        const { chooseChess } = await import("../lib/chessBot.js");
        if (!canceled && !answered) finish(chooseChess(position, difficulty));
      } catch { finish(null); }
    };
    timer = window.setTimeout(() => void fallback(),4000);
    try {
      worker = new Worker(workerUrl,{type:"module"});
      worker.onmessage = event => finish(event.data);
      worker.onerror = event => { event.preventDefault(); void fallback(); };
      worker.postMessage({position,difficulty});
    } catch { void fallback(); }
    return () => { canceled = true; window.clearTimeout(timer); worker?.terminate(); };
  },[match,setMatch]);
}
