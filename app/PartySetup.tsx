import { useState } from "react";
import { ArrowRight, Bot, CircleCheck, Globe2, Lightbulb, Play, Trophy, UsersRound } from "lucide-react";
import { canAddBots, canTimeTurn, defaultParty, partyRounds, partyTimes } from "../lib/gameOptions.js";
import { games, isParty, type GameId, type TableMode } from "../lib/local";
import type { Difficulty } from "../lib/bot.js";
import type { PartyId } from "../lib/partyTypes";
import type { GameRules, PartyOptions } from "../lib/online";
import { Choice } from "./Dialogs";

export const partyText = {
  sketch: {
    hint:"Draw a secret word for your friends to guess.",
    solo:"Trace illustrations and beat 70%",
    rules:[
      "Each player draws once per cycle. Sketch the secret word without letters or numbers. On one device, pass the finished drawing to each guesser.",
      "The artist earns 2 points for a solve. The first correct guess earns 3 points on the first try or 2 later. Everyone gets three tries.",
      "Easy reveals first letters and the category. Medium hides first letters. Hard hides the category too.",
      "On your own, trace each picture as accurately as possible. Aim for 70% or more. Harder levels require a closer match.",
    ],
  },
  trivia: {
    hint:"Answer the same questions and compare picks.",
    solo:"Play a quick quiz at your pace",
    rules:[
      "Pick one of four answers. Everyone gets the same question, and your choice stays private until the reveal.",
      "On a shared device, pass the covered question to the next player. The timer starts when they open it.",
      "Each correct answer scores a point. A timeout scores zero. Read the fact, then go to the next question.",
      "The highest score wins. Pick a difficulty to change the questions and how often bots get them right.",
    ],
  },
  signal: {
    hint:"Spot the player with a different secret word.",
    solo:"Read clues and outsmart the bots",
    rules:[
      "All but one player get the same word. One gets a different word, and nobody knows who it is.",
      "Write a short clue without giving your word away. Read the other clues and vote for the odd player. You can vote for yourself.",
      "Earn 1 point for a correct vote. If you’re the odd player, earn an extra point when everyone else misses you.",
      "Harder levels use closer word pairs. On one device, keep your word and vote hidden as you pass.",
    ],
  },
  sync: {
    hint:"Pick an answer and predict who thinks like you.",
    solo:"Predict the bots’ favorites",
    rules:[
      "Everyone gets the same playful question. Pick your favorite answer in secret.",
      "Predict how many other players picked the same thing. On one device, pass the screen before revealing the next turn.",
      "Score 1 point per match and a bonus point for an exact prediction. The highest total wins.",
      "Harder levels add more choices. Try to learn what each bot likes as the rounds go by.",
    ],
  },
};

export function Segments<T extends number|string>({label, value, choose, items, format = String, disabled}:{
  label:string; value:T; choose:(value:T)=>void; items:readonly T[]; format?:(value:T)=>string; disabled?:boolean;
}) {
  return <fieldset disabled={disabled}>
    <legend>{label}</legend>
    <div className="segments">
      {items.map(n=><button key={n} type="button" aria-pressed={value===n} onClick={()=>choose(n)}>{format(n)}</button>)}
    </div>
  </fieldset>;
}

export function ruleDefaults(game:GameId):GameRules {
  if (isParty(game)) return defaultParty(game);
  return {limit:0,clock:0,level:game==="sudoku" ? "easy" : "medium",
    size:game==="memory" ? 8 : game==="boxes" ? 4 : 5, speed:"classic",target:2048};
}

export function RulePicker({game, rules, change, bots, busy}:{game:GameId; rules:GameRules;
  change:(value:GameRules)=>void; bots:number; busy:boolean}) {
  const level = <Segments<Difficulty> disabled={busy} label="Difficulty" items={["easy","medium","hard"]}
    value={rules.level!} choose={level=>change({...rules,level})}/>;
  if (isParty(game)) return <>
    <Segments disabled={busy} label={game==="sketch"?"Drawing cycles":game==="trivia"?"Questions":"Rounds"}
      items={partyRounds[game]} value={rules.rounds!} choose={rounds=>change({...rules,rounds})}/>
    <Segments disabled={busy} label="Timer" items={partyTimes(game)} format={n=>n ? n+"s" : "Off"} value={rules.seconds!}
      choose={seconds=>change({...rules,seconds})}/>
    {level}
  </>;
  return <>
    {canTimeTurn(game) && <Segments disabled={busy} label="Turn clock" items={[0,15,30,60]} value={rules.clock!}
       choose={clock=>change({...rules,clock})} format={n=>n?n+"s":"Off"}/>}
    {!!rules.clock && <small className="rule-note">Running out of time loses the round.</small>}
    <Segments disabled={busy} label="Rounds" items={[0,1,3,5]} value={rules.limit!}
      choose={limit=>change({...rules,limit})} format={n=>n?String(n):"Open"}/>
    {(game==="sudoku" || game==="quiz" || game==="angle" || bots>0 && (game==="boxes" || game==="memory")) && level}
    {(game==="snake" || game==="rally") && <Segments disabled={busy} label="Speed" items={["chill","classic","turbo"] as const}
      value={rules.speed!} choose={speed=>change({...rules,speed})}/>}
    {game==="merge" && <Segments disabled={busy} label="Target" items={[512,1024,2048] as const}
      value={rules.target!} choose={target=>change({...rules,target})}/>}
    {["memory","boxes","vault","trails"].includes(game) &&
      <Segments disabled={busy} label={game==="memory"?"Pairs":game==="vault"?"Letters":"Grid size"}
        items={game==="memory"?[6,8,12]:game==="boxes"?[3,4,5]:[4,5,6]}
        value={rules.size!} choose={size=>change({...rules,size})}
        format={n=>game==="boxes" || game==="trails"?n+" × "+n:String(n)}/>}
  </>;
}

export function PartySetup({game, begin, join, busy, error}:{
  game:PartyId; begin:(settings:PartyOptions,mode:TableMode)=>void; join:()=>void; busy:boolean; error:string;
}) {
  const [mode,setMode]=useState<TableMode|null>(null);
  const [people,setPeople]=useState(game==="signal" ? 3 : 2);
  const [bots,setBots]=useState(0);
  const [rules,setRules]=useState<GameRules>(()=>defaultParty(game));
  const solo=mode==="solo";
  const online=mode==="online";
  const min=game==="signal"?3:game==="sync"?2:1;
  const max=online ? 8 : 4;
  const canBot=canAddBots(game);
  function pick(next:TableMode) {
    setMode(next);
    setPeople(next==="solo"?1:Math.max(min,2));
    setBots(next==="solo" && (game==="sync"||game==="signal")?2:0);
    setRules({...defaultParty(game),...(next==="solo" && game==="sketch" ? {rounds:3} : {})});
  }
  return <>
    <h2 id="dialog-title">{games[game].title}</h2>
    <p>{solo?partyText[game].solo+".":partyText[game].hint}</p>
    {!mode ? <>
      <div className="choices">
        <Choice name="Solo" icon={Bot} hint={partyText[game].solo} action={()=>pick("solo")}/>
        <Choice name="Same device" icon={UsersRound} hint="Take turns with 2–4 players" action={()=>pick("local")}/>
        <Choice name="Play online" icon={Globe2} hint="Invite up to 7 friends with a link" action={()=>pick("online")}/>
      </div>
      <div className="small-line">Have a room code? <button className="text-button" onClick={join}>Join room</button></div>
    </> : <>
      <div className="setup party-settings">
        {!solo && <Segments disabled={busy} label="People, including you" items={online?[2,3,4,5,6,7,8]:[2,3,4]} value={people}
          choose={n=>{setPeople(n);setBots(Math.max(min-n,Math.min(max-n,bots)));}}/>}
        {canBot && people<max && <Segments disabled={busy} label="Add bots"
          items={[0,1,2,3].filter(n=>people+n>=min && people+n<=max)} value={bots} choose={setBots}
          format={n=>n===0?"None":n+" bot"+(n>1?"s":"")}/>}
        <RulePicker game={game} rules={rules} change={setRules} bots={bots} busy={busy}/>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="pill dark wide" disabled={busy} onClick={()=>begin({game,...rules,count:people+bots,bots},mode)}>
        {online?<Globe2 size={20}/>:<Play size={18} fill="currentColor"/>}
        {busy?"Creating room…":online?"Create room":"Start game"}
      </button>
      <button className="text-button lower" disabled={busy} onClick={()=>setMode(null)}>Change mode</button>
    </>}
  </>;
}

export function PartyRules({game,close}:{game:PartyId;close:()=>void}) {
  const icons=[Lightbulb,ArrowRight,Trophy,CircleCheck];
  return <>
    <h2 id="dialog-title">How to play</h2><p>{games[game].title}</p>
    <ul className="rules">{partyText[game].rules.map((line,i)=>{
      const Icon=icons[i];
      return <li key={i}><Icon size={25}/><span>{line}</span></li>;
    })}</ul>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}
