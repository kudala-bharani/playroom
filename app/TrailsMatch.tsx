import { useEffect, useState, type CSSProperties } from "react";
import { Check, Clock3, Lightbulb, Pause, Route, Trophy, X } from "lucide-react";
import { readSession, writeSession } from "../lib/local";
import { formatTime } from "../lib/pencil";
import { TRAIL_BONUS, trailHint, trailLink, trailValue, type TrailsView } from "../lib/trails.js";
import { readTrail, readTrailDraft, spelling } from "../lib/trailInput";
import { DuelScores } from "./Arcade";
import { Confetti } from "./Match";
import { TurnNotice } from "./Strategy";
import { tileLabel, trailColor, TrailsBoard } from "./TrailsBoard";
import { useRecord } from "./useRecord";
import { useTimer } from "./useTimer";
import type { WordControls } from "./WordControls";

export function TrailsMatch({ view, id, title, message, offline, room, scores, won, done, closed,
    tools, play, available, obscured, editing }: WordControls & { view: TrailsView }) {
  const { size, solo, theme, moves, words, owners, points, turn } = view;
  const [draft] = useState(() => readTrailDraft(readSession("trails.draft"), id, view));
  const [paused, setPaused] = useState(draft.paused);
  const [path, setPath] = useState(draft.path);
  const [hint, setHint] = useState(draft.hint);
  const active = available && !paused;
  const seconds = useTimer(draft.seconds, solo && active);
  const best = useRecord("playroom.trails.best." + size, solo && done ? seconds : null, true);
  const { word, next, taken, wrong } = readTrail(view,path);
  useEffect(() => {
    writeSession("trails.draft", JSON.stringify({
      id, at: moves.length, seconds, paused, path, hintIndex: hint.index, steps: hint.cells.length,
    }));
  }, [id, moves.length, seconds, paused, path, hint]);
  useEffect(() => {
    editing(!!path.length || hint.index >= 0 || paused);
  }, [path, hint, paused, editing]);

  function clear() {
    setPath([]);
    setHint({ index: -1, cells: [] });
  }
  function submit(cells: number[]) {
    if (!active) return;
    const { move } = readTrail(view, cells);
    if (move) {
      clear();
      play(move);
    } else setPath(cells);
  }
  function help() {
    const index = hint.index >= 0 ? hint.index : next >= 0 ? next : owners.indexOf(0);
    const solution = trailHint(view, index);
    if (!solution) return;
    const count = Math.min(solution.length-1, hint.cells.length+1);
    setHint({ index, cells: solution.slice(0,count) });
    setPath([]);
  }

  const last = moves.length ? spelling(view, moves.at(-1)!.split(".").map(Number)) : "";
  const remaining = words.length - moves.length;
  const link = trailLink(view);
  const bonus = !!link && words.some((target, i) => !owners[i] && target.includes(link));
  const earned = trailValue(last, trailLink(view, 1));
  const result = solo ? "You found all " + words.length + " in " + formatTime(seconds) + "." :
    "Final score  " + points[0] + " – " + points[1];
  const notice = message || (done ? result : last ? last + " earned " + earned + " points." : "Score one point per letter.");
  const instruction = paused ? "Your timer is paused." :
    hint.cells.length > 1 ? "Follow the numbers for " + words[hint.index] + "." :
    hint.index >= 0 ? "Start " + words[hint.index] + " on the gold tile." :
    room && room.seat !== turn ? "Waiting for your friend…" :
    "Drag or tap neighboring letters.";
  return <>
    <div className="strategy-stage">
      <TrailsBoard view={view} path={path} active={active} paused={paused} resume={() => setPaused(false)}
        hint={hint.cells} select={setPath} submit={submit}/>
      {won && <Confetti/>}
    </div>
    <div className="strategy-rail">
      {(!solo || done || closed) && <TurnNotice title={title} detail={notice} win={won} offline={offline}/>}
      {solo ? <div className="arcade-stats trail-stats">
        <div><span><Clock3 fill="#b5e5ff"/>Time</span><b>{formatTime(seconds)}</b></div>
        <div><span><Route/>Found</span><b>{moves.length} / {words.length}</b></div>
        <div><span><Trophy fill="#ffda65"/>Best</span><b>{best === null ? "–" : formatTime(best)}</b></div>
      </div> : <DuelScores points={points} scores={scores} room={room} active={done || closed ? undefined : turn}/>}
      <div className="trail-bank">
        <h2>{theme}{!solo && <small>{remaining} left</small>}</h2>
        <ul className={"trail-words count-" + words.length} aria-label="Words to find" aria-live="polite">
          {words.map((target, i) => <li key={target} data-word={target} data-owner={owners[i]}
            className={owners[i] ? "claimed" : hint.index === i || (word && !wrong && !paused &&
              (target.startsWith(word) || target.endsWith([...word].reverse().join("")))) ? "possible" : ""}
            style={{"--color": trailColor(view,i)} as CSSProperties}>
              {paused ? "•".repeat(target.length) : target}
              {owners[i] ? <Check aria-label={solo ? "Found" : "Player " + owners[i]}/> :
                !solo && <small className={link && target.includes(link) ? "linked" : undefined}
                  aria-label={trailValue(target, link) + " points"}>+{trailValue(target, link)}</small>}
          </li>)}
        </ul>
      </div>
      {!done && !closed && <div className={"trail-preview" + (wrong ? " wrong" : "")} role="status">
        {word && !paused ? <>
          <b>{word}</b>{wrong && <span>{taken ? "Already found" : "No match"}</span>}
          <button aria-label="Clear trail" onClick={clear}><X size={18}/></button>
        </> : bonus ? <span className="trail-bonus">Words with <b>{link}</b> earn {TRAIL_BONUS} extra points.</span> :
        <>{instruction}{hint.index >= 0 && !paused && <>
          <span className="sr-only">{hint.cells.map((cell,i) => " Step " + (i+1) + ". " + tileLabel(view,cell) + ".")}</span>
          <button aria-label="Clear hint" onClick={clear}><X size={18}/></button>
        </>}</>}
      </div>}
      <div className="strategy-tools">
        {solo && !done && !paused && <>
          <button className="tool" onClick={help} disabled={obscured}><Lightbulb/>Hint</button>
          <button className="tool pause-trail" aria-label="Pause" onClick={() => setPaused(true)}><Pause/></button>
        </>}
        {tools}
      </div>
    </div>
  </>;
}
