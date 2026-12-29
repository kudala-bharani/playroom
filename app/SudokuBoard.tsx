import type { SudokuView } from "../lib/sudoku.js";
import { Play } from "lucide-react";

export const digits = [1,2,3,4,5,6,7,8,9];
const row = (i: number) => Math.floor(i/9);
const col = (i: number) => i%9;
const box = (i: number) => Math.floor(i/27)*3 + Math.floor(i%9/3);

export function SudokuBoard({ view, select, selected, page, paused, resume, hint }: {
  view: SudokuView; select: (index: number) => void; selected: number; page: number[];
  paused: boolean; resume: () => void; hint: number;
}) {
  const { board, owners, last, wrong, winner, draw } = view;
  const ended = !!winner || draw;
  const value = board[selected];
  return <div className="sudoku-frame">
    <div className="sudoku-grid" role="group" aria-label="Sudoku grid" hidden={paused}>
      {board.map((digit,i) => {
        const owner = owners[i];
        const focus = !ended && i === selected;
        const same = !ended && !!digit && digit === value;
        const near = !ended && (row(i) === row(selected) || col(i) === col(selected) || box(i) === box(selected));
        const error = wrong && last === i;
        const notes = page[i];
        const label = "Row " + (row(i)+1) + ", column " + (col(i)+1) + ", " + (digit ?
          (owner ? String(digit) + (view.solo ? "" : ", Player " + owner) : "clue " + digit) :
          notes ? "notes " + digits.filter(n => notes & (1 << n)).join(", ") : "empty");
        return <button key={error ? "miss" + view.attempts : i} data-cell={i} data-value={digit}
          className={"sudoku-cell" + (focus ? " selected" : same ? " same" : near ? " near" : "") +
            (owner ? " player-" + owner : "") + (error ? " missed" : "") +
            (!ended && last === i && !error && !view.solo ? " recent" : "")}
          aria-label={label} aria-pressed={focus} tabIndex={!paused && i === selected ? 0 : -1}
          onClick={() => select(i)}>
          {digit ? <span className={owner ? "entry" : undefined}>{digit}</span> :
            focus && hint ? <span className="hint-digit">{hint}</span> :
            !!notes && <span className="pencil-marks" aria-hidden>
              {digits.map(n => <span key={n}>{notes & (1 << n) ? n : ""}</span>)}
            </span>}
        </button>;
      })}
    </div>
    {paused && <div className="sudoku-pause">
      <h2>Paused</h2>
      <button onClick={resume} className="pill dark"><Play size={16} fill="currentColor"/>Resume</button>
    </div>}
  </div>;
}
