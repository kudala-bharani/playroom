// Run against the local preview. The shared helper mutes every browser.
import assert from "node:assert/strict";
import { btn, dropMoveResponse, home, join, open, room, run, select, shot } from "./board-browser.mjs";
import { measure, sizes } from "./mobile-layout.mjs";
const base=process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/";
const panel=".conquest-panel";
const options=".conquest-gem:enabled";

async function play(p, mode, settings={}, players=4) {
  const url=new URL(base);
  url.search=new URLSearchParams({game:"conquest",mode,players,level:"hard",seconds:0,rounds:1,...settings});
  await p.goto(url.href);
  await p.locator(panel).waitFor();
  await p.evaluate(()=>document.fonts.ready);
}

async function stage(p) {
  return Number(await p.locator(panel).getAttribute("data-stage"));
}
async function moved(p,prior) {
  await p.waitForFunction(n=>Number(document.querySelector(".conquest-panel")?.dataset.stage)>n,prior);
}
async function points(p) {
  return (await p.locator(".party-scores b").allTextContents()).map(Number);
}
async function pick(p, method="button") {
  const button=p.locator(options).first();
  await button.waitFor();
  const prior=await stage(p);
  const index=Number(await button.getAttribute("data-option"));
  const turn=Number(await p.locator(panel).getAttribute("data-turn"));
  const score=(await points(p))[turn-1];
  const gain=Number(await button.locator("b").textContent());
  if (method==="key") await p.keyboard.press(String(index+1));
  else if (method==="tile") await p.locator('[data-pick="'+index+'"]').first().tap();
  else await button.click();
  await moved(p,prior);
  assert.equal((await points(p))[turn-1],score+gain);
}

async function layout() {
  const p=await open(true);
  await play(p,"local");
  const failures=[];
  for(const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(measure);
    issues.push(...await p.evaluate(()=>{
      const errors=[];
      for(const node of document.querySelectorAll(".conquest-panel, .conquest-land, .conquest-gem, .conquest-head, .conquest-colors, .conquest-strip")) {
        const r=node.getBoundingClientRect();
        if (r.left<-.25 || r.right>innerWidth+.25 || node.scrollWidth>node.clientWidth+2)
          errors.push(node.getAttribute("class")+" exceeds its available space");
        if (node.matches(".conquest-gem")) {
          if (Math.min(r.height,r.width)<40) errors.push("small target");
          if (r.bottom>innerHeight+1) errors.push("controls below screen by "+Math.round(r.bottom-innerHeight));
        }
      }
      return errors;
    }));
    if (issues.length) failures.push({width,height,issues});
    if (issues.length || [320,390,480,667,768,844].includes(width)) await shot(p,"conquest-"+width+"x"+height);
  }
  assert.deepEqual(failures,[]);
  await p.close();
  console.log("Color Conquest board and six touch choices fit "+sizes.length+" viewports.");
}

async function local() {
  const p=await open(true);
  await home(p);
  await select(p,"Color Conquest","local");
  await p.locator("fieldset").filter({hasText:"People"}).getByRole("button",{name:"4",exact:true}).click();
  await p.locator("fieldset").filter({hasText:"Boards"}).getByRole("button",{name:"3",exact:true}).click();
  await btn(p,"Start game").click();
  await p.locator(panel).waitFor();
  assert.deepEqual(await points(p),[1,1,1,1]);
  await btn(p,"How to play").click();
  await p.keyboard.press("1");
  await btn(p,"Got it").click();
  assert.equal(await stage(p),1);
  await pick(p,"tile");
  const saved=await points(p);
  await p.reload();
  await p.locator(panel).waitFor();
  assert.equal(await stage(p),2);
  assert.deepEqual(await points(p),saved);
  await pick(p,"key");
  await shot(p,"conquest-local");
  for (let board=1;board<=3;board++) {
    for (let n=0;n<61 && await p.locator(options).count();n++) await pick(p,n%2?"key":"button");
    await p.locator(".conquest-summary").waitFor();
    assert.equal((await points(p)).reduce((sum,v)=>sum+v),board*61);
    if (board<3) {
      await btn(p,"Next board").tap();
      await p.locator(options).first().waitFor();
      assert.equal(Number(await p.locator(panel).getAttribute("data-turn")),board+1);
    }
  }
  await shot(p,"conquest-score");
  await btn(p,"Play again").click();
  assert.deepEqual(await points(p),[1,1,1,1]);
  assert.equal(await stage(p),1);
  await p.close();
  console.log("Four local players completed three boards, including touch, keyboard, reload and rematch.");
}

async function solo() {
  const p=await open();
  await home(p);
  await select(p,"Color Conquest","solo");
  await btn(p,"Start game").click();
  await p.locator(options).first().waitFor();
  assert.equal((await points(p)).length,2);
  const first=p.locator(options).first();
  await first.hover();
  await p.locator(".conquest-land [data-preview]").first().waitFor();
  await shot(p,"conquest-preview");
  await pick(p);
  await p.reload();
  await p.locator(panel).waitFor();
  assert.ok(await stage(p)>1);
  for (let i=0;i<37;i++) {
    await p.locator(options+", .conquest-summary").first().waitFor();
    if (await p.locator(".conquest-summary").count()) break;
    await pick(p);
  }
  await btn(p,"Play again").waitFor();
  assert.equal((await points(p)).reduce((sum,v)=>sum+v),37);
  await p.close();
  console.log("Solo play passed move previews, a bot turn restored on reload and a finished map.");
}

async function timer() {
  const p=await open(true);
  await p.clock.install();
  await play(p,"local",{seconds:15,level:"easy"},3);
  await p.getByRole("timer").waitFor();
  const smallest=Math.min(...(await p.locator(options+" b").allTextContents()).map(Number));
  await p.clock.fastForward(16000);
  await moved(p,1);
  assert.deepEqual(await points(p),[1+smallest,1,1]);
  await p.locator('[aria-label="Timed out"]').waitFor();
  await shot(p,"conquest-timeout");
  // A corrupt last move should discard only this save and return a new playable map.
  await p.evaluate(()=>{
    const key="playroom.party.conquest";
    const save=JSON.parse(sessionStorage.getItem(key));
    save.last.color=99;
    sessionStorage.setItem(key,JSON.stringify(save));
  });
  await p.reload();
  await p.locator(options).first().waitFor();
  assert.deepEqual(await points(p),[1,1,1]);
  await p.close();
  console.log("A timed turn took the smallest patch and a malformed save recovered cleanly.");
}

async function online() {
  const [a,b,watcher]=await Promise.all([open(),open(true),open(true)]);
  await home(a);
  await select(a,"Color Conquest","online");
  await btn(a,"Create room").click();
  await a.locator(".room-code").waitFor();
  const link=a.url();
  await join(b,link);
  await watcher.goto(link);
  await btn(watcher,"Watch instead").click();
  await room(watcher,r=>r.game==="conquest" && r.seat===0,"watcher join");
  await watcher.locator(panel).waitFor();
  assert.equal(await watcher.locator(options).count(),0);
  await shot(watcher,"conquest-watcher");
  const lost=await dropMoveResponse(a);
  const players=[a,b];
  let current=await room(a,r=>r.status==="playing","board opened");
  for (let i=0;i<37 && current.status==="playing";i++) {
    const {turn,stage:prior}=current.position;
    const who=players[turn-1];
    const peer=players[2-turn];
    await Promise.all(players.map(p=>p.locator(panel+'[data-stage="'+prior+'"]').waitFor()));
    assert.equal(await peer.locator(options).count(),0);
    await pick(who);
    current=await room(who,r=>r.position.stage===prior+1,"claim");
    if(i===1) await peer.reload();
  }
  assert.ok(lost());
  assert.equal(current.status,"ended");
  for(const p of [...players,watcher]) {
    const final=await room(p,r=>r.status==="ended","scores");
    assert.deepEqual(final.position,current.position);
    assert.equal(final.night.completed,1);
  }
  await Promise.all(players.map(p=>btn(p,"Play again").click()));
  const next=await room(watcher,r=>r.round===2,"spectator rematch");
  assert.equal(next.position.turn,2);
  assert.equal(next.night.completed,1);
  await Promise.all([a.close(),b.close(),watcher.close()]);
  console.log("Online turns, a lost response, rejoin, live spectator, one result and rematch passed.");
}
await run({layout,local,solo,timer,online});
