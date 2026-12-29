import { useEffect } from "react";
import { Check, Hourglass, Lightbulb, X } from "lucide-react";
import type { PartyProps } from "../lib/partyTypes";
import type { TriviaView } from "../lib/trivia.js";
import { TriviaArt } from "./TriviaArt";
import { SocialNext, SocialPanel, SocialPass, SocialWaiting } from "./SocialGame";

export function TriviaGame(props:PartyProps<TriviaView>) {
  const {view,seat,names,mode,send,now,disabled,pending} = props;
  const {stage,phase,ready,answers,correct,covered,choices,question}=view;
  const revealed=phase==="reveal";
  // A local reveal has no active turn. Solo always belongs to seat one.
  const mine=answers[(mode==="solo"?1:seat)-1];
  const active=!disabled && !covered && !pending && !revealed && !!seat && !ready[seat-1];
  function guess(choice:number) {
    if (active) void send({kind:"answer",phase,stage,choice});
  }
  useEffect(()=>{
    if(!active) return;
    function press(e:KeyboardEvent) {
      if(!e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && /^[1-4]$/.test(e.key)) guess(Number(e.key)-1);
    }
    window.addEventListener("keydown",press);
    return ()=>window.removeEventListener("keydown",press);
  });
  return <SocialPanel view={view} label={view.topic} now={now}>
    {covered?<SocialPass {...props} art={<TriviaArt/>} action="Show question"/>:<>
      <div className="trivia-sheet">
        <h2>{question}</h2>
        <div className="trivia-grid">
          {choices.map((choice,i)=>
            <button className="trivia-choice" key={i} aria-pressed={mine===i}
              data-state={correct===i?"right":mine===i?revealed?"wrong":"picked":undefined}
              disabled={!active} onClick={()=>guess(i)}>
              <b>{correct===i?<Check/>:mine===i && revealed?<X/>:i+1}</b>
              <span>{choice}</span>
            </button>)}
        </div>
        {revealed && <>
          <div className="trivia-outcomes">{names.map((name,i)=>
            <span key={i} data-win={answers[i]===correct}>
              {answers[i]===correct?<Check/>:answers[i]===-1?<Hourglass/>:<X/>}
              {name} {answers[i]===-1?"· time":answers[i]===correct?"+1":"· "+(Number(answers[i])+1)}
            </span>)}</div>
          <p className="trivia-fact"><Lightbulb size={19}/>{view.fact}</p>
        </>}
      </div>
      {revealed?<SocialNext {...props}/>:mode==="online" && (ready[seat-1] || !seat) ?
        <SocialWaiting {...props} text={seat ? "Answer locked" : "Waiting for answers"}/> : null}
    </>}
  </SocialPanel>;
}
