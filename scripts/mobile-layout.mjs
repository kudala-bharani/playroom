import { partyGames } from "../lib/gameOptions.js";

export const games = [
  "tic", "four", "ludo", "chess", "boxes", "mancala", "memory", "snake", "sudoku", "vault",
  "trails", "ladders", "hangman", "merge", "angle", "quiz", "lines", "rally", "checkers", "reversi",
  ...partyGames,
];
export const sizes = [
  [320, 500], [320, 568], [360, 640], [375, 667], [390, 740], [390, 844], [430, 915],
  [480, 810], [560, 760], [708, 608], [768, 1024], [480, 320], [544, 376], [568, 320],
  [667, 375], [844, 300], [844, 390],
];

// Bounding boxes alone miss transparent overlays intercepting a tap.
export function measure() {
  const problems = new Set();
  const name = e => e.classList[0] || e.tagName;
  const overlap = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 &&
    a.top < b.bottom - .5 && b.top < a.bottom - .5;
  const outside = r => r.left < -.5 || r.top < -.5 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
  const areas = document.querySelectorAll([
    ".brand", ".topbar nav", ".party-title", ".watch-title", ".watch-feeds",
    ".strategy-title", ".match-title", ".ludo-title", ".strategy-stage",
    ".match-body", ".ludo-field", ".sow-zone", ".strategy-rail", ".ludo-controls", ".ludo-tools",
    ".ludo-players", ".scores", ".turn", ".match-actions", ".mancala-match .strategy-tools",
    ".mancala-match .strategy-notice", ".in-game:has(.strategy, .match, .ludo-match, .mancala-match) .night-after.live",
  ].join(","));
  const visible = Array.from(areas).filter(e => e.checkVisibility({ visibilityProperty: true }));
  for (const [i, el] of visible.entries()) {
    const rect = el.getBoundingClientRect();
    if (outside(rect)) problems.add(name(el) + " off screen");
    if (el.matches(".match-body, .ludo-field, .sow-zone") && rect.width < 190) problems.add(name(el) + " too narrow");
    for (const other of visible.slice(0, i)) {
      if (overlap(rect, other.getBoundingClientRect())) problems.add(name(el) + " covers " + name(other));
    }
  }
  // Party boards can scroll vertically. Their room controls still need
  // to fit without scrolling in either orientation.
  const long = document.querySelector(".party-match, .watch-race, .waiting");
  if (long && !document.querySelector(".brand").checkVisibility({ visibilityProperty: true })) {
    problems.add("Missing brand button");
  }
  for (const el of document.querySelectorAll("button:enabled:not([aria-disabled=true]), input:enabled")) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const rect = el.getBoundingClientRect();
    if (long && !el.closest(".topbar")) {
      if (rect.left < -.5 || rect.right > innerWidth + 1) problems.add(name(el) + " horizontally clipped");
      if (rect.bottom > innerHeight || rect.top < 0) continue;
    }
    if (outside(rect)) problems.add(name(el) + " clipped");
    if (!el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))) {
      problems.add(name(el) + " tap intercepted");
    }
    if (el.matches(".tool, .nav-button, .sound, .night-button, .steer, .rally-steer, .sow-pit") && Math.min(rect.width, rect.height) < 28) {
      problems.add(name(el) + " too small");
    }
  }
  return [...problems];
}

export function gameAddress(base, game, mode) {
  const url = new URL(base);
  const options = { game, mode };
  if (["boxes", "ludo", "ladders", "memory"].includes(game)) {
    options.players = "4";
    options.bots = mode === "solo" ? "3" : "0";
  }
  if (game === "hangman" && mode === "local") options.players = "4";
  if (partyGames.includes(game)) {
    options.players = mode === "solo" && game === "sketch" ? "1" : "4";
    options.seconds = "0";
  }
  if (game === "boxes") options.size = "5";
  if (game === "memory") options.size = "12";
  if (game === "vault" || game === "trails") options.size = "6";
  if (game === "snake" || game === "rally") options.speed = "chill";
  url.search = new URLSearchParams(options).toString();
  return url.href;
}
