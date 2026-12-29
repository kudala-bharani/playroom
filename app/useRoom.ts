import { useCallback, useEffect, useRef, useState } from "react";
import { readSession, writeSession } from "../lib/local";
import { newRequest, requestRoom, RoomError, type Message, type Room, type TurnMove, type ArcadeOptions, type QuickOptions, type TableSeats } from "../lib/online";
import type { Game } from "../lib/rules.js";
import type { DiscGame, TableGame } from "../lib/local";

type Entrance = ArcadeOptions | QuickOptions | { game: Game | "chess" | "mancala" | "lines" | DiscGame } | ({ game: TableGame } & TableSeats) | { code: string };

export function useRoom() {
  const [room, setRoom] = useState<Room | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [pending, setPending] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const epoch = useRef(0);
  const busy = useRef(false);
  const entrance = useRef<{ key: string; requestId: string } | undefined>(undefined);

  const reset = useCallback(() => {
    epoch.current++;
    busy.current = false;
    setRoom(null);
    setError("");
    setConnecting(false);
    setReconnecting(false);
    setPending(false);
    setExpired(false);
  }, []);

  const enter = useCallback(async (target: Entrance) => {
    if (busy.current) return false;
    reset();
    const step = epoch.current;
    busy.current = true;
    setConnecting(true);
    const key = JSON.stringify(target);
    if (key !== entrance.current?.key) entrance.current = { key, requestId: newRequest() };
    const token = "code" in target ? readSession("seat." + target.code) : null;
    // Persist a pending join before sending it. If the response is lost during
    // a reload the same request can recover the guest seat, even in a full room.
    const joinKey = "code" in target ? "joining." + target.code : null;
    const requestId = (joinKey && readSession(joinKey)) || entrance.current!.requestId;
    if (joinKey && !token) writeSession(joinKey, requestId);
    const body: Message = "game" in target
      ? { action: "create", ...target, requestId }
      : token
        ? { action: "sync", code: target.code, token }
        : { action: "join", code: target.code, requestId };

    try {
      const next = await requestRoom(body);
      if (step !== epoch.current) return false;
      entrance.current = undefined;
      if (joinKey) writeSession(joinKey);
      if (next.status === "closed") {
        writeSession("seat." + next.code);
        setError("This room has closed. Ask your friend for a new code.");
        return false;
      }
      writeSession("seat." + next.code, next.token);
      setRoom(next);
      return next.code;
    } catch (e) {
      if (step !== epoch.current) return false;
      if (joinKey && e instanceof RoomError && !["network","unavailable"].includes(e.kind)) writeSession(joinKey);
      if (e instanceof RoomError && ["not_found","unauthorized","closed"].includes(e.kind) && "code" in target) {
        writeSession("seat." + target.code);
      }
      setError(e instanceof RoomError ? e.message : "Couldn’t open the room. Try again.");
      return false;
    } finally {
      if (step === epoch.current) { busy.current = false; setConnecting(false); }
    }
  }, [reset]);

  const code = room?.code;
  const token = room?.token;
  const version = room?.version ?? 0;
  const closed = room?.status === "closed" || expired;
  // Poll quickly when an opponent is likely to move, then ease off during
  // longer pauses. Our own turn only needs occasional presence updates.
  const watchingCards = room?.game === "memory" && (room.position.open.length === 2 || room.position.turn !== room.seat);
  const cadence = room?.status === "playing"
    ? (room.game === "snake" || room.game === "rally" || room.game === "merge" ? 560 : watchingCards ? 310 : room.position.turn === room.seat ? 1900 : 360)
    : room?.status === "waiting" ? 950 : 720;

  // Responses to a slow sync can arrive after a move or a rematch. Never
  // replace a newer position, and let a pending action own the next update.
  const accept = useCallback((next: Room) => {
    setRoom(prev => {
      if (!prev || next.code !== prev.code || next.version < prev.version) return prev;
      if (prev.version === next.version && prev.online.every((v, i) => next.online[i] === v)) return prev;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!code || !token || closed) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    let polling = false;
    let unloading = false;
    let failures = 0;
    const start = Date.now();
    const poll = async () => {
      if (polling || unloading || signal.aborted) return;
      polling = true;
      window.clearTimeout(timer);
      try {
        if (busy.current) return;
        if (navigator.onLine === false) { setReconnecting(true); return; }
        const next = await requestRoom({ action: "sync", code, token }, signal);
        if (signal.aborted || unloading || busy.current) return;
        accept(next);
        if (next.version > version) setError("");
        failures = 0;
        setReconnecting(false);
        if (next.status === "closed") writeSession("seat." + code);
      } catch (e) {
        if (signal.aborted || unloading || busy.current) return;
        if (e instanceof RoomError && ["not_found","unauthorized"].includes(e.kind)) {
          setExpired(true);
          writeSession("seat." + code);
        } else {
          failures++;
          setReconnecting(true);
        }
      } finally {
        polling = false;
        const elapsed = Date.now() - start;
        const interval = elapsed > 120000 ? 3200 : elapsed > 16000 ? Math.max(900, cadence) : cadence;
        if (!signal.aborted && !unloading) timer = window.setTimeout(poll, document.hidden ? 12000 :
          failures ? Math.min(8000, 1000 * 2 ** failures) : interval);
      }
    };
    timer = window.setTimeout(poll, Math.min(cadence, 650));
    const disconnected = () => setReconnecting(true);
    // WebKit can reject requests from the departing page before it becomes
    // hidden. Suspend the poll timer at navigation, then resume on restoration.
    const suspend = () => { unloading = true; window.clearTimeout(timer); };
    const resume = () => {
      if (!unloading) return;
      unloading = false;
      void poll();
    };
    const visible = () => { if (!document.hidden) void poll(); };
    window.addEventListener("beforeunload", suspend);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", resume);
    window.addEventListener("offline", disconnected);
    window.addEventListener("online", poll);
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", visible);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("beforeunload", suspend);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("offline", disconnected);
      window.removeEventListener("online", poll);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [code, token, closed, accept, cadence, version]);

  async function act(move: TurnMove) {
    if (!room || busy.current || closed) return;
    const step = epoch.current;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const { code, token, round, version } = room;
      const body: Message = move === "rematch"
        ? { action: "rematch", code, token, round }
        : move === "roll" ? { action: "roll", code, token, version, round }
        : move === "fill" || move === "resign" ||
          move === "offer" || move === "accept" || move === "decline"
          ? { action: move, code, token, version }
          : { action: "move", code, token, move, version, round };
      const next = await requestRoom(body).catch(async failure => {
        // Reuse the original version or round. If only the response was lost,
        // the server returns the committed board without rolling a second time.
        if (!(failure instanceof RoomError) || !["unavailable", "network"].includes(failure.kind) ||
            step !== epoch.current || !navigator.onLine) throw failure;
        await new Promise(resolve => window.setTimeout(resolve, 280));
        if (step !== epoch.current || !navigator.onLine) throw failure;
        return requestRoom(body);
      });
      if (step === epoch.current) { accept(next); setReconnecting(false); }
    } catch (e) {
      if (step !== epoch.current) return;
      if (e instanceof RoomError && e.room) {
        accept(e.room);
        setReconnecting(false);
      } else {
        setError(e instanceof RoomError ? e.message : "Couldn’t send this move. Try again.");
      }
    } finally {
      if (step === epoch.current) { busy.current = false; setPending(false); }
    }
  }

  function leave() {
    if (code && token) {
      if (!closed) void requestRoom({ action: "leave", code, token }).catch(() => {});
      writeSession("seat." + code);
    }
    entrance.current = undefined;
    reset();
  }

  return { room, enter, connecting, pending, error, setError, act, leave, reset, reconnecting, expired };
}
