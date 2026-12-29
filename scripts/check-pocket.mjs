import assert from "node:assert/strict";
import { createMancala, stepMancala, legalMancala } from "../lib/mancala.js";
import { screens } from "./screen-sizes.mjs";
import { open, shot, btn, wait, home, select, restart, room, rooms, join, leaveRoom, rematch, dropMoveResponse, run } from "./board-browser.mjs";

const pit = (p,i)=>p.locator('[data-pit="'+i+'"]');
const tile = (p,i)=>p.locator('[data-tile="'+i+'"]');
const win = [2,5,9,1,10,2,8,9,1,11,2,12];
const getLocal = (p,game)=>p.evaluate(g=>JSON.parse(sessionStorage.getItem("playroom."+g)),game);
const board = p=>p.locator("[data-pit]").evaluateAll(pits=>pits.map(p=>+p.dataset.count));
const playing = p=>p.locator('.sow-board[aria-busy="false"]');
const liveTile = (p,i)=>p.locator('[data-tile="'+i+'"][aria-disabled="false"]');

async function mancala(p, mode="local", level="medium", first="You") {
  await select(p,"Mancala",mode);
  if (mode==="solo") {
    await btn(p,level).click();
    await btn(p,first).click();
    await shot(p,"mancala-setup-"+first);
    await btn(p,"Start game").click();
  }
  await p.locator(mode==="online"?".room-code":".sow-board").waitFor();
}
async function memory(p,people=1,bots=0,pairs=8,online=false,level="Medium") {
  await select(p,"Memory Match",online?"online":people===1?"solo":"local");
  if (people!==1) {
    await btn(p,String(people)).click();
    assert.equal(await p.locator(".memory-setup fieldset").nth(1).locator("button:disabled").count(),people-2);
  } else assert.equal(await btn(p,"Just me").getAttribute("aria-pressed"),"true");
  if (bots) await btn(p,bots+(bots===1?" bot":" bots")).click();
  await btn(p,pairs+" pairs").click();
  if (bots && !online) await btn(p,level).click();
  const count=people+bots;
  assert.equal(await p.locator(".lineup-piece").count(),count===1?0:count);
  await shot(p,"memory-setup-"+people+"-"+bots+"-"+pairs);
  await btn(p,online?"Create room":"Start game").click();
  await p.locator(online?".room-code":".snack-deck").waitFor();
  if (!online) assert.equal(await p.locator(".snack").count(),pairs*2);
}

async function measure(p,name) {
  const issues=[];
  await p.evaluate(()=>document.fonts.ready);
  for (const [width,height] of screens) {
    await p.setViewportSize({width,height});
    const problems=await p.evaluate(()=>{
      const found=[];
      const overlap=(a,b)=>a.left<b.right-1 && b.left<a.right-1 && a.top<b.bottom-1 && b.top<a.bottom-1;
      function check(elements, label) {
        const rects=[];
        for (const el of elements) {
          const rect=el.getBoundingClientRect();
          const id=label+":"+(el.className || el.tagName);
          if (rect.left<-.5 || rect.top<-.5 || rect.right>innerWidth+.5 || rect.bottom>innerHeight+.5) found.push(id+" clipped");
          const hit=rects.find(b=>overlap(rect,b.rect));
          if (hit) found.push(id+" overlaps "+hit.id);
          rects.push({rect,id});
        }
      }
      check(document.querySelectorAll(".brand,nav,.strategy-title,.strategy-stage,.strategy-rail,.sow-side,.sow-board,.mancala-match .strategy-tools,.mancala-match .strategy-notice h2,.mancala-match .strategy-notice p"),"layout");
      check(document.querySelectorAll(".box-player,.strategy-rail .strategy-notice,.box-progress,.strategy-tools"),"controls");
      check(document.querySelectorAll("[data-pit], [data-tile]"),"board");
      for (const el of document.querySelectorAll(".sow-pit,.snack")) {
        const {width,height}=el.getBoundingClientRect();
        if(Math.min(width,height)<32) found.push("small target");
      }
      if (document.querySelector(".strategy-tools").offsetHeight>53) found.push("wrapped buttons");
      return [...new Set(found)];
    });
    if (problems.length) issues.push([width,height,problems]);
    if (["320x568","390x844","568x320","950x960","1366x768"].includes(width+"x"+height)) {
      await shot(p,name+"-"+width);
    }
  }
  if(issues.length)console.log(name,JSON.stringify(issues));
  return issues.length;
}
async function layout() {
  const p=await open();
  const results=[];
  for (const name of ["mancala","memory","solo","large"]) {
    await p.setViewportSize({width:1280,height:800});
    await home(p);
    if (name==="mancala") await mancala(p);
    else if(name==="solo") await memory(p,1,0,6);
    else await memory(p,4,0,name==="large"?12:8);
    results.push(await measure(p,name));
  }
  await p.close();
  assert.deepEqual(results,[0,0,0,0]);
  console.log("Mancala and all three deck sizes fit at",screens.length,"screen sizes.");
}

async function localMancala() {
  const p=await open();
  await home(p);
  await mancala(p);
  await btn(p,"How to play").click();
  await wait(p,".rules","opposite");
  await btn(p,"Got it").click();
  let expected=createMancala();
  assert.deepEqual(await board(p),expected.board);
  assert.equal(await pit(p,12).getAttribute("aria-disabled"),"true");
  await pit(p,0).focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowRight");
  await wait(p,".strategy-notice","Go again");
  assert.equal(await pit(p,6).getAttribute("data-trail"),"landing");
  await shot(p,"pit-preview");
  await p.keyboard.press("Enter");
  await wait(p,".strategy-notice","Last stone");
  assert.equal(await pit(p,6).getAttribute("data-count"),"1");
  await btn(p,"Undo").click();
  assert.deepEqual(await board(p),expected.board);
  let captures=0;
  for (const [index,target] of win.entries()) {
    await pit(p,target).click();
    expected=stepMancala(expected,target);
    assert.deepEqual(await board(p),expected.board);
    if(expected.captured) captures++;
    if(index===4) {
      await p.reload();
      await playing(p).waitFor();
      assert.deepEqual(await board(p),expected.board);
      await shot(p,"local-mancala-mid");
    }
  }
  assert.ok(captures);
  await wait(p,".strategy-notice","Player 1 wins");
  assert.equal(expected.board[6]+expected.board[13],48);
  await shot(p,"local-mancala-win");
  await btn(p,"Play again").click();
  await wait(p,".strategy-title","Round 2");
  await wait(p,".strategy-notice","Player 2’s turn");
  await pit(p,7).click();
  await restart(p);
  assert.deepEqual(await board(p),createMancala(2).board);
  assert.equal((await getLocal(p,"mancala")).scores[0],1);
  await p.close();
  console.log("Mancala keyboard preview, extra turn, undo, captures, saved match, sweep and rematch passed.");
}

async function motion() {
  const p=await open(false,true);
  await home(p);
  await mancala(p);
  await pit(p,2).click();
  await p.locator('.sow-board[aria-busy="true"]').waitFor();
  assert.equal(await p.locator('.sow-pit[aria-disabled="false"]').count(),0);
  await p.locator('.flying-stone').waitFor({state:"attached"});
  await playing(p).waitFor();
  assert.deepEqual(await board(p),stepMancala(createMancala(),2).board);
  await pit(p,3).click();
  await btn(p,"Undo").click();
  await playing(p).waitFor();
  await p.waitForTimeout(900);
  assert.deepEqual(await board(p),stepMancala(createMancala(),2).board);
  await p.close();
  console.log("Sowing locks the pits, accepts Undo and cancels pending frames.");
}


async function mancalaBots() {
  for (const [level,first] of [["easy","You"],["medium","Computer"],["hard","You"]]) {
    const p=await open(true);
    await home(p);
    await mancala(p,"solo", level, first);
    await p.locator('.sow-pit[aria-disabled="false"]').first().waitFor();
    const initial=await getLocal(p,"mancala");
    assert.equal(initial.difficulty, level);
    assert.equal(initial.position.turn,1);
    assert.equal(initial.position.starter,first==="You"?1:2);
    assert.equal(await btn(p,"Undo").isDisabled(),true);
    const move=legalMancala(initial.position).find(i=>stepMancala(initial.position,i).turn===2);
    await pit(p,move).tap();
    await p.locator('.sow-pit[aria-disabled="false"]').first().waitFor();
    const moved=await getLocal(p,"mancala");
    assert.ok(moved.position.moves.length>=initial.position.moves.length+2);
    assert.equal(moved.position.turn,1);
    await btn(p,"Undo").tap();
    assert.deepEqual(await board(p),initial.position.board);
    await p.close();
  }
  console.log("Mancala touch play, both starters and undo across bot turns passed at all levels.");
}

async function solveLocal(p) {
  const {cards,owners}= (await getLocal(p,"memory")).position;
  const used=new Set();
  for (const [i,id] of cards.entries()) {
    if (owners[i] || used.has(id)) continue;
    used.add(id);
    await liveTile(p,i).click();
    await liveTile(p,cards.lastIndexOf(id)).click();
    await p.locator('[data-tile="'+i+'"][data-state="matched"]').waitFor();
  }
  await btn(p,"Play again").waitFor();
}
async function practice() {
  const p=await open(true,true);
  await home(p);
  await memory(p,1,0,6);
  await btn(p,"How to play").click();
  await wait(p,".rules","fewest");
  await btn(p,"Got it").click();
  assert.equal(await p.locator(".snack-front svg").count(),0);
  assert.equal(await p.locator(".snack-back:visible").count(),12);
  assert.equal(await p.locator(".snack-front:visible").count(),0);
  const deal=(await getLocal(p,"memory")).position.cards;
  await tile(p,0).tap();
  await tile(p,0).evaluate(t=>t.click());
  assert.equal(await p.locator('[data-state="open"]').count(),1);
  const card=await tile(p,0).getAttribute("aria-label");
  assert.doesNotMatch(card,/face down/);
  await p.reload();
  await tile(p,0).waitFor();
  assert.equal(await tile(p,0).getAttribute("aria-label"),card);
  const miss=deal.findIndex(n=>n!==deal[0]);
  await tile(p,miss).tap();
  await wait(p,".strategy-notice","No match");
  assert.equal(await p.locator('.snack[aria-disabled="false"]').count(),0);
  await shot(p,"practice-miss");
  await p.waitForFunction(()=>[...document.querySelectorAll(".snack-front")].filter(el=>getComputedStyle(el).visibility==="visible").length===2);
  assert.equal(await p.locator(".snack-back:visible").count(),10);
  await p.reload();
  await wait(p,".strategy-notice","No match");
  await liveTile(p,miss).waitFor();
  await p.locator(".snack-front svg").first().waitFor({state:"detached"});
  await solveLocal(p);
  await wait(p,".strategy-notice","6 pairs in 7 tries");
  await shot(p,"practice-done");
  assert.equal(await p.evaluate(()=>localStorage.getItem("playroom.memory.best.6")),"7");
  await btn(p,"Play again").click();
  await wait(p,".strategy-title","Round 2");
  await solveLocal(p);
  await wait(p,".strategy-notice","Perfect round!");
  await shot(p,"practice-perfect");
  assert.equal(await p.evaluate(()=>localStorage.getItem("playroom.memory.best.6")),"6");
  await p.reload();
  await wait(p,".strategy-notice","Perfect round!");
  await p.locator(".nav-button").click();
  await memory(p,1,0,12);
  assert.equal(await p.locator(".snack-record strong").nth(1).textContent(),"–");
  await shot(p,"phone-large");
  await p.close();
  console.log("Solo phone challenge, restored flips, mismatch timing, hidden faces, all pairs and separate best scores passed.");
}
async function localMemory() {
  const p=await open();
  await home(p);
  await memory(p,4,0,8);
  const {cards}=(await getLocal(p,"memory")).position;
  await tile(p,0).focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  assert.equal(await tile(p,5).getAttribute("data-state"),"open");
  const match=cards.findIndex((id,i)=>i!==5&&id===cards[5]);
  await tile(p,match).click();
  await wait(p,".strategy-notice","Go again");
  assert.equal(await p.locator(".snack-owner").count(),2);
  const miss=cards.findIndex(id=>id!==cards[5]);
  const wrong=cards.findIndex(id=>id!==cards[5]&&id!==cards[miss]);
  await tile(p,miss).click();
  await tile(p,wrong).click();
  await wait(p,".strategy-notice","Player 2’s turn");
  await p.reload();
  await wait(p,".strategy-notice","Player 2’s turn");
  assert.equal(await p.locator('[data-state="matched"]').count(),2);
  await shot(p,"memory-claimed");
  await solveLocal(p);
  await wait(p,".strategy-notice","Player 2 wins");
  assert.deepEqual((await getLocal(p,"memory")).scores,[0,1,0,0]);
  await shot(p,"memory-won");
  await btn(p,"Play again").click();
  await wait(p,".strategy-notice","Player 2’s turn");
  await tile(p,2).click();
  await restart(p);
  await wait(p,".strategy-title","Round 2");
  assert.equal(await p.locator('[data-state="down"]').count(),16);
  assert.deepEqual((await getLocal(p,"memory")).scores,[0,1,0,0]);
  await p.close();
  console.log("Four-person Memory Match keyboard controls, extra turn, passing, reload, scores and rematch passed.");
}
async function memoryBots() {
  for (const [level,people,bots] of [["Easy",1,1],["Medium",2,1],["Hard",1,3]]) {
    const p=await open(true);
    await home(p);
    await memory(p,people,bots,6,false,level);
    const {position:{cards}}=await getLocal(p,"memory");
    for (let seat=1;seat<=people;seat++) {
      await liveTile(p,0).tap();
      await liveTile(p,cards.findIndex(id=>id!==cards[0])).tap();
      await wait(p,".strategy-notice",seat<people?"Player 2’s turn":"Bot 1’s turn");
    }
    await p.waitForFunction(()=>JSON.parse(sessionStorage.getItem("playroom.memory")).position.open.length===1);
    await shot(p,"bot-play-"+level);
    const latest=await getLocal(p,"memory");
    assert.equal(latest.difficulty,level.toLowerCase());
    assert.equal(latest.position.turn,people+1);
    await p.reload();
    await p.locator(".snack-deck").waitFor();
    await p.waitForFunction(()=> {
      const x=JSON.parse(sessionStorage.getItem("playroom.memory")).position;
      return x.turn===1 || x.winner || x.draw;
    },null,{timeout:45000});
    assert.ok((await getLocal(p,"memory")).position.attempts>=people+bots);
    await p.close();
  }
  console.log("Memory Match bot replies, mixed human/bot seats, pause after misses and reload passed at all levels.");
}


async function onlineMancala() {
  const host=await open(), guest=await open(true);
  await home(host);
  await mancala(host,"online");
  const joined=await join(guest,host.url(),true);
  await Promise.all([host,guest].map(p=>p.locator(".sow-board").waitFor()));
  assert.equal(joined.seat,2);
  assert.equal(await pit(guest,7).evaluate(t=>t.classList.contains("near")),true);
  const lost=await dropMoveResponse(host);
  let expected=createMancala();
  for (const [index,id] of win.entries()) {
    const actor=expected.turn===1?host:guest;
    const target=actor.locator('[data-pit="'+id+'"][aria-disabled="false"]');
    if (actor===guest) await target.tap(); else await target.click();
    expected=stepMancala(expected,id);
    const states=await Promise.all([host,guest].map(p=>room(p,r=>r.position.moves.length>=index+1,"sow")));
    for (const r of states) assert.deepEqual(r.position,expected);
    if (index===0) assert.ok(lost());
    if (index===3) {
      await guest.reload();
      await playing(guest).waitFor();
      assert.equal(rooms.get(guest).token,joined.token);
      assert.deepEqual(await board(guest),expected.board);
      await shot(guest,"mancala-guest");
    }
  }
  for (const p of [host,guest]) {
    await btn(p,"Play again").waitFor();
    assert.deepEqual(rooms.get(p).scores,[1,0,0]);
    assert.deepEqual(await board(p),expected.board);
  }
  await rematch([host,guest],2);
  await pit(guest,9).tap();
  await room(host,r=>r.position.extra,"guest extra turn");
  await leaveRoom(host,guest);
  await Promise.all([host.close(),guest.close()]);
  console.log("Online Mancala code entry, guest perspective, lost reply, reload, full match, rematch and leaving passed.");
}

// This player learns only from public flips, the same information visible to
// a human. No database or hidden deck access is needed to finish a round.
function learn(view, known) {
  view.faces.forEach((id,i)=> { if(id>=0) known.set(i,id); });
}
function pick(view, known) {
  const options=view.faces.flatMap((id,i)=>id===-1?[i]:[]);
  const partner=i=>options.find(j=>j!==i && known.has(j) && known.get(j)===known.get(i));
  const best=view.open.length ? partner(view.open[0]) : options.find(i=>partner(i)!==undefined);
  return best ?? options.find(i=>!known.has(i)) ?? options[0];
}

async function playOnlineMemory(players) {
  const known=new Map();
  const host=players[0];
  let state=await room(host,r=>r.status==="playing","memory lobby");
  const lost=await dropMoveResponse(host);
  let reloaded=false;
  for (let step=0;step<160 && state.status==="playing";step++) {
    const { position: view, version, botSeats }=state;
    learn(view, known);
    if (view.open.length===2 || botSeats.includes(view.turn)) {
      state=await room(host,r=>r.version>version,"automatic step");
      continue;
    }
    const actor=players[view.turn-1];
    const choice=pick(view,known);
    await room(actor,r=>r.version===version,"player turn");
    if (actor===host) await liveTile(actor,choice).click();
    else await liveTile(actor,choice).tap();
    state=await room(host,r=>r.version>version,"card");
    assert.equal(state.position.flips,view.flips+1);
    assert.equal(state.position.last,choice);
    if (!step) assert.ok(lost());
    if (!reloaded && state.position.open.length===1) {
      const guest=players[1];
      const token=rooms.get(guest).token;
      await guest.reload();
      await guest.locator('[data-state="open"]').waitFor();
      assert.equal(rooms.get(guest).token,token);
      assert.equal(rooms.get(guest).position.flips,1);
      await shot(guest,"memory-guest");
      reloaded=true;
    }
  }
  assert.equal(state.status,"ended");
  for (const p of players) {
    await btn(p,"Play again").waitFor();
    const result=await room(p,r=>r.status==="ended","result");
    assert.deepEqual(result.position,state.position);
    assert.deepEqual(result.scores,state.scores);
    assert.equal(await p.locator(".snack-owner").count(),state.position.size*2);
  }
  assert.equal(state.position.points.reduce((x,y)=>x+y),state.position.size);
  await shot(host,"online-memory-result");
  await rematch(players,2);
  await liveTile(players[1],0).tap();
  await room(host,r=>r.position.open[0]===0 && r.round===2,"guest begins");
}

async function onlineMemory() {
  const host=await open(),guest=await open(true);
  await home(host);
  await memory(host,2,0,6,true);
  await join(guest,host.url());
  await playOnlineMemory([host,guest]);
  await leaveRoom(host,guest);
  await Promise.all([host.close(),guest.close()]);
  console.log("Memory Match invite link, lost response, restored flip, complete online game and unanimous rematch passed.");
}

async function mixedRoom() {
  const host=await open(), guest=await open(true), extra=await open(true);
  await home(host);
  await memory(host,4,0,8,true);
  await join(guest,host.url(),true);
  await join(extra,host.url());
  await room(host,r=>r.joined===3,"three friends");
  await btn(extra,"Leave room").tap();
  await room(host,r=>r.joined===2,"seat opens");
  await shot(host,"memory-waiting");
  await btn(host,"Fill open seats with bots").click();
  const first=await room(host,r=>r.status==="playing","bots joined");
  assert.deepEqual(first.botSeats,[3,4]);
  await playOnlineMemory([host,guest]);
  await leaveRoom(host,guest);
  await Promise.all([host,guest,extra].map(p=>p.close()));
  console.log("Memory Match four seats, friend leaving the lobby, filling open seats with bots and a full mixed round passed.");
}

await run({layout,localMancala,motion,mancalaBots,practice,localMemory,memoryBots,onlineMancala,onlineMemory,mixedRoom});
