import { adjacent, trailHint, type TrailsView } from "./trails.js";

export function spelling(view: TrailsView, path: number[]) {
  return path.map(cell => view.board[cell]).join("");
}

// A swipe can start at either end. Send just the canonical forward spelling
// so the room engine accepts one wire representation for the chosen path.
export function readTrail(view: TrailsView, path: number[]) {
  const word = spelling(view, path);
  const backward = [...word].reverse().join("");
  const forward = view.words.indexOf(word);
  const index = forward < 0 ? view.words.indexOf(backward) : forward;
  const taken = index >= 0 && !!view.owners[index];
  const matches = (w: string) => w.startsWith(word) || w.endsWith(backward);
  const next = view.words.findIndex((w,i) => !view.owners[i] && matches(w));
  const wrong = taken || (next === -1 && !view.words.some(matches));
  const move = index < 0 || taken ? "" : (forward < 0 ? [...path].reverse() : path).join(".");
  return { word, move, index, next, taken, wrong };
}

export function extendTrail(size: number, path: number[], cell: number, dragging: boolean) {
  if (!Number.isInteger(cell) || cell < 0 || cell >= size * size) return path;
  const previous = path.indexOf(cell);
  if (previous === path.length - 1 && previous >= 0) return path;
  if (previous !== -1) return path.slice(0, previous+1);
  if (path.length && !adjacent(size, path[path.length-1], cell)) return dragging ? path : [cell];
  return path.length < 6 ? [...path, cell] : dragging ? path : [cell];
}

// Sample the segment between pointer events so a fast straight swipe doesn't
// skip letters. Only enter the inscribed disk to avoid grazing a neighbor
// when crossing a corner diagonally. Coordinates are in tile units.
export function traceTrail(size: number, path: number[], x0: number, y0: number, x1: number, y1: number) {
  // A captured pointer can end far outside the grid. Clip the segment before
  // sampling to keep the work bounded without skipping cells near the edge.
  const dx = x1-x0, dy = y1-y0;
  let start = 0, end = 1;
  for (const [origin, delta] of [[x0, dx], [y0, dy]]) {
    if (!delta) {
      if (origin < 0 || origin >= size) return path;
      continue;
    }
    const a = -origin / delta, b = (size - origin) / delta;
    start = Math.max(start, Math.min(a,b));
    end = Math.min(end, Math.max(a,b));
  }
  if (end <= start) return path;
  const count = Math.ceil(Math.hypot(dx,dy) * (end-start) * 8);
  for (let i = 1; i <= count; i++) {
    const t = start + (end-start) * i / count;
    const x = x0+dx*t, y = y0+dy*t;
    if (x < 0 || y < 0 || x >= size || y >= size) continue;
    const c=Math.floor(x), r=Math.floor(y);
    if ((x-c-.5)**2 + (y-r-.5)**2 <= .16) path = extendTrail(size,path,r*size+c,true);
  }
  return path;
}

// A draft belongs to one tab, seat, round and move number. It can restore a
// selection, never claim a word automatically or send a hint into a room.
export function readTrailDraft(raw: string | null, id: string, view: TrailsView) {
  const draft = { seconds: 0, paused: false, path: [] as number[], hint: { index: -1, cells: [] as number[] } };
  if (!raw) return draft;
  try {
    const data = JSON.parse(raw);
    if (data?.id !== id || data.at !== view.moves.length) return draft;
    if (view.solo && Number.isSafeInteger(data.seconds) && data.seconds >= 0) draft.seconds = data.seconds;
    if (view.winner || view.draw) return draft;
    draft.paused = view.solo && data.paused === true;
    const path: number[] = data.path;
    if (Array.isArray(path) && path.length <= 6 && path.every((cell,i) =>
      Number.isInteger(cell) && cell >= 0 && cell < view.board.length &&
      path.indexOf(cell) === i && (!i || adjacent(view.size, path[i-1], cell))) && !readTrail(view,path).move) {
      draft.path = path;
    }
    if (view.solo && Number.isInteger(data.steps) && data.steps > 0) {
      const cells = trailHint(view,data.hintIndex);
      if (cells && data.steps < cells.length) draft.hint = { index: data.hintIndex, cells: cells.slice(0,data.steps) };
    }
  } catch {}
  return draft;
}
