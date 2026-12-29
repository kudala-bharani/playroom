import assert from "node:assert/strict";
import { createChess, legalChess, restoreChess, stepChess } from "../lib/chess.js";
import { createBoxes, stepBoxes, chooseBoxes } from "../lib/boxes.js";
import { screens } from "./screen-sizes.mjs";

import { open, shot, btn, wait, home, select, restart, room, rooms, join, leaveRoom, rematch, dropMoveResponse, run } from "./board-browser.mjs";

const square = (p,name) => p.locator('[data-square="'+name+'"]');
const edge = (p,id) => p.locator('[data-edge="'+id+'"]');
const dot = (p,id) => p.locator('[data-dot="'+id+'"]');
const opening = ["f2f3","e7e5","g2g4","d8h4"];

async function chess(p,mode="local",level="Medium",side="White") {
  await select(p,"Chess",mode);
  if (mode==="solo") {
    await btn(p,level).click();
    await btn(p,side).click();
    await shot(p,"chess-setup-"+side);
    await btn(p,"Start game").click();
  }
  await p.locator(mode==="online"?".room-code":".chess-grid").waitFor();
}
async function boxes(p,people,bots=0,size=3,online=false,level="Medium") {
  await select(p,"Dots & Boxes",online?"online":people===1?"solo":"local");
  if (people!==1) {
    await btn(p,String(people)).click();
    assert.equal(await p.locator(".boxes-setup fieldset").nth(1).locator("button:disabled").count(),people-2);
  }
  if (bots) await btn(p,bots+(bots===1?" bot":" bots")).click();
  await btn(p,size+" × "+size).click();
  if (bots && !online) await btn(p,level).click();
  assert.equal(await p.locator(".lineup-piece").count(),people+bots);
  await shot(p,"boxes-setup-"+people+"-"+bots);
  await btn(p,online?"Create room":"Start game").click();
  await p.locator(online?".room-code":".boxes-grid").waitFor();
  if (!online) assert.equal(await p.locator(".box-edge").count(),size*(size+1)*2);
}
async function drag(p,from,to,check) {
  const a=await from.boundingBox(), b=await to.boundingBox();
  await p.mouse.move(a.x+a.width/2,a.y+a.height/2);
  await p.mouse.down();
  await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:7});
  if (check) await check();
  await p.mouse.up();
}
async function move(p,uci,touch=false) {
  const action = touch ? "tap" : "click";
  const from = uci.slice(0,2), to = uci.slice(2,4);
  await p.locator('[data-square="'+from+'"].selectable').waitFor();
  await square(p,from)[action]();
  await p.locator('[data-square="'+to+'"]:is(.legal,.capture)').waitFor();
  await square(p,to)[action]();
}
async function setupMoves(p,moves) {
  // Session restoration only accepts legal histories starting at the initial position.
  assert.ok(restoreChess({game:"chess",starter:1,moves}));
  await p.evaluate(moves => sessionStorage.setItem("playroom.chess",JSON.stringify({
    mode:"local",difficulty:"medium",round:1,scores:[0,0,0],game:"chess",starter:1,moves,
  })),moves);
  await p.reload();
  await p.locator(".chess-grid").waitFor();
}
async function localChess() {
  const p=await open(false,true);
  await home(p);
  await shot(p,"lobby");
  await chess(p);
  assert.equal(await p.locator(".chess-square").count(),64);
  assert.equal(await p.locator(".chess-man").count(),32);
  await btn(p,"How to play").click();
  await p.locator(".special-moves summary").click();
  await wait(p,".special-moves p","En passant");
  await btn(p,"Got it").click();
  await square(p,"e2").focus();
  await p.keyboard.press("Enter");
  assert.equal(await p.locator(".legal").count(),2);
  await shot(p,"chess-legal");
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("Enter");
  await wait(p,".move-log","1. e4");
  await drag(p,square(p,"e7"),square(p,"e4"));
  await wait(p,".move-log","1. e4");
  await drag(p,square(p,"e7"),square(p,"e5"),async()=>{
    await p.locator(".flying-piece").waitFor();
    await p.locator('[data-square="e5"].drop-target').waitFor();
  });
  await wait(p,".move-log","1… e5");
  await btn(p,"Flip board").click();
  assert.equal(await p.locator(".chess-square").first().getAttribute("data-square"),"h1");
  await drag(p,square(p,"g1"),square(p,"f3"));
  await wait(p,".move-log","2. Nf3");
  await btn(p,"Previous move").click();
  await wait(p,".strategy-notice","Reviewing moves");
  assert.equal(await p.locator(".selectable").count(),0);
  await btn(p,"Next move").click();
  await btn(p,"Move history").click();
  await shot(p,"chess-history");
  await btn(p,"1. e4").click();
  await btn(p,"Back to game").click();
  await wait(p,".move-log","2. Nf3");
  await btn(p,"Undo").click();
  await wait(p,".move-log","1… e5");
  await p.reload();
  await wait(p,".move-log","1… e5");
  await restart(p);
  await wait(p,".move-log","Starting position");
  let longGame=createChess();
  for (let i=0;i<60;i++) {
    const candidates=legalChess(longGame);
    if (!candidates.length) break;
    longGame=stepChess(longGame,candidates[(i*79+11)%candidates.length]);
  }
  assert.ok(longGame.moves.length>=40 && !longGame.draw && !longGame.winner);
  await setupMoves(p,longGame.moves);
  await btn(p,"Move history").click();
  const list=p.locator(".move-list");
  await list.waitFor();
  assert.ok(await list.evaluate(el=>{
    const bounds=el.getBoundingClientRect();
    const current=el.querySelector('[aria-current="step"]').getBoundingClientRect();
    return el.scrollTop>0 && current.top>=bounds.top && current.bottom<=bounds.bottom;
  }));
  await shot(p,"history-long");
  await p.keyboard.press("Escape");
  await setupMoves(p,["e2e4","e7e5","g1f3","b8c6","f1c4","g8f6"]);
  await move(p,"e1g1");
  await wait(p,".move-log","O-O");
  assert.match(await square(p,"f1").getAttribute("aria-label"),/White rook/);
  await setupMoves(p,["e2e4","a7a6","e4e5","d7d5"]);
  await move(p,"e5d6");
  await wait(p,".move-log","exd6");
  assert.match(await square(p,"d5").getAttribute("aria-label"),/empty/);
  await setupMoves(p,["a2a4","h7h5","a4a5","h5h4","a5a6","h4h3","a6b7","h3g2"]);
  await move(p,"b7a8");
  await p.locator(".chess-promote").waitFor();
  await shot(p,"promotion");
  await p.keyboard.press("Escape");
  await move(p,"b7a8");
  await p.locator(".chess-promote button").nth(3).click();
  await wait(p,".move-log","bxa8=N");
  await btn(p,"Move history").click();
  assert.deepEqual(await p.locator(".chess-taken strong").allTextContents(),["White took","Black took"]);
  assert.deepEqual(await p.locator(".chess-taken [role=img]").evaluateAll(pieces=>pieces.map(el=>el.getAttribute("aria-label"))),
    ["1 rook","1 pawn","1 pawn"]);
  await shot(p,"capture-summary");
  await p.keyboard.press("Escape");
  assert.match(await square(p,"a8").getAttribute("aria-label"),/White knight/);
  await restart(p);
  for (const uci of opening) await move(p,uci);
  await wait(p,".strategy-notice","Checkmate");
  assert.match(await p.locator(".strategy-notice h2").innerText(),/Player 2 wins/);
  assert.equal(await p.locator(".in-check").getAttribute("data-square"),"e1");
  await shot(p,"mate");
  await p.reload();
  await wait(p,".strategy-notice","Checkmate");
  await btn(p,"Previous move").click();
  await btn(p,"Final position").click();
  await btn(p,"Play again").click();
  await wait(p,".strategy-title","Round 2");
  await wait(p,".chess-player[aria-current]","Player 2");
  await p.close();
  console.log("Chess keyboard, drag, flip, review, undo, reload, castling, en passant, underpromotion and checkmate passed.");
}
async function chessBots() {
  for (const [level,side,phone] of [["Easy","White",false],["Medium","Black",true],["Hard","White",true],["Hard","Black",false]]) {
    const p=await open(phone);
    let workers=0;
    p.on("worker",()=>workers++);
    await home(p);
    await chess(p,"solo",level,side);
    if (side==="White") await move(p,"e2e4",phone);
    const start=Date.now();
    await wait(p,".strategy-notice","Your turn");
    assert.ok(workers>0,"Chess AI must run in a worker");
    console.log(level,side,phone?"phone":"desktop","first reply",Date.now()-start,"ms");
    assert.equal(await p.locator(".chess-square").first().getAttribute("data-square"),side==="White"?"a8":"h1");
    const saved=await p.evaluate(()=>JSON.parse(sessionStorage.getItem("playroom.chess")));
    const state=restoreChess(saved);
    assert.equal(state.turn,1);
    assert.equal(state.moves.length,side==="White"?2:1);
    await shot(p,"bot-"+level+"-"+side);
    if (side==="Black") {
      assert.ok(await btn(p,"Undo").isDisabled());
      const uci=legalChess(state)[0];
      await move(p,uci,phone);
      await wait(p,".strategy-notice","Your turn");
      await btn(p,"Undo").click();
      assert.ok(await btn(p,"Undo").isDisabled());
    } else {
      await btn(p,"Undo").click();
      await wait(p,".move-log","Starting position");
      await move(p,"d2d4",phone);
      await btn(p,"Undo").click();
      await p.waitForTimeout(820);
      await wait(p,".move-log","Starting position");
    }
    await p.close();
  }
}

async function localBoxes() {
  const p=await open(false,true);
  await home(p);
  await boxes(p,4);
  await btn(p,"How to play").click();
  await btn(p,"Got it").click();
  await edge(p,0).focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator(".box-edge:focus").getAttribute("data-edge"),"1");
  await p.keyboard.press("Enter");
  await p.locator('[data-edge="1"][data-owner="1"]').waitFor();
  await p.locator(".box-edge:focus").waitFor();
  await p.keyboard.press("Enter");
  assert.equal(await p.locator(".box-edge.claimed").count(),2);
  await restart(p);
  await dot(p,0).click();
  assert.equal(await p.locator(".box-dot.neighbor").count(),2);
  await dot(p,1).click();
  await p.locator('[data-edge="0"][data-owner="1"]').waitFor();
  await drag(p,dot(p,4),dot(p,5),async()=>{await p.locator('[data-edge="3"].preview').waitFor();});
  await p.locator('[data-edge="3"][data-owner="2"]').waitFor();
  await drag(p,dot(p,0),dot(p,5));
  assert.equal(await p.locator(".box-edge.claimed").count(),2);
  for (const i of [12,1,4,14]) await edge(p,i).click();
  await edge(p,13).hover();
  assert.equal(await p.locator(".box-cell.preview").count(),2);
  await shot(p,"preview-double");
  await edge(p,13).click();
  await wait(p,".strategy-notice","Double box");
  assert.equal(await p.locator(".box-cell.claimed").count(),2);
  assert.equal(await p.locator(".box-player[aria-current] .box-points").innerText().then(x=>parseInt(x)),2);
  await p.reload();
  await wait(p,".strategy-notice","Double box");
  await shot(p,"double");
  await btn(p,"Undo").click();
  assert.equal(await p.locator(".box-cell.claimed").count(),0);
  await edge(p,13).click();
  let state=createBoxes(4,1,3);
  for (const i of [0,3,12,1,4,14,13]) state=stepBoxes(state,i);
  while (!state.draw && !state.winner) {
    const i=chooseBoxes(state,"medium",()=>.223);
    await edge(p,i).click();
    state=stepBoxes(state,i);
    assert.deepEqual(await p.locator(".box-cell").evaluateAll(nodes=>nodes.map(n=>+n.dataset.owner)),state.cells);
  }
  await btn(p,"Play again").waitFor();
  await shot(p,"boxes-result");
  await btn(p,"Play again").click();
  await wait(p,".strategy-title","Round 2");
  await wait(p,".box-player[aria-current]","Player 2");
  assert.equal(await p.locator(".box-edge.claimed").count(),0);
  await p.close();
  console.log("Dots & Boxes keyboard, taps, drags, double box preview, restored scores, undo and rematch passed.");
}
async function boxesBots() {
  for (const [people,bots,size,level] of [[1,1,3,"Easy"],[1,2,4,"Medium"],[1,3,5,"Hard"],[2,2,3,"Hard"],[3,1,4,"Easy"]]) {
    const p=await open(true);
    await home(p);
    await boxes(p,people,bots,size,false,level);
    await dot(p,0).tap();
    await dot(p,1).tap();
    await p.locator('[data-edge="0"][data-owner="1"]').waitFor();
    for (let i=1;i<people;i++) await edge(p,i).tap();
    await wait(p,".strategy-notice","Thinking");
    if (bots===3) await p.reload();
    await p.locator(".box-edge:enabled").first().waitFor();
    const played=await p.locator(".box-edge.claimed").count();
    assert.ok(played>=people+bots);
    await shot(p,"bots-"+people+"-"+bots);
    await btn(p,"Undo").tap();
    assert.equal(await p.locator(".box-edge.claimed").count(),people-1);
    await btn(p,"Restart").tap();
    await btn(p.getByRole("dialog"),"Keep playing").tap();
    assert.equal(await p.locator(".box-edge.claimed").count(),people-1);
    await p.close();
  }
  console.log("Dots & Boxes phone controls, mixed lineups, all bot levels and multi-bot undo passed.");
}

async function onlineChess() {
  const host=await open();
  const guest=await open(true);
  await home(host);
  await chess(host,"online");
  await join(guest,host.url(),true);
  await Promise.all([host,guest].map(p=>p.locator(".chess-grid").waitFor()));
  assert.notEqual(rooms.get(host).token,rooms.get(guest).token);
  assert.equal(await guest.locator(".chess-square").first().getAttribute("data-square"),"h1");
  assert.equal(await guest.locator(".selectable").count(),0);
  await guest.context().setOffline(true);
  await wait(guest,".strategy-notice","Reconnecting");
  const lost=await dropMoveResponse(host);
  await move(host,opening[0]);
  await wait(host,".move-log","1. f3");
  assert.ok(lost());
  await guest.context().setOffline(false);
  await wait(guest,".move-log","1. f3");
  await move(guest,opening[1],true);
  await wait(host,".move-log","1… e5");
  await move(host,opening[2]);
  await wait(guest,".move-log","2. g4");
  const token=rooms.get(guest).token;
  await guest.reload();
  await wait(guest,".move-log","2. g4");
  assert.equal(rooms.get(guest).token,token);
  await move(guest,opening[3],true);
  for (const p of [host,guest]) {
    await wait(p,".strategy-notice","Checkmate");
    assert.deepEqual(rooms.get(p).position.moves,opening);
    assert.deepEqual(rooms.get(p).scores,[0,1,0]);
  }
  await shot(guest,"chess-phone-mate");
  await rematch([host,guest],2);
  await move(guest,"d2d4",true);
  await wait(host,".move-log","1. d4");
  const offer=async p=>{
    await btn(p,"Offer draw").click();
    await btn(p.getByRole("dialog"),"Offer draw").click();
  };
  await offer(host);
  await btn(guest,"Accept draw").waitFor();
  await shot(guest,"draw-offer");
  await btn(guest,"Decline").tap();
  await btn(host,"Offer draw").waitFor();
  await offer(guest);
  await btn(host,"Accept draw").click();
  for (const p of [host,guest]) {
    await wait(p,".strategy-notice","Draw agreed");
    assert.deepEqual(rooms.get(p).scores,[0,1,1]);
  }
  await rematch([host,guest],3);
  await btn(guest,"Resign").tap();
  await btn(guest.getByRole("dialog"),"Keep playing").tap();
  // A prompt left open before a remote resignation must not appear in the next round.
  await btn(host,"Offer draw").click();
  await btn(guest,"Resign").tap();
  await btn(guest.getByRole("dialog"),"Resign").tap();
  await wait(host,".strategy-notice","By resignation");
  await wait(guest,".strategy-notice","By resignation");
  assert.deepEqual(rooms.get(host).scores,[1,1,1]);
  await rematch([host,guest],4);
  assert.equal(await host.getByRole("dialog").count(),0);
  await leaveRoom(host,guest);
  await Promise.all([host.close(),guest.close()]);
  console.log("Chess room survived a lost move response, disconnect and reload. Mate, draw, resignation and three rematches passed.");
}

async function boxesRoom(people,bots,size,full=false,fill=false) {
  const players=await Promise.all(Array.from({length:people},(_,i)=>open(i%2===1)));
  const [host,second]=players;
  await home(host);
  await boxes(host,fill?people+bots:people,fill?0:bots,size,true);
  await wait(host,".invite","Grid size "+size+" × "+size);
  const link=host.url();
  for (let i=1;i<people;i++) {
    const seat=await join(players[i],link,i%2===0);
    assert.equal(seat.seat,i+1);
    assert.equal(seat.position.size,size);
  }
  if (fill) {
    await shot(host,"boxes-waiting");
    await btn(host,"Fill open seats with bots").click();
  }
  const initial=await Promise.all(players.map(async (p,i)=>{
    await p.locator(".boxes-grid").waitFor();
    const r=await room(p,r=>r.status==="playing","all seats joined");
    assert.equal(r.bots,bots);
    assert.equal(r.joined,people);
    assert.equal(r.position.size,size);
    assert.equal(r.seat,i+1);
    assert.equal(await p.locator(".box-player").count(),people+bots);
    assert.equal(await p.locator(".box-edge:enabled").count(),i===0?2*size*(size+1):0);
    return r;
  }));
  assert.equal(new Set(initial.map(r=>r.token)).size,people);
  let active=initial[0];
  const lost=full ? await dropMoveResponse(host) : null;
  let reloaded=false;
  let previous=0;
  while (active.status==="playing") {
    const pos=active.position;
    const actor=players[pos.turn-1];
    if (actor) {
      const view=await room(actor,r=>r.version>=active.version,"our turn");
      assert.deepEqual(view.position,pos);
      const line=chooseBoxes(pos,"medium",()=>.678);
      await edge(actor,line)[pos.turn%2===0?"tap":"click"]();
      const after=await room(actor,r=>r.version>view.version,"our move");
      assert.equal(after.position.moves[pos.moves.length],line);
      active=after;
    } else {
      active=await room(host,r=>r.version>active.version,"bot turn");
    }
    assert.ok(active.position.moves.length>previous);
    previous=active.position.moves.length;
    if (full && previous>=4 && !reloaded) {
      await second.reload();
      await second.locator(".boxes-grid").waitFor();
      assert.equal(rooms.get(second).token,initial[1].token);
      reloaded=true;
    }
    if (!full && previous>=people+bots) break;
  }
  if (full) {
    assert.ok(lost());
    assert.ok(reloaded);
    assert.equal(active.status,"ended");
    assert.equal(active.position.moves.length,2*size*(size+1));
    const expected=active.position.moves.reduce((state,line)=>stepBoxes(state,line),createBoxes(people+bots,1,size));
    assert.deepEqual(active.position,expected);
    await Promise.all(players.map(async (p,i)=>{
      await btn(p,"Play again").waitFor();
      const final=await room(p,r=>r.status==="ended","end of game");
      assert.deepEqual(final.position,expected);
      assert.deepEqual(await p.locator(".box-cell").evaluateAll(cells=>cells.map(c=>+c.dataset.owner)),expected.cells);
      assert.deepEqual(final.scores,active.scores);
      if (i<2) await shot(p,"boxes-end-"+people+"-"+i);
    }));
    await rematch(players,2);
    await edge(second,0).tap();
    await room(host,r=>r.position.edges[0]===2,"rotating starter");
  }
  await leaveRoom(...players);
  await Promise.all(players.map(p=>p.close()));
  console.log("Boxes",size+"×"+size,people,"people",bots,"bots",full?"complete and rematch":"opening",fill?"filled seats":"preselected");
}
async function onlineBoxes() {
  await boxesRoom(2,0,5);
  await boxesRoom(2,1,4);
  await boxesRoom(3,0,4);
  await boxesRoom(3,1,5);
  await boxesRoom(2,2,3,true,true);
  await boxesRoom(4,0,3,true);
}

async function measure(p,stage) {
  await p.evaluate(()=>document.fonts.ready);
  const failures=[];
  for (const [width,height] of screens) {
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(()=>{
      const problems=[];
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const overlap=(a,b)=>a.left<b.right-.5 && b.left<a.right-.5 && a.top<b.bottom-.5 && b.top<a.bottom-.5;
      const lobby=!!document.querySelector(".game-grid");
      const selectors=[".brand","nav",...(lobby?[".welcome",".game-filter",".game-grid",".promise"]:[".strategy-stage",".strategy-title",".strategy-rail"])];
      for (const [i,s] of selectors.entries()) {
        const rect=box(s);
        const bottom = lobby && (s===".game-grid" || s===".promise") ? document.documentElement.scrollHeight : innerHeight;
        if (rect.left<0 || rect.top<0 || rect.right>innerWidth+1 || rect.bottom>bottom+1) problems.push(s+" outside layout");
        for (const prior of selectors.slice(0,i)) if (overlap(rect,box(prior))) problems.push(s+" covers "+prior);
      }
      if (lobby) {
        for (const card of document.querySelectorAll(".game-card")) {
          const edge=card.getBoundingClientRect();
          const pill=card.querySelector(".play-pill").getBoundingClientRect();
          const meta=card.querySelector(".card-meta").getBoundingClientRect();
          const title=card.querySelector("strong").getBoundingClientRect();
          if (pill.right>edge.right-7 || pill.left<meta.right || overlap(pill,title) || title.height>31) problems.push(card.getAttribute("aria-label"));
        }
      } else {
        for (const selector of [".strategy-stage",".chess-grid,.boxes-grid"]) {
          const rect=box(selector);
          if (Math.abs(rect.width-rect.height)>1) problems.push(selector+" stretched");
        }
        if (box(".strategy-tools").height>50) problems.push("wrapped controls");
        for (const el of document.querySelectorAll(".chess-player,.box-player,.strategy-rail,.strategy-tools")) {
          if (el.scrollWidth>el.clientWidth+1) problems.push(el.className+" overflows");
        }
      }
      return problems;
    });
    if (issues.length) failures.push([width,height,issues]);
  }
  assert.deepEqual(failures,[],stage+" "+JSON.stringify(failures));
  await p.setViewportSize({width:390,height:844});
}
async function layout() {
  const p=await open(!!process.env.WEBKIT);
  await home(p);
  await measure(p,"Lobby");
  await chess(p);
  await measure(p,"Chess");
  for (const uci of opening) await move(p,uci);
  await btn(p,"Play again").waitFor();
  await measure(p,"Chess mate");
  await btn(p,"Previous move").click();
  await measure(p,"Chess review");
  await p.locator(".nav-button").click();
  await boxes(p,4,0,5);
  await measure(p,"Boxes four-player board");
  await p.close();
  console.log("Lobby, Chess play, result and review, and Dots & Boxes fit at",screens.length,"screen sizes.");
}

async function navigation() {
  const host=await open();
  const guest=await open(true);
  await home(host);
  await boxes(host,2,0,3,true);
  const seat=await join(guest,host.url());
  await guest.locator(".boxes-grid").waitFor();
  // Put the next scheduled room sync inside WebKit's unload-to-pagehide
  // interval. The departing page must not start a fresh network request.
  await guest.route("**/?room=*",async route=>{
    const response=await route.fetch();
    await new Promise(resolve=>setTimeout(resolve,145));
    await route.fulfill({response});
  });
  for (const delay of [246,270,292,310,325]) {
    await guest.waitForTimeout(delay);
    await guest.reload();
    await guest.locator(".boxes-grid").waitFor();
    assert.equal(rooms.get(guest).token,seat.token);
    assert.equal(rooms.get(guest).seat,2);
    assert.equal(rooms.get(guest).position.moves.length,0);
  }
  await edge(host,0).click();
  await edge(guest,1).tap();
  await room(host,r=>r.position.edges[1]===2,"reply after navigation");
  await leaveRoom(host,guest);
  await Promise.all([host.close(),guest.close()]);
  console.log("Reload during a scheduled room update preserves the seat and play resumes.");
}

const cases={localChess,chessBots,localBoxes,boxesBots,onlineChess,onlineBoxes,layout,navigation};
await run(cases);
