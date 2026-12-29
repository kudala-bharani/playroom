import { Check, ChevronsLeftRight, KeyRound, Minus } from "lucide-react";
import { VAULT_BONUS, VAULT_LIMIT, type VaultView } from "../lib/vault.js";

// The dial slides down as each new line of the combination log appears.
function Dial({ steps, opened }: { steps: number; opened: boolean }) {
  return <svg className="vault-dial" aria-hidden viewBox="0 0 380 216" fill="none"
    stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round">
    <g fill="#fffefa">
      <path d="M65 54Q65 69 79 72Q65 74 65 91Q64 74 50 72Q64 69 65 54Z"/>
      <path d="M305 129Q305 145 319 147Q305 149 305 165Q303 149 290 147Q303 145 305 129Z"/>
    </g>
    <path d="M48 33V48M41 40H55M330 109V124M323 116H337" strokeWidth="4.3"/>
    <path d="M40 137H64M49 152H64M315 64H338M315 79H329" stroke="#309c90"/>
    <circle cx="190" cy="114" r="93" fill="#32958d" stroke="none"/>
    <circle cx="190" cy="111" r="92" fill="#727498"/>
    <circle cx="190" cy="103" r="92" fill="#fffefa"/>
    <circle cx="190" cy="103" r="78" fill="#37354b"/>
    {Array.from({length: 12}, (_, i) =>
      <circle key={i} cx="190" cy="18" r="2.65" transform={"rotate(" + i*30 + " 190 103)"} fill="currentColor" stroke="none"/>)}
    <circle cx="190" cy="105" r="66" fill="#b77529"/>
    <circle cx="190" cy="99" r="66" fill="#ffcf47"/>
    <path d="M137 91A53 53 0 0 1 174 48" stroke="#fff3a8" strokeWidth="7"/>
    <g style={{ transformOrigin: "190px 99px", transform: "rotate(" + (opened ? 360 : 29 + steps * 68) + "deg)" }}>
      {Array.from({ length: 24 }, (_, i) =>
        <path key={i} d={i%3 ? "M190 39V44" : "M190 39V51"} transform={"rotate(" + i*15 + " 190 99)"}
          strokeWidth={i%3 ? 3 : 5}/>)}
      <path d="M181 42H199L190 58Z" fill="#ff6959" strokeWidth="3"/>
    </g>
    <circle cx="190" cy="102" r="38" fill="#e08c29"/>
    <circle cx="190" cy="97" r="38" fill="#ffed99"/>
    <path d="M184 99A12 12 0 1 1 196 99L200 118H180Z" fill="currentColor"/>
  </svg>;
}

export const markNames = ["No match", "Elsewhere", "Exact"];
export const markIcons = [Minus, ChevronsLeftRight, Check];

export function guessesLeft(count: number) {
  return count + (count === 1 ? " guess left" : " guesses left");
}

export function VaultDoor({ view }: { view: VaultView }) {
  const { solo, marks, moves, starter, locks, answer } = view;
  const opened = !!answer && moves.at(-1) === answer;
  const keys = VAULT_LIMIT - moves.length;
  const history = moves.map((word, i) => {
    const player = solo || i % 2 === 0 ? starter : 3 - starter;
    const fresh = marks[i].filter((mark, j) => mark === 2 && !marks.slice(0, i).some(row => row[j] === 2)).length;
    const earned = fresh + (word === answer ? VAULT_BONUS : 0);
    return <li className={"vault-line seat-" + player} key={word} data-guess={word}>
      {!solo && <span className="vault-seat" role="img" aria-label={"Player " + player}>P{player}</span>}
      {word.split("").map((letter, j) => {
        const mark = marks[i][j];
        const Icon = markIcons[mark];
        return <span key={j} data-mark={mark} className="vault-guess-letter"
          aria-label={letter + ", " + markNames[mark]} role="img">
          {letter}<Icon aria-hidden/>
        </span>;
      })}
      {!solo && <span className="vault-earned" role="img"
        aria-label={earned + (earned === 1 ? " point" : " points")}>+{earned}</span>}
    </li>;
  });
  return <div className={"vault-case" + (opened ? " open" : "")}>
    <i/><i/><i/><i/>
    <div className="vault-door">
      <div className="vault-locks" role="group" aria-label={answer ? "Answer" : "Combination"}>
        {locks.map((letter, i) => {
          const value = answer[i] || letter;
          return <span key={i} className={value ? letter ? "solved" : "revealed" : ""}
            aria-label={"Slot " + (i+1) + ", " + (value || "unknown")} role="img">
            <b key={value}>{value || "?"}</b>
          </span>;
        })}
      </div>
      <div className="vault-center" aria-live="polite" aria-relevant="additions">
        {moves.length > 0 && <ol className="vault-log" aria-label="Guess history">{history}</ol>}
        {moves.length < 5 && <Dial opened={opened} steps={moves.length}/>}
      </div>
      <div className="vault-keys" role="img" aria-label={guessesLeft(keys)}>
        {Array.from({length: VAULT_LIMIT}, (_,i) =>
          <KeyRound key={i} className={i < keys ? "unused" : ""} aria-hidden/>)}
      </div>
    </div>
  </div>;
}
