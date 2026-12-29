import assert from "node:assert/strict";
import { restoreLadders } from "../lib/ladders.js";
import { open, shot, btn, wait, home, select, restart, room, join, leaveRoom, rematch, run } from "./board-browser.mjs";
import { measureBoards } from "./check-lines-layout.mjs";

const roll=p=>btn(p,"Roll die");
const snapshot=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem("playroom.ladders")));
async function setup(p,people,bots=0,online=false) {
  await home(p);
  await select(p,"Snakes & Ladders",online ? "online" : people===1 ? "solo" : "local");
  if (people!==1) await btn(p,String(people)).click();
  if (bots) await btn(p,bots+(bots===1?" bot":" bots")).click();
  assert.equal(await p.locator(".lineup-piece").count(),people+bots);
  await btn(p,online?"Create room":"Start game").click();
  await p.locator(online?".room-code":".ladders-frame").waitFor();
  if (!online) {
    assert.equal(await p.locator(".ladders-number").count(),100);
    assert.equal(await p.locator(".ladders-player").count(),people+bots);
  }
}

async function layout() {
  const p=await open();
  await setup(p,4);
  await shot(p,"ladders-start");
  await measureBoards(p,"ladders");
  await p.close();
}

async function animated() {
  const p=await open(false,true);
  await setup(p,2);
  await roll(p).focus();
  await p.keyboard.press("Space");
  await p.locator(".ladders-die.toss").waitFor();
  await p.keyboard.press("Enter");
  assert.ok(await roll(p).isDisabled());
  await p.waitForFunction(()=>document.querySelector('[data-runner="1"]')?.getAnimations().length);
  await p.locator(".ladders-roll:enabled").waitFor();
  const {position}=await snapshot(p);
  assert.equal(position.moves.length,1);
  assert.equal(await p.locator(".ladders-die circle").count(),position.moves[0]);
  assert.equal(await p.locator("[data-runner]").getAttribute("data-square"),String(position.squares[0]));
  assert.equal(await p.locator("[data-runner]").evaluate(e=>e.getAnimations().length),0);
  await p.close();
  console.log("Roll animation, input lock and keyboard pass");
}

async function local() {
  const p=await open();
  await setup(p,4);
  await btn(p,"How to play").click();
  await wait(p,"dialog","100");
  await btn(p,"Got it").click();
  for (let n=1;n<=4;n++) {
    await roll(p).click();
    await wait(p,".strategy-notice","Player "+(n%4+1)+"’s turn");
  }
  const state=await snapshot(p);
  assert.ok(state.position.squares.every(s=>s>0));
  await p.reload();
  await roll(p).waitFor();
  assert.deepEqual((await snapshot(p)).position,state.position);
  assert.equal(await p.locator("[data-runner]").count(),4);
  await shot(p,"ladders-playing");
  await restart(p);
  assert.equal((await snapshot(p)).position.moves.length,0);
  assert.equal(await p.locator("[data-runner]").count(),0);
  // Play a full reduced-motion round with real dice. Continue until the
  // winner replaces the die with the rematch control.
  await p.evaluate(async()=>{
    for (let n=0;n<1200;n++) {
      const die=document.querySelector(".ladders-roll");
      if (!die) return;
      if (!die.disabled) die.click();
      await new Promise(requestAnimationFrame);
    }
    throw new Error("Ladders did not finish");
  });
  await btn(p,"Play again").waitFor();
  const result=await snapshot(p);
  const {winner,squares}=result.position;
  assert.equal(squares[winner-1],100);
  assert.equal(result.scores[winner-1],1);
  assert.deepEqual(restoreLadders(result.position),result.position);
  await shot(p,"ladders-result");
  await btn(p,"Play again").click();
  await wait(p,".strategy-notice","Player 2’s turn");
  assert.equal((await snapshot(p)).round,2);
  assert.equal(await p.locator(".ladders-player .won").count(),1);
  await p.close();
  console.log("Local play, resume, restart, full race and rotating opener pass");
}

async function solo() {
  const p=await open(true);
  await setup(p,1,3);
  await shot(p,"ladders-mobile");
  await roll(p).tap();
  await wait(p,".strategy-notice","Bot 1’s turn");
  assert.ok(await roll(p).isDisabled());
  await p.reload();
  await wait(p,".strategy-notice","Bot 2’s turn");
  await wait(p,".strategy-notice","Bot 3’s turn");
  await wait(p,".strategy-notice","Your turn");
  assert.equal((await snapshot(p)).position.moves.length,4);
  await shot(p,"ladders-bots");
  await p.close();
  console.log("Solo touch race and three bots resume after reload");
}

async function online() {
  const host=await open(), guest=await open(true);
  await setup(host,4,0,true);
  const seated=await join(guest,host.url(),true);
  assert.equal(seated.seat,2);
  await btn(host,"Fill open seats with bots").click();
  const playing=await room(host,r=>r.status==="playing","host ready");
  assert.deepEqual(playing.botSeats,[3,4]);
  await wait(guest,".strategy-notice","Player 1’s turn");
  assert.ok(await roll(guest).isDisabled());
  let lost=false;
  await host.route("**/api/rooms",async route=>{
    const body=route.request().postDataJSON();
    if (!lost && body.action==="roll") {
      assert.equal(body.round,1);
      lost=true;
      const result=await route.fetch();
      assert.equal(result.status(),200);
      await route.abort("connectionreset");
    } else await route.continue();
  });
  await roll(host).click();
  await wait(guest,".strategy-notice","Your turn");
  await room(host,r=>r.position.moves.length===1,"retry after lost response");
  assert.equal(lost,true);
  await roll(guest).tap();
  const after=await room(host,r=>r.position.moves.length===4,"two bots complete the lap");
  assert.equal(after.position.turn,1);
  const seen=await room(guest,r=>r.version===after.version,"guest sync");
  assert.deepEqual(after.position,seen.position);
  await guest.reload();
  await wait(guest,".strategy-notice","Player 1’s turn");
  await shot(guest,"ladders-room");
  await leaveRoom(host,guest);
  await Promise.all([guest.close(),host.close()]);
  console.log("Online code join, bot fill, lost response, reconnect and leave pass");
}

async function fourFriends() {
  const players=await Promise.all([open(),open(true),open(),open(true)]);
  const [host,...guests]=players;
  await setup(host,4,0,true);
  for (const [i,guest] of guests.entries()) {
    const joined=await join(guest,host.url(),i===1);
    assert.equal(joined.seat,i+2);
  }
  for (const player of players) {
    await wait(player,".strategy-notice","Your turn");
    await roll(player).click();
  }
  const positions=await Promise.all(players.map(p=>room(p,r=>r.position.moves.length===4,"first lap")));
  for (const state of positions) assert.deepEqual(state.position,positions[0].position);
  let board=positions[0];
  while (board.status==="playing") {
    const current=players[board.position.turn-1];
    const moves=board.position.moves.length;
    assert(moves<4000,"Race failed to finish");
    await wait(current,".strategy-notice","Your turn");
    await roll(current).click();
    board=await room(current,r=>r.position.moves.length===moves+1,"the die advanced exactly once");
  }
  assert.equal(board.status,"ended");
  assert.equal(board.position.squares[board.position.winner-1],100);
  assert.equal(board.scores[board.position.winner-1],1);
  for (const player of players) {
    const final=await room(player,r=>r.status==="ended","four-player result");
    assert.deepEqual(final.position,board.position);
    assert.deepEqual(final.scores,board.scores);
    await btn(player,"Play again").waitFor();
  }
  await shot(players[board.position.winner-1],"ladders-won-online");
  await rematch(players,2);
  await wait(players[1],".strategy-notice","Your turn");
  await leaveRoom(host,...guests);
  await Promise.all(players.map(p=>p.close()));
  console.log("Four online players agree on a full race after",board.position.moves.length,"rolls and rotate the opener on rematch.");
}

await run({layout,animated,local,solo,online,fourFriends});
