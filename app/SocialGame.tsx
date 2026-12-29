import type { ReactNode, Ref } from "react";
import { ArrowRight, Check, Eye, Hourglass, LockKeyhole, Timer, Trophy } from "lucide-react";
import type { PartyProps } from "../lib/partyTypes";
import type { SecretRound } from "../lib/syncTurns.js";
import { SignalFace } from "./SignalArt";
import { SyncFace } from "./SyncArt";
import "./SocialGame.css";

type Props = PartyProps<SecretRound & { ready: boolean[] }>;

export function SocialPanel({ ref, view, label, now, children }: {
  ref?: Ref<HTMLElement>; view: SecretRound; label: string; now: number; children: ReactNode;
}) {
  const { game, stage, rounds, until, seconds } = view;
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const ratio = seconds ? Math.min(100, Math.max(0, (until - now) / (seconds * 10))) : 0;
  return <section ref={ref} data-group={view.count > 4 || undefined} className={"social-panel social-" + game}>
    <header className="social-ribbon">
      <div>
        <span>Round {stage} / {rounds}</span>
        <span className="social-phase">{label}</span>
      </div>
      {until > 0 && <div className="social-clock" role="timer" data-low={left <= 5}>
        <Timer aria-hidden/>{left}s
        <span aria-hidden><i style={{width:ratio+"%"}}/></span>
      </div>}
    </header>
    <div className="social-sheet">{children}</div>
  </section>;
}

export function SocialFace({ seat, game, odd = false }: {
  seat: number; game?: string; odd?: boolean;
}) {
  return <span className="social-face">
    {game === "signal" ? <SignalFace seat={seat} odd={odd}/> : <SyncFace seat={seat}/>}
  </span>;
}

export function SocialPass({ view, names, disabled, pending, send, art, action }: Props & {
  art: ReactNode; action: string;
}) {
  const { stage, phase, turn, game } = view;
  return <div className="social-pass">
    <div className="social-pass-art">
      <svg viewBox="0 0 480 270" fill="none" aria-hidden>{art}</svg>
    </div>
    <div className="social-pass-info">
      <h2 aria-live="polite">Pass to {names[turn - 1]}</h2>
      <p>Keep the screen to yourself.</p>
      <button className="pill dark" disabled={disabled || pending}
        onClick={() => void send({ stage, phase, kind:"open" })}>
        {game === "signal" ? <LockKeyhole size={19}/> : <Eye size={20}/>}{action}
      </button>
    </div>
  </div>;
}

export function SocialWaiting({ view, names, seat, text }: Props & { text: string }) {
  return <div className="social-wait">
    <h2 aria-live="polite">
      {seat ? <Check aria-hidden/> : <Hourglass aria-hidden/>}
      {text}
    </h2>
    <div className="social-seats" role="list" aria-label="Ready players">
      {names.map((name, i) => <span key={i} role="listitem" data-ready={view.ready[i]}>
        <SocialFace seat={i+1} game={view.game}/>
        <span>{name}</span>
        {view.ready[i] ? <Check aria-label="Ready"/> : <Hourglass aria-label="Thinking"/>}
      </span>)}
    </div>
  </div>;
}

export function SocialNext({ view, names, seat, disabled, pending, send, mode }: Props) {
  const { stage, phase, winner, draw } = view;
  const done = !!winner || draw;
  const win = !draw && (mode === "solo" ? winner === 1 : mode === "online" && seat === winner);
  const score = view.game === "trivia" && view.count === 1 ? view.points[0] + " of " + view.rounds + " correct" : "";
  return <div className="social-next">
    {done ? <h2 aria-live="polite"><Trophy fill="#ffda65" aria-hidden/>
      {score || (draw ? "It’s a tie!" : win ? "You win!" : names[winner - 1] + " wins!")}
    </h2> : !seat && mode === "online" ? <p>Waiting for the next round</p> :
      <button className="pill dark" disabled={disabled || pending}
        onClick={() => void send({ stage, phase, kind:"next" })}>
        Next round <ArrowRight size={20}/>
      </button>}
  </div>;
}
