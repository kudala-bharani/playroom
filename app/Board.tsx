"use client";

import { useId, useState, type CSSProperties, type KeyboardEvent } from "react";

type Position = {
  game: string;
  board: readonly number[];
  turn: number;
  winner: number;
  draw: boolean;
  line: readonly number[];
  last: number;
  starter: number;
};

type BoardProps = {
  position: Position;
  disabled: boolean;
  onMove: (move: number) => void;
};

const ink = "#201f2f";
const cream = "#fffdf6";
const coral = "#ff6654";
const cross = "M-39-23a11.314 11.314 0 0 1 16-16L0-16 23-39a11.314 11.314 0 0 1 16 16L16 0l23 23a11.314 11.314 0 0 1-16 16L0 16l-23 23a11.314 11.314 0 0 1-16-16L-16 0Z";
const ring = "M-43 0a43 43 0 1 0 86 0a43 43 0 1 0-86 0M-20 0a20 20 0 1 0 40 0a20 20 0 1 0-40 0";
const star = "M0-20 6-7 20-6 10 4 12 18 0 11-12 18-10 4-20-6-6-7Z";

function Mark({ player }: { player: number }) {
  const x = player === 1;
  return (
    <g stroke={ink} strokeWidth="4.5" strokeLinejoin="round" fillRule="evenodd">
      <path d={x ? cross : ring} transform="translate(0 3)" fill={x ? "#cf4241" : "#395ac8"} />
      <path d={x ? cross : ring} transform="translate(0 -3)" fill={x ? coral : "#5594ff"} />
      <path d={x ? "M-36-33q1-8 9-5l6 6M24-32l5-5" : "M-34-11q5-20 25-26M1-38h3"}
        stroke="#fff" strokeWidth="4.2" strokeOpacity=".68" strokeLinecap="round" fill="none" />
    </g>
  );
}

function Coin({ player }: { player: number }) {
  const red = player === 1;
  return (
    <g strokeLinejoin="round">
      <circle r="34" stroke={ink} strokeWidth="4" fill={red ? "#d7403c" : "#e59321"} />
      <circle r="31.4" cy="-2" fill={red ? coral : "#ffcf46"} />
      {red
        ? <circle r="17" cy="-1" fill="#ff7966" stroke="#d7443c" strokeWidth="3.5" />
        : <path d={star} transform="translate(0 -1)" fill="#ffe176" stroke="#e19221" strokeWidth="3.5" />}
      <path d="M-24-11q4-12 17-15M1-27h1" fill="none" stroke="white" strokeWidth="3.6"
        strokeLinecap="round" strokeOpacity=".76" />
    </g>
  );
}

/** Shares the board's artwork with the score and turn indicators. */
export function Piece({ game, player }: { game: string; player: number }) {
  const tic = game === "tic";
  return (
    <svg width="100%" height="100%" viewBox={tic ? "-50 -50 100 100" : "-37 -37 74 74"}
      aria-hidden="true" focusable="false" style={{ display: "block" }}>
      {tic ? <Mark player={player} /> : <Coin player={player} />}
    </svg>
  );
}

function Sparkle({ x, y }: { x: number; y: number }) {
  return (
    <path transform={`translate(${x} ${y})`} d="M0-15Q2-2 13 0Q2 2 0 15Q-2 2-13 0Q-2-2 0-15Z"
      stroke={ink} strokeWidth="2.8" strokeLinejoin="round" fill={cream} />
  );
}

// A piece enters once, even when an undo makes it the most recent move again.
function PlacedMark({ player, last }: { player: number; last: boolean }) {
  const [animate] = useState(last);
  return <g className={animate ? "pr-stamp" : undefined}><Mark player={player} /></g>;
}

function Tiles({ position, preview }: { position: Position; preview: number }) {
  const { board, line, turn, last } = position;
  return (
    <svg viewBox="0 0 520 520" aria-hidden="true" focusable="false">
      <rect x="1" y="10" width="518" height="510" rx="45" fill={ink} />
      <rect x="5" y="10" width="510" height="502" rx="41" fill="#8760d7" />
      <rect x="3" y="3" width="514" height="496" rx="41" fill="#b69aff" stroke={ink} strokeWidth="4.5" />
      <path d="M10 55V45Q10 10 46 10H465" stroke="#dfccff" strokeWidth="5" fill="none" strokeLinecap="round" />
      {board.map((player, i) => {
        const winning = line.includes(i);
        const hover = i === preview;
        return (
          <g key={i} transform={`translate(${100 + i % 3 * 160} ${90 + Math.floor(i / 3) * 160})`}>
            <rect x="-73" y="-65" width="146" height="142" rx="23" stroke={ink}
              strokeWidth="3.8" fill={winning ? "#e5a532" : "#dfd3c5"} />
            <g className={hover ? "pr-tile pr-raised" : "pr-tile"}>
              <rect x="-73" y="-70" width="146" height="140" rx="23" stroke={ink}
                strokeWidth="3.8" fill={winning ? "#ffdf70" : cream} />
              {player !== 0 && <PlacedMark player={player} last={i === last} />}
              {hover && <g opacity=".3"><Mark player={turn} /></g>}
              {winning && (
                <g className="pr-win">
                  <Sparkle x={-53} y={-49} />
                  <Sparkle x={53} y={49} />
                </g>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

const slots = Array.from({ length: 42 }, (_, i) => ({
  x: 68 + i % 7 * 84,
  y: 62 + Math.floor(i / 7) * 84,
}));
const holes = slots.map(({ x, y }) => `M${x - 34} ${y}a34 34 0 1 0 68 0a34 34 0 1 0-68 0Z`).join("");

function landingRow(board: readonly number[], column: number) {
  for (let row = 5; row >= 0; row--) {
    if (!board[row * 7 + column]) return row;
  }
  return -1;
}

function PlacedCoin({ player, index, last }: { player: number; index: number; last: boolean }) {
  const [animate] = useState(last);
  const { x, y } = slots[index];
  // Each coin starts just above the rack. Free-fall time scales with sqrt(distance).
  const distance = y + 22;
  const motion = {
    "--pr-start": `-${distance}px`,
    animationDuration: `${Math.round(Math.sqrt(distance) * 19)}ms`,
  } as CSSProperties;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={animate ? "pr-drop" : undefined} style={motion}>
        <Coin player={player} />
        {last && <circle r="4.5" fill={ink} stroke={cream} strokeWidth="2.2" />}
      </g>
    </g>
  );
}

function Rack({ position, preview }: { position: Position; preview: number }) {
  const clip = useId();
  const { board, line, last, turn } = position;
  const target = preview >= 0 ? landingRow(board, preview) * 7 + preview : -1;
  return (
    <svg viewBox="0 0 640 560" aria-hidden="true" focusable="false">
      <defs><clipPath id={clip}><path d={holes} /></clipPath></defs>
      <rect x="1" y="12" width="638" height="548" rx="44" fill={ink} />
      <rect x="5.5" y="12" width="629" height="539" rx="40" fill="#395bcc" />
      <rect x="3" y="3" width="634" height="538" rx="42" fill="#5588fa" stroke={ink} strokeWidth="4.8" />
      <path d="M11 64V45Q11 11 45 11H580" stroke="#9cc9ff" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d={holes} fill="#94c6ff" transform="translate(0 4)" />
      <g clipPath={`url(#${clip})`}>
        <rect width="640" height="560" fill="#cfc6b8" />
        <path d={holes} fill={cream} transform="translate(0 7)" />
        {target >= 0 && (
          <g transform={`translate(${slots[target].x} ${slots[target].y})`} opacity=".38">
            <Coin player={turn} />
          </g>
        )}
        {board.map((player, index) => player !== 0 && (
          <PlacedCoin key={`${index}-${player}`} player={player} index={index} last={last === index} />
        ))}
      </g>
      <path d={holes} fill="none" stroke={ink} strokeWidth="3.8" />
      {line.map(i => (
        <g key={i} transform={`translate(${slots[i].x} ${slots[i].y})`} className="pr-win pr-coin-win">
          <circle r="37.5" stroke={cream} strokeWidth="4.5" fill="none" />
          <Sparkle x={25} y={-25} />
        </g>
      ))}
    </svg>
  );
}

function label(position: Position, move: number, blocked: boolean) {
  const { board, turn, last, line, game } = position;
  const suffix = (i: number) => `${i === last ? ", last move" : ""}${line.includes(i) ? ", winning" : ""}`;
  if (game === "tic") {
    const names = ["empty", "X", "O"];
    const where = `Row ${Math.floor(move / 3) + 1}, column ${move % 3 + 1}`;
    return `${where}, ${names[board[move]]}${suffix(move)}${blocked ? "" : `. Place ${names[turn]}`}`;
  }
  const names = ["", "coral", "yellow"];
  const row = landingRow(board, move);
  const stack = [];
  for (let i = move + 35; i >= move && board[i]; i -= 7) {
    stack.push(`${names[board[i]]}${suffix(i)}`);
  }
  const contents = stack.length ? `from bottom to top, ${stack.join(", ")}` : "empty";
  const action = row < 0 ? ". Full" : blocked ? "" : `. Drop ${names[turn]} into row ${row + 1}`;
  return `Column ${move + 1}, ${contents}${action}`;
}

function navigate(event: KeyboardEvent<HTMLButtonElement>, i: number, tic: boolean) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const columns = tic ? 3 : 7;
  const x = i % columns;
  const y = Math.floor(i / columns);
  let next;
  switch (event.key) {
    case "ArrowLeft": next = y * columns + (x + columns - 1) % columns; break;
    case "ArrowRight": next = y * columns + (x + 1) % columns; break;
    case "ArrowDown": if (!tic) return; next = (i + 3) % 9; break;
    case "ArrowUp": if (!tic) return; next = (i + 6) % 9; break;
    case "Home": next = 0; break;
    case "End": next = tic ? 8 : 6; break;
    default:
      if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
      return;
  }
  event.preventDefault();
  event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-move="${next}"]`)?.focus();
}

// Transparent HTML buttons track the same coordinates as the SVG art. Keep
// occupied slots focusable so keyboard users can inspect the whole board.
function targetBounds(i: number, tic: boolean): CSSProperties {
  if (tic) {
    return {
      left: `${(27 + i % 3 * 160) / 5.2}%`,
      top: `${(20 + Math.floor(i / 3) * 160) / 5.2}%`,
      width: `${146 / 5.2}%`, height: `${147 / 5.2}%`, borderRadius: "16%",
    };
  }
  // Include the rack's outer margins in the first and last columns.
  return {
    left: i ? `${(slots[i].x - 42) / 6.4}%` : 0,
    width: `${(i === 0 || i === 6 ? 110 : 84) / 6.4}%`,
    top: 0, height: "100%", borderRadius: "28% / 5%",
  };
}

export function Board({ position, disabled, onMove }: BoardProps) {
  const tic = position.game === "tic";
  const [focus, setFocus] = useState(0);
  const [hover, setHover] = useState(-1);
  const locked = disabled || position.winner !== 0 || position.draw;
  const preview = !locked && position.board[hover] === 0 ? hover : -1;
  const game = tic ? "Tic-Tac-Toe" : "Four in a Row";
  return (
    <div className="pr-board" role="group" aria-label={`${game} board. Use arrow keys to navigate and Enter or Space to play.`}>
      {tic ? <Tiles position={position} preview={preview} /> : <Rack position={position} preview={preview} />}
      {Array.from({ length: tic ? 9 : 7 }, (_, i) => {
        const blocked = locked || position.board[i] !== 0;
        return (
          <button type="button" className="pr-target" key={i} data-move={i}
            style={targetBounds(i, tic)} aria-label={label(position, i, blocked)}
            aria-disabled={blocked} tabIndex={focus === i ? 0 : -1}
            onPointerMove={e => { if (e.pointerType !== "touch" && !e.buttons) setHover(i); }}
            onPointerLeave={() => setHover(-1)}
            onFocus={e => {
              setFocus(i);
              if (e.currentTarget.matches(":focus-visible")) setHover(i);
            }}
            onBlur={() => setHover(-1)}
            onKeyDown={e => navigate(e, i, tic)}
            onClick={() => {
              setHover(-1);
              if (!blocked) onMove(i);
            }}
          />
        );
      })}
    </div>
  );
}
