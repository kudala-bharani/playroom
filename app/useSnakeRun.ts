import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { readSession, writeSession } from "../lib/local";
import { snakeTick, type Direction, type SnakeRun } from "../lib/snake.js";
import type { SnakeRoom } from "../lib/online";

type Trail = { start: number; steps: string };
const cache = "snake.trail";

function readTrail(id: string): Trail | null {
  if (!id) return null;
  try {
    const data = JSON.parse(readSession(cache) ?? "null");
    if (data?.id === id && Number.isSafeInteger(data.start) && data.start >= 0 &&
        typeof data.steps === "string" && /^[0-3]{1,64}$/.test(data.steps)) return data;
  } catch {}
  return null;
}

// A reply can arrive while the player is already taking the next turn.
// Apply only the suffix that the room hasn't acknowledged. A conflicting
// seat (e.g. a duplicate tab) or damaged session must yield to the room.
function predicted(run: SnakeRun, trail: Trail | null) {
  if (run.over || !trail || trail.start > run.ticks) return { run, steps: "" };
  const committed = run.ticks - trail.start;
  if (committed && !run.recent.endsWith(trail.steps.slice(0, committed))) return { run, steps: "" };
  const steps = trail.steps.slice(committed);
  let current = run;
  for (const direction of steps) {
    const next = snakeTick(current, Number(direction) as Direction);
    if (!next) return { run, steps: "" };
    current = next;
  }
  return { run: current, steps };
}

export function useSnakeRun(server: SnakeRun, room: SnakeRoom | null, moving: boolean,
  send: (command: string) => Promise<void>, busy: boolean, error: string, closed: boolean) {
  const id = room ? [room.code, room.round, room.seat, room.position.seed].join(".") : "";
  const [trail, setTrail] = useState(() => readTrail(id));
  const { run, steps } = useMemo(() => predicted(server, trail), [server, trail]);
  const start = server.ticks;
  const transmitting = !busy && !closed && !!id && !!steps && (!moving || run.over || steps.length >= 4);
  const submit = useEffectEvent(() => { void send(start + ":" + steps); });

  useEffect(() => {
    if (!id) return;
    writeSession(cache, !closed && steps ? JSON.stringify({ id, start, steps }) : undefined);
  }, [closed, id, start, steps]);

  useEffect(() => {
    if (!transmitting) return;
    if (!error) { submit(); return; }
    const delay = window.setTimeout(() => submit(), 1500);
    return () => window.clearTimeout(delay);
  }, [transmitting, error, start, steps]);

  function advance(direction: Direction) {
    if (run.over || steps.length >= 64) return;
    setTrail({ start, steps: steps + direction });
  }
  return { run, advance, backlog: steps.length };
}
