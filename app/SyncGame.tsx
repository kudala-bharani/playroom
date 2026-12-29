import { useState } from "react";
import {
  Check, Dice5, IceCreamBowl, LockKeyhole, Map, Music2, Palette, PawPrint, Rocket, Sparkles,
} from "lucide-react";
import { botTastes, type SyncView } from "../lib/sync.js";
import type { PartyProps } from "../lib/partyTypes";
import { useBrainKeys } from "./QuizControls";
import { SyncArt } from "./SyncArt";
import { SocialFace, SocialNext, SocialPanel, SocialPass, SocialWaiting } from "./SocialGame";
import "./sync.css";

type Props = PartyProps<SyncView>;
const badges = {
  snack: IceCreamBowl, escape: Map, creature: PawPrint, magic: Sparkles,
  music: Music2, play: Dice5, space: Rocket, style: Palette,
};

function Question({ view }: { view: SyncView }) {
  const Badge = badges[view.theme as keyof typeof badges] ?? Sparkles;
  return <div className="sync-question">
    <span><Badge aria-hidden/></span>
    <h2>{view.question}</h2>
  </div>;
}

function BotHints({ view, names }: Pick<Props, "view"|"names">) {
  if (!view.botSeats.length) return null;
  return <div className="sync-bots" aria-label="Bot preferences">
    {view.botSeats.map((seat, i) => <span key={seat}>
      <SocialFace seat={seat}/>
      <span>{names[seat - 1]} <span className="sync-word">likes </span><b>{botTastes[i]}</b><span className="sync-word"> picks</span></span>
    </span>)}
  </div>;
}

function PickBoard({ view, names, disabled, pending, send }: Props) {
  const { choices, stage, phase, count } = view;
  const [choice, choose] = useState<number | null>(null);
  const [prediction, predict] = useState<number | null>(null);
  const locked = disabled || pending;
  const submit = () => void send({ kind:"pick", stage, phase, choice, prediction });
  useBrainKeys(!locked, key => {
    const index = "ABCD".indexOf(key.toUpperCase());
    if (index >= 0 && index < choices.length) choose(index);
    else if (/^[0-7]$/.test(key) && Number(key) < count) predict(Number(key));
    else if (key === "Enter" && choice !== null && prediction !== null) submit();
    else return false;
    return true;
  });
  return <div className="sync-pick">
    <div className="sync-prompts">
      <Question view={view}/>
      <BotHints view={view} names={names}/>
      <div className="sync-answers" role="group" aria-label="Choose your answer" data-count={choices.length}>
        {choices.map((label, i) => <button key={i} className="sync-answer"
          disabled={locked} aria-pressed={choice === i} aria-keyshortcuts={"ABCD"[i]} onClick={() => choose(i)}>
          <span aria-hidden>{choice === i ? <Check/> : "ABCD"[i]}</span>
          {label}
        </button>)}
      </div>
    </div>
    <div className="sync-forecast" data-count={count} role="group" aria-labelledby="sync-forecast-label">
      <p id="sync-forecast-label">{count > 4 ? "How many others match?" : "How many others will match you?"}</p>
      <div>{Array.from({ length:count }, (_, i) =>
        <button key={i} aria-pressed={prediction === i} aria-keyshortcuts={String(i)} disabled={locked}
          onClick={() => predict(i)}>{i}</button>)}</div>
    </div>
    <button className="pill dark" disabled={locked || choice === null || prediction === null}
      onClick={submit}>
      <LockKeyhole size={19}/>{pending ? "Sending…" : "Lock in pick"}
    </button>
  </div>;
}

function SyncResult(props: Props) {
  const { view, names } = props;
  const { choices, answers, gains, matches, count } = view;
  const top = Math.max(...matches);
  const groups = matches.filter(n => n === top).length / (top + 1);
  const title = answers.every(answer => answer?.choice === -1) ? "Time’s up!" :
    top + 1 === count ? "Perfect sync!" : top === 0 ? "No matches!" :
      top === 1 && groups > 1 ? groups + " matching pairs!" :
        groups > 1 ? groups + " groups of " + (top + 1) + "!" : (top + 1) + " in sync!";
  return <div className="sync-result">
    <div className="sync-verdict">
      <svg viewBox="0 0 480 270" fill="none" aria-hidden><SyncArt/></svg>
      <div>
        <h2>{title}</h2>
        <p>{view.question}</p>
      </div>
    </div>
    <ul className="social-results" aria-label="Picks and predictions">
      {answers.map((answer, i) => {
        const missed = !answer || answer.choice < 0;
        return <li key={i} data-hit={!!gains[i]}>
          <SocialFace seat={i+1}/>
          <div className="social-result-copy">
            <span><b>{names[i]}</b>
              {!missed && <small>Predicted {answer.prediction}
                {answer.prediction === matches[i] && <Check aria-label="Correct prediction"/>}</small>}
            </span>
            <span>{missed ? "Time ran out" : choices[answer.choice]}
              {!missed && <small>{matches[i]} {matches[i] === 1 ? "match" : "matches"}</small>}
            </span>
          </div>
          <span className="social-gain">+{gains[i]}</span>
        </li>;
      })}
    </ul>
    <SocialNext {...props}/>
  </div>;
}

export function SyncGame(props: Props) {
  const { view, now, seat, disabled } = props;
  const { stage, phase, covered, answers, choices, until } = view;
  const turn = { ...props, disabled:disabled || !!until && now >= until };
  const mine = answers[seat - 1];
  const waiting = !seat || view.ready[seat - 1];
  return <SocialPanel view={view} now={now} label={phase === "reveal" ? "Reveal" : "Secret picks"}>
    {covered ? <SocialPass {...turn} art={<SyncArt/>} action="Show question"/> :
      phase === "reveal" ? <SyncResult {...turn}/> :
      waiting ? <>
        <div className="sync-waiting">
          <Question view={view}/>
          {mine && mine.choice >= 0 ? <p>You picked <b>{choices[mine.choice]}</b> and predicted {mine.prediction}.</p> :
            <p>Picks stay hidden until everyone answers.</p>}
        </div>
        <SocialWaiting {...turn} text={seat ? "Pick locked" : "Choosing answers"}/>
      </> : <PickBoard key={stage + "." + seat} {...turn}/>}
  </SocialPanel>;
}
