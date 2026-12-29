import { candidates } from "./sudoku.js";

export type Notebook = { marks: [number[], number[]]; seconds: number; selected: number; paused: boolean };

function cleanPage(board: number[], page?: number[]) {
  return board.map((digit, i) => {
    const mask = page?.[i];
    if (digit || !mask || !Number.isInteger(mask) || mask < 0 || mask > 1022) return 0;
    return candidates(board, i).reduce((bits, n) => bits | (mask & (1 << n)), 0);
  });
}

// A note belongs to one player and one puzzle. When another player fills
// a square, remove impossibilities from both books before showing a page.
export function prune(board: number[], marks: Notebook["marks"]): Notebook["marks"] {
  return [cleanPage(board, marks[0]), cleanPage(board, marks[1])];
}

export function readBook(raw: string | null, id: string, board: number[]): Notebook {
  const selected = Math.max(0, board.indexOf(0));
  if (raw) {
    try {
      const data = JSON.parse(raw);
      if (data?.id === id && Array.isArray(data.marks) && data.marks.length === 2 &&
          data.marks.every((page: unknown) => Array.isArray(page) && page.length === 81)) {
        return {
          marks: prune(board, data.marks),
          seconds: Number.isSafeInteger(data.seconds) && data.seconds >= 0 ? data.seconds : 0,
          selected: Number.isInteger(data.selected) && data.selected >= 0 && data.selected < 81 ? data.selected : selected,
          paused: data.paused === true,
        };
      }
    } catch {}
  }
  return { marks: [cleanPage(board), cleanPage(board)], seconds: 0, paused: false, selected };
}

export function pencil(marks: Notebook["marks"], seat: number, index: number, digit: number) {
  const copy: Notebook["marks"] = [...marks];
  const page = copy[seat-1] = marks[seat-1].slice();
  page[index] = digit ? page[index] ^ (1 << digit) : 0;
  return copy;
}

export function formatTime(seconds: number) {
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (hours ? hours + ":" : "") + two(Math.floor(seconds/60)%60) + ":" + two(seconds % 60);
}
