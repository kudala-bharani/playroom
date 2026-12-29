/// <reference types="vite/client" />
import workerUrl from "../lib/disc-worker.js?worker&url";
import { legalCheckers } from "../lib/checkers.js";
import { legalReversi } from "../lib/reversi.js";
import type { DiscPosition } from "../lib/discLocal.js";
import type { Difficulty } from "../lib/bot.js";

// Each request belongs to one board position. Undo, restart and leaving
// the game cancel the calculation as well as its minimum display delay.
export function requestDiscMove(position: DiscPosition, difficulty: Difficulty,
                                deliver: (move: number) => void, delay = 0) {
  const legal = position.game === "checkers" ? legalCheckers(position) : legalReversi(position).map(m => m.cell);
  const start = performance.now();
  let worker: Worker | undefined;
  let timer: number;
  let closed = false;
  const finish = (move: number | null) => {
    if (closed) return;
    closed = true;
    window.clearTimeout(timer);
    worker?.terminate();
    const answer = move !== null && legal.includes(move) ? move : legal[0];
    if (answer !== undefined) timer = window.setTimeout(() => deliver(answer),
      Math.max(0, delay - (performance.now() - start)));
  };
  const fallback = async () => {
    if (closed) return;
    worker?.terminate();
    window.clearTimeout(timer);
    timer = window.setTimeout(() => finish(null), 1500);
    try {
      const { chooseDisc } = await import("../lib/discBot.js");
      if (!closed) finish(chooseDisc(position, difficulty, Math.random, 85));
    } catch { finish(null); }
  };
  if (legal.length <= 1) finish(null);
  else {
    timer = window.setTimeout(() => void fallback(), 3200);
    try {
      worker = new Worker(workerUrl, {type: "module"});
      worker.onmessage = e => finish(e.data);
      worker.onerror = e => { e.preventDefault(); void fallback(); };
      worker.postMessage({position, difficulty});
    } catch { void fallback(); }
  }
  return () => { closed = true; window.clearTimeout(timer); worker?.terminate(); };
}
