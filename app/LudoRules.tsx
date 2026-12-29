import { Dices, Flag, House, ShieldCheck, Swords, Zap } from "lucide-react";

export function LudoRules({ close }: { close: () => void }) {
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>Be first to get all four pawns home.</p>
    <ul className="rules ludo-rules">
      <li><Dices/><span>Roll a <b>six</b> to bring a pawn out. Otherwise, move a pawn already on the board.</span></li>
      <li><Flag/><span>Pick a highlighted pawn. A forced move or a turn with no moves happens automatically.</span></li>
      <li><Swords/><span>Move clockwise. Land on rivals to send all their pawns on that square back to the yard.</span></li>
      <li><ShieldCheck/><span>Starts and stars are safe. Pawns can share a square and pass each other.</span></li>
      <li><Zap/><span>Roll again after moving on a six, a capture or reaching home. A third six in a row ends your turn.</span></li>
      <li><House/><span>Follow your color into the center. You need the <b>exact roll</b> to reach home.</span></li>
    </ul>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}
