import { roomName } from "../lib/online";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown, Check, ChevronLeft, ChevronRight, CircleHelp, Flag, Handshake,
  ListOrdered, RotateCcw, StepForward, Trophy, Undo2, WifiOff, X,
} from "lucide-react";
import { restoreChess, type ChessPosition } from "../lib/chess.js";
import { canUndoChess, type LocalChess } from "../lib/chessLocal";
import type { ChessRoom } from "../lib/online";
import { ChessBoard } from "./ChessBoard";
import { ChessPiece } from "./ClassicArt";
import { Dialog } from "./Dialogs";
import { Confetti } from "./Match";
import { StrategyTitle, TurnNotice, ResultAction, useMoveSound, type MatchActions } from "./Strategy";

const guide = [
  ["K","King","One square in any direction. Keep it out of check."],
  ["Q","Queen","Any distance along a row, column or diagonal."],
  ["R","Rook","Any distance along a row or column."],
  ["B","Bishop","Any distance diagonally."],
  ["N","Knight","Two squares one way, then one across. It can jump over pieces."],
  ["P","Pawn","One square forward, or two on its first move. Capture diagonally. Promote on the last rank."],
];

export function ChessRules({ close }: { close:()=>void }) {
  return <>
    <h2 id="dialog-title">How to play</h2>
    <p>Trap the other king in check with no escape to win by checkmate.</p>
    <ul className="rules chess-rules">
      {guide.map(([piece,name,text]) => <li key={piece}>
        <span className="guide-piece"><ChessPiece piece={piece}/></span><span><b>{name}</b> · {text}</span>
      </li>)}
    </ul>
    <details className="special-moves">
      <summary>Special moves &amp; draws</summary>
      <p><b>Castling</b> moves the king two squares toward a rook. Neither can have moved. Clear the path and keep the king out of check before, during and after the move.</p>
      <p><b>En passant</b> lets a pawn capture a neighboring pawn that just moved two squares, as if it had moved one. It must be your next move.</p>
      <p>Draws are automatic for stalemate, insufficient material, threefold repetition or 50 moves each without a capture or pawn move.</p>
    </details>
    <p className="keyboard-hint">Drag a piece, or tap it and a highlighted square. You can also use arrow keys and Enter.</p>
    <button className="pill dark wide" onClick={close}>Got it</button>
  </>;
}

const outcomes = {
  mate:"Checkmate", stalemate:"Stalemate", material:"Insufficient material",
  repetition:"Threefold repetition", fifty:"Fifty-move rule", "":"",
};

function moveLabel(ply:number, san:string[]) {
  return ply === 0 ? "Starting position" : Math.ceil(ply/2) + (ply%2 ? ". " : "… ") + san[ply-1];
}

function CapturedPieces({ taken }: { taken:string }) {
  if (!taken) return null;
  const names:Record<string,string> = {q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
  return <section className="chess-taken" aria-label="Captured pieces">
    {["White","Black"].map(side => {
      const pieces = side === "White" ? "qrbnp" : "QRBNP";
      const counts = [...pieces].map(piece => ({piece, count:taken.split(piece).length-1})).filter(item => item.count);
      return counts.length > 0 && <div key={side}>
        <strong>{side} took</strong>
        {counts.map(({piece,count}) => {
          const label = count+" "+names[piece.toLowerCase()]+(count>1?"s":"");
          return <span key={piece} title={label} aria-label={label} role="img">
            <ChessPiece piece={piece}/>{count>1 && <small>×{count}</small>}
          </span>;
        })}
      </div>;
    })}
  </section>;
}

function Timeline({ san, ply, change, captured }: { san:string[]; ply:number; change:(to:number)=>void; captured:string }) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !list.current) return;
    const current = list.current.querySelector<HTMLElement>('[aria-current="step"]');
    if (current) list.current.scrollTop = current.offsetTop - (list.current.clientHeight-current.clientHeight)/2;
  },[open,ply]);
  function jump(to:number) { setOpen(false); change(to); }
  return <>
    <div className="move-strip" role="group" aria-label="Review moves">
      <button aria-label="Previous move" title="Previous move" disabled={!ply} onClick={() => jump(ply-1)}><ChevronLeft/></button>
      <button className="move-log" aria-label="Move history" title="Move history" onClick={() => setOpen(true)} disabled={!san.length}>
        {san.length > 0 && <ListOrdered/>}<span>{moveLabel(ply,san)}</span>
      </button>
      <button aria-label="Next move" title="Next move" disabled={ply === san.length} onClick={() => jump(ply+1)}><ChevronRight/></button>
      <button aria-label="Latest position" title="Latest position" disabled={ply === san.length} onClick={() => jump(san.length)}><StepForward/></button>
    </div>
    {open && <Dialog close={() => setOpen(false)}>
      <h2 id="dialog-title">Move history</h2>
      <p>Pick a move to see the position.</p>
      <CapturedPieces taken={captured}/>
      <div className="move-head"><span/><b>White</b><b>Black</b></div>
      <div className="move-list" ref={list}>
        {san.map((text,i) => <div key={i}>
          {i%2===0 && <b>{1+i/2}</b>}
          <button aria-label={moveLabel(i+1,san)} aria-current={ply===i+1 ? "step":undefined} onClick={() => jump(i+1)}>{text}</button>
        </div>)}
      </div>
      <button className="pill dark wide" onClick={() => jump(san.length)}>Latest position</button>
    </Dialog>}
  </>;
}

function resignationPrompt(close:()=>void, resign:()=>void) {
  return <Dialog close={close}>
    <h2 id="dialog-title">Resign game?</h2>
    <p>Your opponent wins this round. You can both play again in the same room.</p>
    <div className="confirm-row">
      <button className="pill light" onClick={close}>Keep playing</button>
      <button className="pill dark" onClick={resign}>Resign</button>
    </div>
  </Dialog>;
}

interface Props extends MatchActions {
  local: LocalChess|null;
  room: ChessRoom|null;
  act: (move:string)=>void;
}

export function ChessMatch(props:Props) {
  const {local,room,act,reconnecting,pending,error,expired,undo,again,rules} = props;
  const {position, round, scores} = room || local!;
  const {moves,san,winner,draw,starter,turn} = position;
  const [review, setReview] = useState<{round:number; ply:number}|null>(null);
  const [prompt, setPrompt] = useState<{kind:"resign"|"draw"; round:number}|null>(null);
  const [flip, setFlip] = useState(false);
  const closePrompt = () => setPrompt(null);
  const solo = local?.mode === "solo";
  const self = room?.seat ?? (solo ? 1 : 0);
  const names = room ? [roomName(room,1),roomName(room,2)] : solo ? ["You","Bot"] : ["Player 1","Player 2"];
  const side = (seat:number) => seat===starter ? "White" : "Black";
  const flipped = (!!self && self!==starter) !== flip;
  const closed = room?.status==="closed" || expired;
  const ended = !!winner || draw;
  const ply = review && review.round === round && review.ply < moves.length && !closed ? review.ply : moves.length;
  const reviewing = ply < moves.length;
  const viewed = useMemo<ChessPosition>(() => ply === position.moves.length ? position :
    restoreChess({ game:"chess", starter, moves:position.moves.slice(0,ply) }) ?? position,[position,ply,starter]);
  const available = !pending && !reconnecting && !closed && !ended && !reviewing;
  const mine = (!self && !room) || turn === self;
  const away = room && !!self && !room.online[2-room.seat] && !closed;
  const offered = !!room?.offer && room.offer !== self;
  const win = !!winner && !closed && !reviewing;
  const celebrate = win && (!self || self === winner);
  useMoveSound(moves.length,celebrate,!!san.at(-1)?.includes("x") || position.check);
  const title = closed ? expired ? "Room expired" : "Room closed" :
    reviewing ? "Reviewing moves" :
    winner ? winner === self ? "You win!" : names[winner-1]+" wins!" :
    draw ? "Draw!" : turn === self ? "Your turn" : names[turn-1]+"’s turn";
  const result = room?.timedOut ? "Time’s up" : room?.ending === "agreement" ? "Draw agreed" : room?.ending === "resign" ? "By resignation" : outcomes[position.reason];
  const detail = closed ? expired ? "Start a new game to continue" : "Your friend left the room" :
    reconnecting ? "Reconnecting…" : error || (
      reviewing ? "Move "+ply+" of "+moves.length :
      ended ? room?.rematch.some(Boolean) ? "One of two ready to play again" : result :
      away ? "Your friend is reconnecting" :
      position.check ? side(turn)+" is in check!" :
      pending ? "Updating…" : !mine && solo ? "Thinking…" :
      offered ? "Your friend offered a draw" : room?.offer ? "Draw offered" :
      side(turn)+" to move"
    );
  function changePly(to:number) {
    setReview(to === moves.length ? null : {round,ply:to});
  }
  return (
    <main className="strategy chess-match">
      <StrategyTitle game="chess" code={room?.code} round={round} solo={solo} difficulty={local?.difficulty}/>
      <div className="strategy-stage">
        <div className="chess-frame">
          <ChessBoard position={viewed} flipped={flipped} enabled={available && mine} move={act}/>
        </div>
        {celebrate && <Confetti/>}
      </div>
      <div className="strategy-rail">
        <section className="chess-players" aria-label="Players">
          {[starter,3-starter].map(seat => {
            const turnNow = !closed && (ended && !reviewing ? seat===winner : seat===viewed.turn);
            return <div key={seat} className="chess-player" aria-current={turnNow?"true":undefined}>
              <span className="chess-avatar"><ChessPiece piece={seat===starter?"K":"k"}/></span>
              <span><strong>{names[seat-1]}</strong><span>{side(seat)}</span></span>
              {!!scores[seat-1] && <span className="won"><Trophy size={15} fill="#ffe075"/>{scores[seat-1]}<span className="sr-only"> wins</span></span>}
              {!!away && seat!==self && <WifiOff className="away" size={15} aria-label="Disconnected"/>}
            </div>;
          })}
        </section>
        <TurnNotice win={win} title={title} detail={detail} offline={!!away && !ended && !reviewing}/>
        {!closed && <Timeline key={round} ply={ply} san={san} captured={viewed.captured} change={changePly}/>}
        {room && !!self && offered && available && <div className="draw-reply">
          <button className="tool" onClick={() => act("accept")}><Check/>Accept draw</button>
          <button className="tool" onClick={() => act("decline")}><X/>Decline</button>
        </div>}
        <div className="strategy-tools">
          {reviewing ? <button className="pill dark replay" onClick={() => changePly(moves.length)}>
            <StepForward size={18}/>{ended ? "Final position" : "Back to game"}
          </button> : (closed || ended) && <ResultAction room={room} closed={closed} actions={props}/>}
          {local && !ended && !reviewing && <button className="tool" disabled={!canUndoChess(local)} onClick={undo}><Undo2/>Undo</button>}
          {!closed && <button className="tool" onClick={() => setFlip(!flip)} aria-label="Flip board"><ArrowUpDown/>Flip</button>}
          {local && !ended && !reviewing && <button className="tool" onClick={again}><RotateCcw/>Restart</button>}
          {room && !!self && !ended && !closed && !reviewing && <>
            {!offered && <button className="tool" disabled={!available} aria-label={room.offer ? "Withdraw offer" : "Offer draw"}
              title={room.offer ? "Withdraw offer" : "Offer draw"} onClick={() => room.offer ? act("decline") : setPrompt({kind:"draw",round})}>
              <Handshake/>{room.offer ? "Withdraw" : "Draw"}
            </button>}
            <button className="tool" disabled={!available} onClick={() => setPrompt({kind:"resign",round})}><Flag/>Resign</button>
          </>}
          <button className="tool help" aria-label="How to play" title="How to play" onClick={rules}><CircleHelp/></button>
        </div>
      </div>
      {prompt?.round === round && prompt.kind === "resign" && !ended && !closed &&
        resignationPrompt(closePrompt, () => { closePrompt(); act("resign"); })}
      {prompt?.round === round && prompt.kind === "draw" && !ended && !closed && <Dialog close={closePrompt}>
        <h2 id="dialog-title">Offer a draw?</h2>
        <p>Your friend can accept, decline or keep playing.</p>
        <div className="confirm-row">
          <button className="pill light" onClick={closePrompt}>Cancel</button>
          <button className="pill dark" onClick={() => { closePrompt(); act("offer"); }}>Offer draw</button>
        </div>
      </Dialog>}
    </main>
  );
}
