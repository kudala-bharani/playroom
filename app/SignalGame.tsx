import { useEffect, useRef, useState } from "react";
import { Check, Eye, EyeOff, LockKeyhole, Radio, Vote } from "lucide-react";
import { clueProblem, SIGNAL_LIMIT, type SignalView } from "../lib/signal.js";
import type { PartyProps } from "../lib/partyTypes";
import { useBrainKeys } from "./QuizControls";
import { SignalArt, SignalFace } from "./SignalArt";
import { SocialFace, SocialNext, SocialPanel, SocialPass, SocialWaiting } from "./SocialGame";
import { useKeyboardViewport } from "./useKeyboardViewport";
import "./signal.css";

type Props = PartyProps<SignalView>;

function WordCard({ seat, word, compact }: { seat: number; word: string; compact?: boolean }) {
  const [masked, setMasked] = useState(false);
  useEffect(() => {
    function hide() { setMasked(true); }
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  return <button type="button" className="signal-secret" data-compact={compact}
    onClick={() => setMasked(!masked)}>
    {!compact && <div className="signal-robot">
      <svg viewBox="0 0 220 100" fill="none" stroke="currentColor" strokeWidth="5"
        strokeLinecap="round" aria-hidden>
        <path d="M40 54Q29 41 40 27M180 54Q191 41 180 27M24 65Q4 41 24 17M196 65Q216 41 196 17"/>
      </svg>
      <SignalFace seat={seat}/>
    </div>}
    <span className="signal-word">
      <span>Your word {masked ? <EyeOff aria-hidden/> : <Eye aria-hidden/>}</span>
      <strong>{masked ? "•••••" : word}</strong>
    </span>
    <span className="sr-only">{masked ? "Show word" : "Hide word"}</span>
  </button>;
}

function ClueForm({ view, seat, disabled, pending, send }: Props) {
  const [draft, setDraft] = useState("");
  const [tried, setTried] = useState(false);
  const { stage, phase, word } = view;
  const problem = tried ? clueProblem(draft, word) : "";
  return <div className="signal-clue">
    <WordCard seat={seat} word={word}/>
    <form onSubmit={e => {
      e.preventDefault();
      if (disabled || pending) return;
      setTried(true);
      if (!clueProblem(draft, word)) void send({ kind:"clue", stage, phase, clue:draft });
    }}>
      <h2>Send a clue</h2>
      <p id="signal-hint">One person has a different word. Describe yours without naming it.</p>
      <label className="signal-field">
        <span className="sr-only">Your clue</span>
        <input value={draft} maxLength={SIGNAL_LIMIT} autoComplete="off" enterKeyHint="send"
          disabled={disabled || pending} placeholder="Type a short clue" aria-invalid={!!problem}
          aria-describedby={problem ? "signal-error" : "signal-hint"} onChange={e => setDraft(e.target.value)}/>
        <small aria-hidden>{SIGNAL_LIMIT - draft.length}</small>
      </label>
      {problem && <p className="signal-error" role="alert" id="signal-error">{problem}</p>}
      <button className="pill dark wide" disabled={disabled || pending}>
        <LockKeyhole size={18}/>{pending ? "Sending…" : "Lock in clue"}
      </button>
    </form>
  </div>;
}

function VoteBoard(props: Props) {
  const { view, seat, names, send, disabled, pending } = props;
  const { phase, stage, clues, word, ready } = view;
  const [target, setTarget] = useState(0);
  const waiting = !seat || ready[seat - 1];
  const submit = () => void send({ kind:"vote", stage, phase, vote:target });
  useBrainKeys(!disabled && !pending && !waiting, key => {
    if (/^[1-8]$/.test(key) && Number(key) <= clues.length) setTarget(Number(key));
    else if (key === "Enter" && target) submit();
    else return false;
    return true;
  });
  return <>
    <div className="signal-vote">
      <h2>Who got the odd word?</h2>
      {!waiting && <>
        <p>Read the clues. It could even be you.</p>
        <WordCard seat={seat} word={word} compact/>
      </>}
      <div className="signal-choices" role="group" aria-label="Clues" data-count={clues.length}>
        {clues.map((clue, i) => {
          const name = names[i] + (props.mode === "online" && i + 1 === seat ? " (you)" : "");
          const content = <>
            <span className="signal-name">
              <SocialFace seat={i+1} game="signal"/>
              <span>{name}</span>
              {target === i+1 && <Check aria-hidden/>}
            </span>
            <span className="signal-quote" dir="auto">{clue ? "“" + clue + "”" : "No clue"}</span>
          </>;
          return waiting ? <div key={i} className="signal-choice">{content}</div> :
            <button key={i} className="signal-choice" aria-pressed={target === i+1} aria-keyshortcuts={String(i+1)}
              disabled={disabled || pending} onClick={() => setTarget(i+1)}>{content}</button>;
        })}
      </div>
      {!waiting && <button className="pill dark" disabled={!target || disabled || pending}
        onClick={submit}>
        <Vote size={20}/>{pending ? "Voting…" : "Lock in vote"}
      </button>}
    </div>
    {waiting && <SocialWaiting {...props} text={seat ? "Vote locked" : "Voting in progress"}/>}
  </>;
}

function SignalResult(props: Props) {
  const { view, names, mode, seat } = props;
  const { odd, votes, clues, oddWord, word, gains } = view;
  const escaped = gains[odd - 1] > Number(votes[odd - 1] === odd);
  return <div className="signal-result">
    <div className="signal-discovery">
      <SignalFace seat={odd} odd/>
      <div>
        <h2>{mode !== "local" && seat === odd ? "You had" : names[odd - 1] + " had"} the odd word!</h2>
        <p><b>{oddWord}</b> &nbsp;·&nbsp; Everyone else had <b>{word}</b>.</p>
      </div>
    </div>
    <ul className="social-results" aria-label="Clues and votes">
      {clues.map((clue, i) => {
        const vote = votes[i];
        const target = mode === "solo" && vote === 1 ? "you" : vote && names[vote - 1];
        return <li key={i} data-hit={gains[i] > 0}>
          <SocialFace seat={i+1} game="signal" odd={i+1 === odd}/>
          <div className="social-result-copy">
            <span><b>{names[i]}</b>
              <small>{!vote ? "No vote" : vote === i+1 ? "Self-vote" : "Voted for " + target}</small>
            </span>
            <span dir="auto">{clue ? "“"+clue+"”" : "No clue"}
              {i+1 === odd && escaped && <small>Fooled everyone +1</small>}
            </span>
          </div>
          <span className="social-gain">+{gains[i]}</span>
        </li>;
      })}
    </ul>
    <SocialNext {...props}/>
  </div>;
}

export function SignalGame(props: Props) {
  const { view, now, seat, disabled } = props;
  const { stage, phase, until, covered, ready } = view;
  const locked = !seat || ready[seat-1];
  const key = [stage, phase, seat].join(".");
  const turn = { ...props, disabled:disabled || !!until && now >= until };
  const panel = useRef<HTMLElement>(null);
  useKeyboardViewport(panel, !covered && !locked && phase === "clue" && !turn.disabled);
  return <SocialPanel ref={panel} view={view} now={now} label={
    phase === "clue" ? "Clues" : phase === "vote" ? "Vote" : "Reveal"
  }>
    {covered ? <SocialPass {...turn} art={<SignalArt/>}
      action={phase === "clue" ? "Reveal my word" : "See the clues"}/> :
      phase === "reveal" ? <SignalResult {...turn}/> :
      phase === "vote" ? <VoteBoard key={key} {...turn}/> :
      locked ? <>
        <div className="signal-standby">
          <svg viewBox="0 0 480 270" fill="none" aria-hidden><SignalArt/></svg>
          <p><Radio size={19}/>Clues appear when everyone is ready.</p>
        </div>
        <SocialWaiting {...turn} text={seat ? "Clue locked" : "Writing clues"}/>
      </> : <ClueForm key={key} {...turn}/>}
  </SocialPanel>;
}
