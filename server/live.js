import { handleRoomRequest } from "../lib/rooms.js";

// A browser must have an ordinary room credential before using this optional
// read channel. The handshake never contains a room code or a seat token.
export function acceptsLive(request, siteOrigin) {
  const url = new URL(request.url);
  return !!siteOrigin && request.method === "GET" &&
    request.headers.get("upgrade")?.toLowerCase() === "websocket" &&
    request.headers.get("origin") === siteOrigin && url.pathname === "/api/rooms" && !url.search;
}

export function advertiseLive(response) {
  response.headers.set("Playroom-Updates", "websocket-v1");
  response.headers.set("Access-Control-Expose-Headers", "Playroom-Updates");
  return response;
}

export function liveRooms(db) {
  // Other server instances may also be running. This is only a speedup.
  // Clients always check the database periodically, even without these hints.
  const rooms = new Map();
  db.onRoomChanged = (code, version) => {
    const peers = rooms.get(code);
    if (peers) for (const send of peers) send({ version });
  };

  function accept(socket) {
    let code, token, idle, queued;
    let reading = false;
    let closed = false;
    function stop() {
      if (closed) return;
      closed = true;
      clearTimeout(idle);
      queued = null;
      if (code) {
        const peers = rooms.get(code);
        peers?.delete(send);
        if (!peers?.size) rooms.delete(code);
      }
    }
    function close() {
      stop();
      try { socket.close(1000); } catch { /* Already gone. */ }
    }
    function arm() {
      clearTimeout(idle);
      idle = setTimeout(close, 35_000);
      idle.unref?.();
    }
    function send(message) {
      if (closed) return;
      if (socket.readyState !== 1 || socket.bufferedAmount > 256_000) return close();
      try { socket.send(JSON.stringify(message)); } catch { close(); }
    }
    async function read(message) {
      if (closed) return;
      if (code && (message.code !== code || message.token !== token)) return close();
      if (reading) {
        // A superseded poll may still be in flight. Only the newest read
        // matters. Never start unbounded concurrent work for one connection.
        queued = message;
        return;
      }
      reading = true;
      try {
        const request = new Request("https://internal.invalid/api/rooms", {
          method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(message),
        });
        const response = await handleRoomRequest(request, db);
        const body = await response.json();
        if (closed) return;
        send({ id:message.id, status:response.status, body });
        if (closed || !response.ok || body.status === "closed") return close();
        if (!code) {
          code = message.code;
          token = message.token;
          if (!rooms.has(code)) rooms.set(code, new Set());
          rooms.get(code).add(send);
        }
      } catch { close(); }
      finally {
        reading = false;
        const latest = queued;
        queued = null;
        if (latest && !closed) void read(latest);
      }
    }
    arm();
    socket.addEventListener("close", stop);
    socket.addEventListener("error", close);
    socket.addEventListener("message", ({data}) => {
      if (typeof data !== "string" || data.length > 1024) return close();
      let message;
      try { message = JSON.parse(data); } catch { return close(); }
      if (!Number.isSafeInteger(message?.id) || message.id <= 0 || message.action !== "sync" ||
          typeof message.code !== "string" || !/^[A-HJ-NP-Z2-9]{6}$/.test(message.code) ||
          typeof message.token !== "string" || message.token.length !== 64 ||
          ("since" in message && (!Number.isSafeInteger(message.since) || message.since < 0))) return close();
      arm();
      void read(message);
    });
  }
  return { accept };
}
