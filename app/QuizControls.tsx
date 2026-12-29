import { useEffect, useEffectEvent } from "react";
import { Trophy } from "lucide-react";

// Keep normal Tab + Enter activation for the buttons, including the top bar.
// Repeated keys or an open dialog must never submit the next player's turn.
export function useBrainKeys(active: boolean, handle: (key: string) => boolean) {
  const onKey=useEffectEvent((event: KeyboardEvent)=>{
    if (!active || event.repeat || event.isComposing || event.defaultPrevented ||
      event.metaKey || event.altKey || event.ctrlKey || event.target instanceof HTMLInputElement ||
      (event.key === "Enter" && event.target instanceof HTMLButtonElement && !event.target.disabled)) return;
    if (handle(event.key)) {
      event.preventDefault();
      // Typing a game shortcut after opening Help moves input back to the
      // board, so a following Enter submits the answer instead of Help.
      if (event.target instanceof HTMLButtonElement) event.target.blur();
    }
  });
  useEffect(()=>{
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown",listen);
    return ()=>window.removeEventListener("keydown",listen);
  },[]);
}

export function BrainScore({value, max, best, label="Score"}: {
  value:number; max:number; best:number|null; label?:string;
}) {
  return <div className="brain-score">
    <span>{label} <b>{value}<small> / {max}</small></b></span>
    <span><Trophy fill="#ffda65" aria-hidden size={18}/>Best <b>{best ?? "–"}</b></span>
  </div>;
}

export function levelName(level:string) {
  return level[0].toUpperCase()+level.slice(1);
}
