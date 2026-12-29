import type { Message } from "./online";

type Reader = { id:number; finish:(response?:Response)=>void };
export type Updates = {
  read:(message:Message, signal:AbortSignal)=>Promise<Response | undefined>;
  close:()=>void;
};

// An optional connection only carries reads. Keep the HTTP path for moves,
// reconnects, browsers without WebSockets and networks that block upgrades.
export function roomUpdates(endpoint:string, changed:(version:number)=>void):Updates {
  let socket:WebSocket|undefined;
  let pending:Reader|undefined;
  let nextId=0;
  let retry:number|undefined;
  let failures=0;
  let stopped=false;
  const url=new URL(endpoint,location.href);
  url.protocol=url.protocol==="https:"?"wss:":"ws:";

  const available=()=>!stopped && !document.hidden && navigator.onLine!==false;
  function disconnect() {
    window.clearTimeout(retry);
    const active=socket;
    socket=undefined;
    pending?.finish();
    try { active?.close(); } catch { /* A failed upgrade is harmless. */ }
  }
  function later() {
    disconnect();
    if (available()) retry=window.setTimeout(connect,Math.min(30000,1500 * 2 ** Math.min(5,failures++)));
  }
  function connect() {
    if (!available() || socket || !("WebSocket" in window)) return;
    window.clearTimeout(retry);
    let active:WebSocket;
    try { active=new WebSocket(url); } catch { later(); return; }
    socket=active;
    active.onclose=()=>{ if (socket===active) later(); };
    active.onerror=()=>{ if (socket===active) later(); };
    active.onopen=()=>{ if (socket===active) changed(Infinity); };
    active.onmessage=event=>{
      if (socket!==active) return;
      try {
        const frame=JSON.parse(event.data);
        if (Number.isSafeInteger(frame.version)) {
          changed(frame.version);
        } else if (pending && pending.id===frame.id && frame.body && Number.isInteger(frame.status)) {
          failures=0;
          pending.finish(new Response(JSON.stringify(frame.body),{
            status:frame.status, headers:{"Playroom-Updates":"websocket-v1"},
          }));
        }
      } catch { later(); }
    };
  }
  function read(message:Message, signal:AbortSignal) {
    const active=socket;
    if (message.action!=="sync" || !active || active.readyState!==1 || signal.aborted || pending) {
      return Promise.resolve(undefined);
    }
    return new Promise<Response|undefined>(resolve=>{
      const id=++nextId;
      const timeout=window.setTimeout(later,2000);
      const cancel=()=>finish();
      function finish(response?:Response) {
        window.clearTimeout(timeout);
        signal.removeEventListener("abort",cancel);
        if (pending?.id===id) pending=undefined;
        resolve(response);
      }
      pending={id,finish};
      signal.addEventListener("abort",cancel,{once:true});
      try { active.send(JSON.stringify({id,...message})); } catch { later(); }
    });
  }
  const visibility=()=>document.hidden?disconnect():connect();
  window.addEventListener("offline",disconnect);
  window.addEventListener("online",connect);
  window.addEventListener("pagehide",disconnect);
  window.addEventListener("pageshow",connect);
  document.addEventListener("visibilitychange",visibility);
  connect();
  return {read,close() {
    stopped=true;
    window.removeEventListener("offline",disconnect);
    window.removeEventListener("online",connect);
    window.removeEventListener("pagehide",disconnect);
    window.removeEventListener("pageshow",connect);
    document.removeEventListener("visibilitychange",visibility);
    disconnect();
  }};
}
