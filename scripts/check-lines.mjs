import assert from "node:assert/strict";
import { chooseLines, legalLines, restoreLines, WILD_OFFSET } from "../lib/lines.js";
import { open, shot, btn, wait, home, select, restart, room, join, leaveRoom, rematch, dropMoveResponse, run } from "./board-browser.mjs";
import { measureBoards } from "./check-lines-layout.mjs";

const snapshot=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem("playroom.lines")));
const wild=p=>btn(p,"Wild card");
const tile=(p,i)=>p.locator('[data-cell="'+i+'"]');
async function setup(p,mode="local") {
  await home(p);
  await select(p,"Wild Lines",mode);
  if (mode==="solo") {
    await p.locator(".segments").first().locator("button").last().click();
    await btn(p,"Computer").click();
    await btn(p,"Start game").click();
  }
  await p.locator(mode==="online"?".room-code":".lines-grid").waitFor();
}
async function play(p,move) {
  if (move>=WILD_OFFSET) await wild(p).click();
  const cell=tile(p,move%WILD_OFFSET);
  assert.equal(await cell.getAttribute("aria-disabled"),"false");
  await cell.click();
}

async function layout() {
  const p=await open();
  await setup(p);
  await shot(p,"lines-start");
  await measureBoards(p,"lines");
  await p.close();
}

async function local() {
  const p=await open();
  await setup(p);
  assert.equal(await p.locator(".lines-cell").count(),36);
  assert.equal(await p.locator(".lines-cell.playable").count(),18);
  assert.equal(await p.locator(".lines-card").count(),4);
  await btn(p,"How to play").click();
  await wait(p,"dialog","Wild");
  await p.keyboard.press("w");
  await btn(p,"Got it").click();
  assert.equal(await wild(p).getAttribute("aria-pressed"),"false");
  await p.keyboard.press("1");
  assert.equal(await p.locator(".lines-cell.lit").count(),6);
  assert.equal(await p.locator(".lines-cell.lit:focus").count(),1);
  const selected=await p.locator(".lines-card[aria-pressed=true]").getAttribute("data-card");
  await p.reload();
  await p.locator(".lines-cell.lit").first().waitFor();
  assert.equal(await p.locator(".lines-card[aria-pressed=true]").getAttribute("data-card"),selected);
  await shot(p,"lines-selected");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".lines-cell.playable").count(),18);
  const initial=await snapshot(p);
  const excluded=legalLines(initial.position).find(n=>n>=WILD_OFFSET);
  // Deliberately tap an unavailable tile to verify guidance without spending Wild.
  await tile(p,excluded%WILD_OFFSET).click({force:true});
  await wait(p,".strategy-notice","Choose Wild");
  assert.deepEqual(await snapshot(p),initial);
  await p.keyboard.press("w");
  assert.equal(await p.locator(".lines-cell.lit").count(),18);
  assert.equal(await p.locator(".lines-cell.lit:focus").count(),1);
  await tile(p,excluded%WILD_OFFSET).focus();
  await p.keyboard.press("ArrowRight");
  const index=await p.locator(".lines-cell:focus").getAttribute("data-cell");
  assert.notEqual(Number(index),excluded%WILD_OFFSET);
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("Enter");
  await wait(p,".strategy-notice","Player 2’s turn");
  const first=await snapshot(p);
  assert.deepEqual(first.position.moves,[excluded]);
  assert.deepEqual(first.position.wild,[false,true]);
  assert.deepEqual(first.position.cards,initial.position.cards);
  await p.locator(".lines-cell.playable").first().click();
  await wait(p,".strategy-notice","Player 1’s turn");
  assert.ok(await wild(p).isDisabled());
  assert.notDeepEqual((await snapshot(p)).position.cards,initial.position.cards);
  await p.reload();
  await p.locator(".lines-cell.latest").waitFor();
  assert.equal(await p.locator(".lines-cell.claimed").count(),2);
  await restart(p);
  let board=(await snapshot(p)).position;
  assert.notDeepEqual(board.tiles,first.position.tiles);
  while (!board.winner && !board.draw) {
    const move=chooseLines(board,"hard",()=>.5);
    await play(p,move);
    await p.locator('[data-cell="'+(move%WILD_OFFSET)+'"].claimed').waitFor();
    const updated=(await snapshot(p)).position;
    assert.equal(updated.moves.length,board.moves.length+1);
    board=updated;
  }
  assert.deepEqual(restoreLines(board),board);
  const result=await snapshot(p);
  assert.equal(result.scores[board.draw ? 2 : board.winner-1],1);
  if (board.winner) {
    assert.equal(await p.locator(".lines-cell.winner").count(),4);
    assert.equal(await p.locator(".lines-thread line").count(),2);
  }
  await shot(p,"lines-result");
  await btn(p,"Play again").click();
  await wait(p,".strategy-notice","Player 2’s turn");
  const next=await snapshot(p);
  assert.equal(next.round,2);
  assert.deepEqual(next.scores,result.scores);
  assert.notDeepEqual(next.position.tiles,board.tiles);
  await p.close();
  console.log("Wild, keyboard, filters, saved drafts, restart, full local round and rematch pass");
}

async function solo() {
  const p=await open(true);
  await setup(p,"solo");
  await wait(p,".strategy-notice","Your turn");
  const {options,position}=await snapshot(p);
  assert.equal(options.difficulty,"hard");
  assert.equal(position.moves.length,1);
  assert.equal(position.owners[position.last],2);
  await shot(p,"lines-mobile");
  await wild(p).tap();
  await p.locator(".lines-cell.lit").first().tap();
  await wait(p,".strategy-notice","Computer’s turn");
  assert.ok(await wild(p).isDisabled());
  await wait(p,".strategy-notice","Your turn");
  const after=(await snapshot(p)).position;
  assert.equal(after.moves.length,3);
  assert.equal(after.wild[0],false);
  await shot(p,"lines-computer");
  await p.close();
  console.log("Touch and a computer opening pass");
}

async function online() {
  const host=await open(), guest=await open(true);
  await setup(host,"online");
  const seated=await join(guest,host.url());
  assert.equal(seated.seat,2);
  await wait(host,".strategy-notice","Your turn");
  await wait(guest,".strategy-notice","Friend’s turn");
  assert.ok(await wild(guest).isDisabled());
  const lost=await dropMoveResponse(host);
  const players=[host,guest];
  let board=seated.position;
  const tiles=board.tiles;
  while (!board.winner && !board.draw) {
    for (const key of ["deal","draws","deck"]) assert.equal(key in board,false);
    const p=players[board.turn-1];
    await wait(p,".strategy-notice","Your turn");
    const move=board.moves.length ? chooseLines(board,"hard",()=>.5) : legalLines(board).find(m=>m>=WILD_OFFSET);
    await play(p,move);
    const current=await Promise.all(players.map(tab=>room(tab,r=>r.position.moves.length===board.moves.length+1,"move sync")));
    assert.deepEqual(current[0].position,current[1].position);
    board=current[0].position;
    if (board.moves.length===2) {
      await guest.reload();
      await wait(guest,".strategy-notice","Friend’s turn");
      await shot(guest,"lines-room");
    }
  }
  assert.equal(lost(),true);
  await rematch(players,2);
  const next=await room(guest,r=>r.round===2,"new round");
  assert.notDeepEqual(next.position.tiles,tiles);
  assert.equal(next.position.moves.length,0);
  await wait(guest,".strategy-notice","Your turn");
  await leaveRoom(host,guest);
  await Promise.all(players.map(p=>p.close()));
  console.log("Online invite, lost response, full round, reconnect, rematch and leave pass");
}

await run({layout,local,solo,online});
