import { useEffect, useState } from "react";
import { ArrowRight, Check, Coins, Gavel, Gem, Hourglass, PiggyBank } from "lucide-react";
import { bidLimit, jewels, type AuctionView } from "../lib/auction.js";
import type { PartyProps } from "../lib/partyTypes";
import { SocialNext, SocialPanel, SocialPass } from "./SocialGame";
import { AuctionArt, Jewel } from "./AuctionArt";
import { GoldCoin } from "./BankArt";
import "./auction.css";

type Props=PartyProps<AuctionView>;

function Pedestal({view:v}:{view:AuctionView}) {
  const gem=jewels[v.item];
  return <div className="lot-stage">
    <svg viewBox="0 0 280 198" fill="none" aria-hidden>
      <ellipse cx={140} cy={177} rx={113} ry={11} fill="#b895ee"/>
      <g stroke="#201f2f" strokeLinejoin="round" strokeWidth={4}>
        <path d="M56 148H224V164Q224 181 140 181T56 164Z" fill="#e79134"/>
        <ellipse cx={140} cy={149} rx={84} ry={19} fill="#ffde77"/>
        <path d="M66 147Q69 121 140 121T214 147Q214 160 140 160T66 147Z" fill="#ab6ee2"/>
        <g strokeLinecap="round">
          <path d="M49 60 30 49M63 46 53 25M217 56 232 38M228 75 249 72"/>
          <path d="M220 108l5 12 12 4-12 4-5 13-5-13-12-4 12-4Z" fill="#fff2ab"/>
        </g>
      </g>
      <g transform="translate(140 83) scale(1.32)">
        <g className="lot-rotate" key={v.stage}><Jewel kind={v.item}/></g>
      </g>
    </svg>
    <h2>{gem.name}</h2>
    <strong><Gem size={16}/>{gem.value} points</strong>
    {v.nextItem>=0 && <div className="lot-next">
      <ArrowRight size={15} aria-hidden/> Next
      <svg viewBox="-58 -58 116 116" fill="none" aria-hidden><Jewel kind={v.nextItem}/></svg>
      <span>{jewels[v.nextItem].name} · {jewels[v.nextItem].value}</span>
    </div>}
  </div>;
}

function Bids({view:v,seat,pending,disabled,send,names,mode}:Props) {
  const [amount,pick]=useState<number|null>(null);
  const limit=bidLimit[v.level], coins=v.wallets[seat-1];
  const frozen=pending || disabled;
  const owned=v.collections[seat-1];
  const confirm=()=>{
    if (frozen || amount===null) return;
    void send({stage:v.stage,phase:v.phase,kind:"bid",amount});
  };
  useEffect(()=>{
    if (frozen) return;
    const handle=(e:KeyboardEvent)=>{
      if(e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      if (/^[0-9]$/.test(e.key) && Number(e.key)<=Math.min(limit,coins)) {
        e.preventDefault();
        pick(Number(e.key));
      } else if (e.key==="Enter" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        confirm();
      }
    };
    window.addEventListener("keydown",handle);
    return ()=>window.removeEventListener("keydown",handle);
  });
  return <div className="lot-bidding">
    <div className="lot-line">
      <h2>{mode==="local"?names[seat-1]+"’s bid":"Your bid"}</h2>
      <b className="lot-wallet"><svg viewBox="-32 -32 64 68" fill="none" aria-hidden><GoldCoin/></svg>
        {coins} {coins===1?"coin":"coins"}</b>
    </div>
    <p>Highest unique bid wins. Matching bids cancel.</p>
    <div className="lot-values" role="group" aria-label="Bid amount" data-size={limit}>
      {Array.from({length:limit},(_,i)=><button key={i} aria-label={"Bid "+(i+1)}
        aria-pressed={amount===i+1} disabled={frozen || coins<i+1} onClick={()=>pick(i+1)}>{i+1}</button>)}
    </div>
    <div className="lot-actions">
      <button className="lot-save" aria-pressed={amount===0} onClick={()=>pick(0)} disabled={frozen}>
        <PiggyBank size={21}/>Save +2
      </button>
      <button className="pill dark" onClick={confirm} disabled={amount===null || frozen}>
        {amount===0?<><Check size={20}/>Save coins</>:<><Gavel size={20}/>{amount===null?"Lock bid":"Lock bid · "+amount}</>}
      </button>
    </div>
    <div className="lot-owned">
      <span>{owned[v.item] ? "Match bonus +2":"Match a gem for +2"}</span>
      {owned.map((n,i)=><span key={i} aria-label={n+" "+jewels[i].name} data-got={n>0}>
        <svg viewBox="-58 -58 116 116" fill="none" aria-hidden><Jewel kind={i}/></svg>{n}
      </span>)}
    </div>
  </div>;
}

function Ledger(props:Props) {
  const {view:v, names,seat}=props;
  const reveal=v.phase==="reveal";
  const won=props.mode==="solo" ? v.buyer===1 : props.mode==="online" && v.buyer===seat;
  return <div className="lot-ledger">
    <h2 role="status">{!reveal ? !seat ? "Bids are coming in" : v.mine === 0 ? "Saving 2 coins" : "Bid locked · "+v.mine :
      !v.buyer ? "No winning bid" : (won?"You win":names[v.buyer-1]+" wins")+" the gem!"}</h2>
    <ol className="lot-bids" aria-label={reveal?"Bids revealed":"Players"}>
      {names.map((name,i)=>{
        const n=v.bids[i];
        const tied=!!n && v.bids.indexOf(n)!==v.bids.lastIndexOf(n);
        return <li key={i} data-winner={v.buyer===i+1} data-cancelled={tied}>
          <strong>{name}</strong>
          {reveal?<span>{tied?<><s>{n}</s> tied</>:n?"Bid "+n:"Saved +2"}</span>:
            v.ready[i]?<Check aria-label="Ready"/>:<Hourglass aria-label="Picking"/>}
          <b>{reveal && v.gains[i]?<><Gem/>+{v.gains[i]}</>:<><Coins/>{v.wallets[i]}</>}</b>
        </li>;
      })}
    </ol>
    {reveal?<SocialNext {...props}/>:<p>Waiting for the remaining bids…</p>}
  </div>;
}

export function AuctionGame(props:Props) {
  const {view:v, seat, now}=props;
  const reveal=v.phase==="reveal";
  const covered=v.covered && !reveal;
  return <SocialPanel view={v} label={covered?"Pass the screen":reveal?"Bids revealed":"Secret bids"} now={now}>
    {covered ? <SocialPass {...props} action="See the gem" art={<AuctionArt/>}/> :
      <div className="lot-room">
        <Pedestal view={v}/>
        {reveal || !seat || v.mine!==null ? <Ledger {...props}/> :
          <Bids {...props} key={v.stage+"."+seat}/>}
      </div>}
  </SocialPanel>;
}
