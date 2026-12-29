import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Link2, QrCode, Share2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

// The same public invitation is used everywhere, even when the owner has a
// saved seat. No seat credential, player name or game state belongs in a link.
export function Invite({ code, compact=false }:{ code:string; compact?:boolean }) {
  const url=new URL(import.meta.env.BASE_URL+"?room="+code,window.location.href).href;
  const [copied,setCopied]=useState("");
  const [fallback,setFallback]=useState("");
  const [expanded,expand]=useState(false);
  const id=useId();
  const timer=useRef<number|undefined>(undefined);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  async function copy(kind:"code"|"link") {
    const text=kind==="code"?code:url;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setFallback("");
      window.clearTimeout(timer.current);
      timer.current=window.setTimeout(()=>setCopied(""),2000);
    } catch { setFallback(text); }
  }
  async function share() {
    try {
      await navigator.share({title:"Playroom",text:"Join my game on Playroom",url});
    } catch(error) {
      if (!(error instanceof DOMException && error.name==="AbortError")) setFallback(url);
    }
  }
  const codeButton=<button className={compact?"night-code":"room-code"} onClick={()=>copy("code")}
    aria-label={"Copy room code "+code}>
    <strong>{code}</strong>{copied==="code"?<Check/>:<Copy/>}
  </button>;
  return <>
    {!compact && codeButton}
    <div className={compact?"night-invite":"quick-invite"}>
      {compact && codeButton}
      <button className={compact?"night-share":"pill dark wide"} onClick={()=>copy("link")}>
        {copied==="link"?<Check size={20}/>:<Link2 size={20}/>}
        {copied==="link"?compact?"Copied":"Link copied":compact?"Copy link":"Copy invite link"}
      </button>
      <button className="invite-scan" onClick={()=>expand(!expanded)} title="Scan to join"
        aria-label={expanded?"Hide QR code":"Show QR code"} aria-controls={id} aria-expanded={expanded}>
        <QrCode size={22}/>
      </button>
    </div>
    <span role="status" className="sr-only">{copied && (copied==="link"?"Link copied":"Code copied")}</span>
    <div id={id} className="invite-qr" hidden={!expanded}>
      {expanded && <>
        <QRCodeSVG value={url} size={212} marginSize={4} level="M" fgColor="#201f2f"
          title="Scan this QR code to join the room" role="img"/>
        <strong>Scan to join</strong>
        {typeof navigator.share==="function" && <button className="text-button" onClick={share}>
          <Share2 size={16}/>Share invite
        </button>}
      </>}
    </div>
    {fallback && <label className="copy-fallback">Select and copy to share
      <input autoFocus className="night-input" readOnly value={fallback} aria-label="Copy manually"
        onFocus={e=>e.target.select()}/>
    </label>}
  </>;
}
