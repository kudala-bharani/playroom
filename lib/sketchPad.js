// A 640 × 400 logical sheet gives touch, pen and mouse the same coordinates.
// One base-64 triple per point keeps a live stroke well below a room message.
// Every dot starts a stroke, followed by its brush index and one or more points.
export const PAPER_WIDTH = 640;
export const PAPER_HEIGHT = 400;
export const MAX_INK = 12288;
export const MAX_STROKES = 192;
export const PALETTE = ["#201f2f","#ef4341","#fc852b","#f7c325","#24ad73","#2876e8","#924dd6","#ec5097"];
export const NIBS = [5,10,20];
export const RUBBER = PALETTE.length * NIBS.length;
export const PAPER_COLOR = "#fffefa";

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const BATCH = 600;

/**
 * @typedef {[number,number]} Point
 * @typedef {{ color:string, width:number, erase:boolean, path:Point[] }} PenStroke
 */

/** @param {number} x @param {number} y @param {number} [start] */
export function inkPoint(x, y, start) {
  const n = Math.max(0,Math.min(639,Math.round(x))) + PAPER_WIDTH * Math.max(0,Math.min(399,Math.round(y)));
  return (start === undefined ? "" : "." + DIGITS[start]) + DIGITS[n >> 12] + DIGITS[(n >> 6) & 63] + DIGITS[n & 63];
}

/** @param {string} data @param {number} i */
function readPoint(data, i) {
  return DIGITS.indexOf(data[i]) * 4096 + DIGITS.indexOf(data[i+1]) * 64 + DIGITS.indexOf(data[i+2]);
}

/** @param {unknown} ink */
export function validInk(ink) {
  if (typeof ink !== "string" || ink.length > MAX_INK) return false;
  if (!ink.length) return true;
  if (ink[0] !== "." || /[^.A-Za-z0-9_-]/.test(ink)) return false;
  const pieces = ink.slice(1).split(".");
  if (pieces.length > MAX_STROKES) return false;
  for (const piece of pieces) {
    if (piece.length < 4 || piece.length % 3 !== 1 || DIGITS.indexOf(piece[0]) > RUBBER) return false;
    for (let i=1;i<piece.length;i+=3) if (readPoint(piece,i) >= PAPER_WIDTH * PAPER_HEIGHT) return false;
  }
  return true;
}

/** @param {string} ink @returns {PenStroke[]} */
export function readInk(ink) {
  if (!ink) return [];
  return ink.slice(1).split(".").map(data => {
    const brush = DIGITS.indexOf(data[0]), erase = brush === RUBBER;
    /** @type {Point[]} */
    const path = [];
    for (let i=1;i<data.length;i+=3) {
      const point = readPoint(data,i);
      path.push([point % PAPER_WIDTH, Math.floor(point / PAPER_WIDTH)]);
    }
    return { erase, color:erase ? PAPER_COLOR : PALETTE[brush % PALETTE.length],
      width:erase ? 30 : NIBS[Math.floor(brush / PALETTE.length)], path };
  });
}

// The artist edits locally, even while last frame's request is in flight.
// Find a common stroke boundary after undo/clear and never split a point.
/** @param {string} acknowledged @param {string} draft */
export function inkPatch(acknowledged, draft) {
  let from = acknowledged.length;
  while (from > 0 && !draft.startsWith(acknowledged.slice(0,from))) {
    from = Math.max(0,acknowledged.lastIndexOf(".",from - 1));
  }
  let end = from;
  while (end < draft.length) {
    const step = draft[end] === "." ? 5 : 3;
    if (end + step - from > BATCH) break;
    end += step;
  }
  return {from, data:draft.slice(from,end)};
}

/** @param {string} ink @param {number} from @param {string} data */
export function patchInk(ink,from,data) {
  if (!Number.isSafeInteger(from) || from < 0 || from > ink.length ||
      typeof data !== "string" || data.length > BATCH) return null;
  if (from < ink.length && ink[from] !== ".") return null;
  const next = ink.slice(0,from) + data;
  return next !== ink && validInk(next) ? next : null;
}
