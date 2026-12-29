import assert from "node:assert/strict";
import { open, shot, btn, home, select, restart, room, join, leaveRoom, rematch, dropMoveResponse, run } from "./board-browser.mjs";
import { measureBoards } from "./check-lines-layout.mjs";
import { advanceDisc, startDisc } from "../lib/discLocal.js";
import { discMoves } from "../lib/discBot.js";

const title = {checkers: "Checkers", reversi: "Reversi"};
const cell = (p,i) => p.locator('.disc-cell[data-cell="'+i+'"]');
const snapshot = (p,game) => p.evaluate(g=>JSON.parse(sessionStorage.getItem("playroom."+g)),game);
const ready = (p,n) => p.locator('.disc-grid[data-moves="'+n+'"][data-active=true]').waitFor();
const settled = (p,game,n) => p.waitForFunction(({g,n})=>JSON.parse(sessionStorage.getItem("playroom."+g))?.position.moves.length===n,{g:game,n});
const each = fn => async () => { for (const game of Object.keys(title)) await fn(game); };
async function setup(p, game, mode="local", difficulty="medium", botFirst=false) {
  await home(p);
  await select(p,title[game],mode);
  if (mode==="solo") {
    await p.locator(".segments").first().getByText(difficulty,{exact:true}).click();
    if (botFirst) await btn(p,"Computer").click();
    await btn(p,"Start game").click();
  }
  await p.locator(mode==="online" ? ".room-code" : ".disc-grid").waitFor();
  if (mode!=="online") await settled(p,game,0);
  await btn(p,"Enable sound").waitFor();
}
async function play(p,board,move,touch=false) {
  const use = async button => touch ? button.tap() : button.click();
  if (board.game==="checkers" && board.chain<0) await use(cell(p,move>>6));
  const destination=cell(p,move&63);
  await destination.and(p.locator(".target")).waitFor();
  await use(destination);
  const next=advanceDisc(board,move);
  assert.ok(next);
  return next;
}
async function compare(p,board) {
  await p.locator('.disc-grid[data-moves="'+board.moves.length+'"][data-turn="'+board.turn+'"]').waitFor();
  const visible=await p.locator(".disc-cell").evaluateAll(elements=>{
    const values=[];
    for (const el of elements) values[+el.dataset.cell]=+el.dataset.piece;
    return values;
  });
  assert.deepEqual(visible,board.board);
}
function transcript(game) {
  // These two repeatable legal games exercise multiple jumps, kings,
  // forced passes and an early finish with one empty square.
  let seed=game==="checkers" ? 900 : 58;
  let p=startDisc(game,1);
  while (!p.winner && !p.draw) {
    const moves=discMoves(p);
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    p=advanceDisc(p,moves[Math.floor(seed*moves.length/4294967296)]);
    assert.ok(p.moves.length<300);
  }
  return p.moves;
}

async function layout(game) {
  for (const mobile of process.env.WEBKIT ? [false,true] : [false]) {
    const p=await open(mobile);
    await setup(p,game);
    await p.evaluate(()=>document.fonts.ready);
    const prefix=game+(mobile?"-mobile":"");
    assert.equal(await p.locator(".disc-player:not([aria-current])").evaluate(el=>getComputedStyle(el).boxShadow),
      "none","Only the active player is raised");
    await shot(p,prefix+"-start");
    if (game==="checkers") await cell(p,44).click();
    else if (!mobile) await cell(p,19).hover();
    else await btn(p,"Hint").tap().then(() => p.locator(".suggested").waitFor());
    await shot(p,prefix+"-selected");
    await measureBoards(p,prefix);
    await p.close();
  }
}
async function controls(game) {
  const p=await open(false,true);
  await setup(p,game);
  assert.equal(await p.locator(".disc-cell").count(),64);
  assert.equal(await p.locator(".disc-cell[tabindex='0']").count(),1);
  assert.ok(await btn(p,"Undo").isDisabled());
  const initial=startDisc(game,1);
  const move=discMoves(initial)[0];
  const first=advanceDisc(initial,move);
  await cell(p,0).click({force:true});
  await compare(p,initial);
  if (game==="checkers") {
    await cell(p,move>>6).focus();
    await p.keyboard.press("Enter");
    assert.equal(await p.locator(".chosen").count(),1);
    await p.keyboard.press("Escape");
    assert.equal(await p.locator(".chosen").count(),0);
    await p.keyboard.press("Space");
    await p.keyboard.press("ArrowUp");
    await p.keyboard.press("ArrowRight");
    assert.ok(await cell(p,move&63).evaluate(e=>document.activeElement===e));
  } else {
    await cell(p,move).hover();
    assert.equal(await p.locator(".preview").count(),first.last.flips.length);
    await cell(p,move+1).focus();
    await p.keyboard.press("ArrowLeft");
    assert.ok(await cell(p,move).evaluate(e=>document.activeElement===e));
  }
  await p.keyboard.press("Enter");
  await compare(p,first);
  await settled(p,game,1);
  await p.reload();
  await ready(p,1);
  await compare(p,first);
  await btn(p,"Undo").click();
  await ready(p,0);
  await compare(p,initial);
  await cell(p,game==="checkers" ? move>>6 : move).focus();
  await p.keyboard.press("h");
  await p.locator(".disc-cell.suggested").waitFor();
  await shot(p,game+"-hint");
  await compare(p,initial);
  await p.locator(".suggested").click();
  await settled(p,game,1);
  assert.ok(discMoves(initial).includes((await snapshot(p,game)).position.moves[0]));
  await restart(p);
  await ready(p,0);
  if (game==="checkers") {
    const from=await cell(p,move>>6).boundingBox();
    const to=await cell(p,move&63).boundingBox();
    await p.mouse.move(from.x+from.width/2,from.y+from.height/2);
    await p.mouse.down();
    await p.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:4});
    await p.keyboard.press("Escape");
    await p.mouse.up();
    await compare(p,initial);
    await cell(p,move>>6).dragTo(cell(p,0),{force:true});
    await compare(p,initial);
    await cell(p,move>>6).dragTo(cell(p,move&63),{steps:8});
    await compare(p,first);
  } else {
    await cell(p,move).click();
    await compare(p,first);
    const flip=p.locator(".disc-token.turning").first();
    assert.equal(await flip.evaluate(e=>getComputedStyle(e).animationName),"disc-turn");
  }
  await p.close();
  console.log(title[game],"keyboard, pointer, animation, hints, undo, refresh and restart passed");
}

async function local(game) {
  const p=await open(true);
  await setup(p,game);
  let board=startDisc(game,1);
  let continuation=false;
  let king=false;
  for (const move of transcript(game)) {
    const prior=board;
    board=await play(p,board,move,true);
    await settled(p,game,board.moves.length);
    if ((board.chain>=0 || board.passed) && !continuation) {
      continuation=true;
      await shot(p,game+"-continue");
      await p.reload();
      await ready(p,board.moves.length);
      assert.deepEqual((await snapshot(p,game)).position,board);
      await btn(p,"Undo").click();
      await ready(p,prior.moves.length);
      await compare(p,prior);
      board=await play(p,prior,move,true);
      await ready(p,board.moves.length);
    }
    if (board.last.crowned && !king) {
      king=true;
      assert.ok(await p.locator(".disc-crown").count());
      await shot(p,game+"-king");
      await p.setViewportSize({width:568,height:320});
      const player=p.locator(".disc-player").nth(board.last.seat-1);
      assert.ok(await player.locator("svg.lucide-crown").isVisible(),"Visible king count in landscape");
      await shot(p,game+"-king-landscape");
      await p.setViewportSize({width:390,height:844});
    }
    await compare(p,board);
  }
  assert.ok(continuation && (game==="reversi" || king));
  await btn(p,"Play again").waitFor();
  assert.equal(await btn(p,"Undo").count(),0);
  await shot(p,game+"-end");
  await p.reload();
  await btn(p,"Play again").click();
  await settled(p,game,0);
  const match=await snapshot(p,game);
  assert.equal(match.round,2);
  assert.equal(match.scores[board.winner-1],1);
  await compare(p,startDisc(game,2));
  await p.close();
  console.log(title[game],"full touch game, extra moves, replay, scores and alternating starter passed");
}

async function solo(game) {
  for (const level of ["easy","medium","hard"]) {
    const p=await open(level==="hard");
    const workers=[];
    p.on("worker",worker=>workers.push(worker.url()));
    const first=level==="hard";
    await setup(p,game,"solo",level,first);
    let initial=startDisc(game,first?2:1);
    if (first) {
      await ready(p,1);
      assert.ok(await btn(p,"Undo").isDisabled());
      const position=(await snapshot(p,game)).position;
      initial=advanceDisc(initial,position.moves[0]);
      assert.deepEqual(position,initial);
    }
    const n=initial.moves.length;
    const move=discMoves(initial)[0];
    await play(p,initial,move);
    await settled(p,game,n+1);
    await btn(p,"Undo").click();
    await ready(p,n);
    await p.waitForTimeout(730);
    await compare(p,initial);
    await play(p,initial,move);
    await ready(p,n+2);
    const played=await snapshot(p,game);
    assert.equal(played.options.difficulty,level);
    assert.equal(played.position.turn,1);
    assert.deepEqual(played.position,advanceDisc(advanceDisc(initial,move),played.position.moves.at(-1)));
    assert.ok(workers.length,"Worker started");
    await btn(p,"Undo").click();
    await ready(p,n);
    await compare(p,initial);
    await p.close();
  }
  console.log(title[game],"all three levels, starting seats, asynchronous replies and cancellation passed");
}
async function fallback(game) {
  const p=await open();
  await p.addInitScript(()=>{ Object.defineProperty(window,"Worker",{value:undefined}); });
  await setup(p,game,"solo","hard");
  await btn(p,"Hint").click();
  await p.locator(".suggested").click();
  await settled(p,game,1);
  await p.reload();
  await ready(p,2);
  const {position}=await snapshot(p,game);
  assert.equal(position.turn,1);
  assert.deepEqual(position,position.moves.reduce(advanceDisc,startDisc(game,1)));
  await btn(p,"Undo").click();
  await ready(p,0);
  await p.close();
  console.log(title[game],"hint, reloaded bot turn and undo when workers are unavailable passed");
}

async function fullSolo(game) {
  const p=await open(game==="reversi",true);
  await setup(p,game,"solo","hard");
  let board=startDisc(game,1);
  let didRefresh=false;
  while (!board.draw && !board.winner) {
    assert.ok(board.moves.length<500);
    const n=board.moves.length;
    if (board.turn===1) {
      await ready(p,n);
      const moves=discMoves(board);
      board=await play(p,board,moves[(n*7)%moves.length]);
    } else {
      if (!didRefresh && n>=6) {
        await settled(p,game,n);
        await p.reload();
        didRefresh=true;
      }
      await settled(p,game,n+1);
      const next=(await snapshot(p,game)).position;
      board=advanceDisc(board,next.moves[n]);
      assert.deepEqual(next,board);
    }
    await compare(p,board);
  }
  await btn(p,"Play again").click();
  await ready(p,1);
  const rematch=await snapshot(p,game);
  assert.equal(rematch.round,2);
  assert.equal(rematch.scores[board.winner ? board.winner-1 : 2],1);
  assert.deepEqual(rematch.position,advanceDisc(startDisc(game,2),rematch.position.moves[0]));
  await p.close();
  console.log(title[game],"complete solo game against Hard, rejoined a bot turn and played a rematch");
}

async function online(game) {
  const host=await open(), guest=await open(true);
  const players=[host,guest];
  await setup(host,game,"online");
  await room(host,r=>r.status==="waiting","created");
  await join(guest,host.url(),game==="checkers");
  await Promise.all(players.map(p=>p.locator(".disc-grid").waitFor()));
  assert.equal(await guest.locator(".disc-grid").getAttribute("data-rotated"),String(game==="checkers"));
  for (const p of players) {
    assert.equal(await btn(p,"Hint").count(),0);
    assert.equal(await btn(p,"Undo").count(),0);
    assert.equal(await btn(p,"Restart").count(),0);
  }
  await shot(guest,game+"-guest");
  const lost=await dropMoveResponse(host);
  let board=startDisc(game,1);
  let refreshed=false;
  for (const move of transcript(game)) {
    const actor=players[board.turn-1];
    const n=board.moves.length;
    await ready(actor,n);
    if (!refreshed && (board.passed || board.chain>=0)) {
      refreshed=true;
      await actor.reload();
      await ready(actor,n);
      await compare(actor,board);
    }
    board=await play(actor,board,move,actor===guest);
    const update=await room(actor,r=>r.position.moves.length===n+1,"played");
    assert.deepEqual(update.position,board);
  }
  assert.ok(lost() && refreshed);
  await Promise.all(players.map(async p=>{
    const state=await room(p,r=>r.status==="ended","ended");
    assert.equal(state.scores[board.winner-1],1);
    await compare(p,board);
    await btn(p,"Play again").waitFor();
  }));
  await rematch(players,2);
  await ready(guest,0);
  await compare(guest,startDisc(game,2));
  await leaveRoom(host,guest);
  await Promise.all(players.map(p=>p.close()));
  console.log(title[game],"online game, lost response, rejoin, rematch and leaving passed");
}

await run({layout:each(layout), controls:each(controls), local:each(local), solo:each(solo),
  fallback:each(fallback), checkers:()=>online("checkers"), reversi:()=>online("reversi"), full:each(fullSolo)});
