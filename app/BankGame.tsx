import { useEffect } from "react";
import { Check, Dices, PiggyBank, ShieldCheck } from "lucide-react";
import { maxRolls, type BankView } from "../lib/bank.js";
import type { PartyProps } from "../lib/partyTypes";
import { BankArt, DieFace, GoldCoin, Piggy } from "./BankArt";
import { SocialNext, SocialPanel, SocialPass } from "./SocialGame";
import "./bank.css";

type Props = PartyProps<BankView>;

function RollTray({view}:{view:BankView}) {
  const rolling=view.phase==="shake";
  const busted=view.outcome==="bust";
  const face=view.faces.at(-1)!;
  return <div className="bank-tray">
    <svg className="bank-mascot" viewBox="0 0 320 194" fill="none" aria-hidden>
      <ellipse cx={153} cy={172} rx={137} ry={14} fill="#4ab693"/>
      <g transform="translate(113 96) scale(.87)"><Piggy/></g>
      <g className="bank-gold" transform="translate(130 26) scale(.72)"><GoldCoin/></g>
      <g transform="translate(241 111) rotate(11) scale(1.39)">
        <g key={view.faces.length} className={rolling?"bank-spin":"bank-rest"}>
          <DieFace value={rolling ? 6 : face} bad={busted}/>
        </g>
      </g>
    </svg>
    <div className="bank-rolls" aria-label="Roll history">
      {Array.from({length:maxRolls},(_,i)=>{
        const value=view.faces[i];
        return <span key={i} data-bad={!!value && (value===1 || view.level==="hard" && value===2)}
          data-filled={!!value} aria-label={value?"Roll "+(i+1)+", "+value:"Roll "+(i+1)+" empty"}>
          {value || "·"}
        </span>;
      })}
    </div>
  </div>;
}

export function BankGame(props:Props) {
  const {view:v,seat,mode,pending,disabled,names,now,send}=props;
  const {stage,phase,faces,pot,gains,outcome}=v;
  const reveal=phase==="reveal";
  const rolling=phase==="shake";
  const waiting=phase==="decide" && (!seat || v.mine!==null);
  const covered=v.covered && phase==="decide";
  const choose=(kind:"roll"|"bank")=>void send({stage,phase,roll:faces.length,kind});
  const canChoose=!disabled && !pending && !covered && !waiting && phase==="decide";
  useEffect(()=>{
    if(!canChoose)return;
    function press(e:KeyboardEvent) {
      if(e.repeat || e.ctrlKey || e.altKey || e.metaKey)return;
      const key=e.key.toLowerCase();
      if(key==="b" || key==="r") { e.preventDefault(); choose(key==="r"?"roll":"bank"); }
    }
    window.addEventListener("keydown",press);
    return ()=>window.removeEventListener("keydown",press);
  });
  const label=reveal?"Round result":rolling?"Rolling…":covered?"Pass the screen":"Roll "+faces.length+" of "+maxRolls;
  const danger=v.level==="hard"?"A 1 or 2 busts.":"A 1 busts.";
  const own=mode==="solo"?1:seat;
  const kept=own>0 && gains[own-1]>0;
  const heading=outcome==="bust"?"The pot burst!":outcome==="limit"?"Six rolls!":"Everyone banked";
  return <SocialPanel view={rolling?{...v,until:0}:v} label={label} now={now}>
    {covered ? <SocialPass {...props} art={<BankArt/>} action="See the roll"
      send={async()=>send({stage,phase,kind:"open",roll:faces.length})}/> :
      <div className="bank-play">
        <RollTray view={v}/>
        <div className="bank-choice">
          {reveal ? <>
            <h2 aria-live="polite">{heading}</h2>
            <p>{outcome==="bust"?"Only banked points are safe.":outcome==="limit"?"Everyone still rolling keeps the pot.":"All points are safe."}</p>
            <div className="bank-payouts" aria-label="Points banked this round">
              {gains.map((n,i)=><span key={i} data-hit={n>0}>{names[i]} <b>+{n}</b></span>)}
            </div>
            <SocialNext {...props}/>
          </> : <>
            <div className="bank-pot" role="status">
              <span>{kept?"Banked":"In the pot"}</span>
              <strong>{kept?gains[own-1]:pot}</strong>
              <span>points</span>
            </div>
            {rolling ? <h2>Rolling…</h2> : waiting ? <>
              <h2 aria-live="polite">{!seat?"Watching the table":kept?"Your points are safe":v.mine==="bank"?"Bank locked in":"Roll locked in"}</h2>
              <p>{kept?"Live pot · "+pot+" points · ":""}{v.ready.filter(Boolean).length} of {v.count} ready</p>
            </> : <>
              <h2>{mode==="local"?names[seat-1]+", roll or bank?":"Take another chance?"}</h2>
              <p>{v.shield?<><ShieldCheck size={19}/>First 1 is safe.</>:outcome==="shield"?"Shield used. The next 1 busts.":danger} {faces.length===maxRolls-1?"Last chance to roll.":"Bank to keep your points."}</p>
              <div className="bank-buttons">
                <button className="pill" onClick={()=>choose("roll")} disabled={!canChoose} aria-keyshortcuts="R">
                  <Dices/> Roll again
                </button>
                <button className="pill" onClick={()=>choose("bank")} disabled={!canChoose} aria-keyshortcuts="B">
                  <PiggyBank/> Bank {pot}
                </button>
              </div>
            </>}
            {gains.some(Boolean) && !rolling && <div className="bank-safe" aria-label="Already safe">
              {gains.map((value,i)=>value>0 && <span key={i}><Check size={14}/>{names[i]} +{value}</span>)}
            </div>}
          </>}
        </div>
      </div>}
  </SocialPanel>;
}
