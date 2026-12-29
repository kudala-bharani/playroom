// npm start, then node scripts/check-sketch.mjs [solo|local|online].
// Set WEBKIT=1 to use WebKit for the phone. All pages start with audio muted.
import assert from "node:assert/strict";
import {
  open, home, select, btn, wait, shot, run, room, dropMoveResponse,
} from "./board-browser.mjs";

const pad = p=>p.locator(".sketch-paper canvas");
const artist = p=>btn(p,"Reveal my word");
const ready = p=>btn(p,"I’m ready");
const guessBox = p=>p.getByLabel("Your guess",{exact:true});
const scores = p=>p.locator(".party-scores b").evaluateAll(els=>els.map(el=>Number(el.textContent)));
const prompt = async p=>(await p.locator(".sketch-editor h2").textContent()).trim();

async function start(p, mode) {
  await home(p);
  await select(p,"Sketch Relay",mode);
  await btn(p,"Off").click();
  await btn(p,mode==="online"?"Create room":"Start game").click();
}

async function guess(p,word) {
  await guessBox(p).fill(word);
  await guessBox(p).press("Enter");
}

// Draw continuously while a packet is in flight. The guest should see part
// of the stroke even before the artist lifts their finger.
async function line(p,peek) {
  const r=await pad(p).boundingBox();
  const go=(x,y,steps=1)=>p.mouse.move(r.x+r.width*x,r.y+r.height*y,{steps});
  await go(.18,.68);
  await p.mouse.down();
  await go(.26,.32,8);
  if (peek) await peek();
  await go(.5,.17,8);
  await go(.74,.32,8);
  await go(.82,.68,8);
  await go(.18,.68,12);
  await p.mouse.up();
}

async function solo() {
  const p=await open(true);
  await start(p,"solo");
  await btn(p,"Start drawing").tap();
  await p.locator(".sketch-guide").waitFor();
  await btn(p,"Red").tap();
  await pad(p).tap();
  await btn(p,"Undo stroke").tap();
  assert.ok(await btn(p,"Check sketch").isDisabled());
  await btn(p,"Redo stroke").tap();
  await btn(p,"Clear drawing").tap();
  await btn(p,"Clear").tap();
  await pad(p).focus();
  for (const key of ["Space","ArrowRight","ArrowUp","Space"]) await p.keyboard.press(key);
  await line(p);
  assert.ok(await btn(p,"Check sketch").isEnabled());
  await shot(p,"sketch-solo");
  await btn(p,"Check sketch").tap();
  await btn(p,"Next sketch").tap();
  await wait(p,".sketch-progress","Sketch 2 of 3");
  await p.close();
  console.log("Sketch Relay solo passed tracing, touch, keyboard, undo, redo and clear.");
}

async function local() {
  const p=await open(true);
  await start(p,"local");
  for (let page=1;page<=2;page++) {
    await wait(p,".sketch-copy","Pass to Player "+page);
    await artist(p).tap();
    const word=await prompt(p);
    assert.ok(word);
    await btn(p,"Hide word").tap();
    assert.equal(await prompt(p),"•••••");
    await p.reload();
    await btn(p,"Show word").waitFor();
    assert.equal(await prompt(p),"•••••");
    await btn(p,"Show word").tap();
    assert.equal(await prompt(p),word);
    await btn(p,"Hide word").tap();
    await line(p);
    await btn(p,"Pass drawing").tap();
    await ready(p).waitFor();
    await p.reload();
    await ready(p).waitFor();
    await wait(p,".sketch-copy","Player "+(3-page));
    assert.equal(await p.locator(".sketch-editor").count(),0);
    await shot(p,"sketch-handoff-"+page);
    await ready(p).tap();
    await guess(p,word);
    await wait(p,".sketch-reveal",word);
    assert.deepEqual(await scores(p),page===1?[2,3]:[5,5]);
    if (page===1) await btn(p,"Next sketch").tap();
  }
  await btn(p,"Play again").tap();
  await wait(p,".sketch-copy","Pass to Player 2");
  await p.close();
  console.log("Sketch Relay pass-and-play passed prompt privacy, refresh, role rotation and a tied game.");
}

async function online() {
  const pages=await Promise.all([open(),open(true),open()]);
  const [host,guest,watcher]=pages;
  const disclosures=[];
  for (const page of pages) page.on("response",async response=>{
    if (!response.url().endsWith("/api/rooms")) return;
    const payload=await response.json().catch(()=>null);
    const r=payload?.room??payload;
    if (r?.game!=="sketch") return;
    const v=r.position;
    if ("deck" in v || (v.phase!=="reveal" && v.artist!==r.seat && v.prompt))
      disclosures.push([r.seat,v.page,v.phase]);
  });
  await start(host,"online");
  const code=await host.locator(".room-code strong").innerText();
  assert.equal(new URL(host.url()).searchParams.get("room"),code);
  await guest.goto(host.url());
  await guest.locator(".join-form button[type=submit]").click();
  const sync = (p,page,test)=>room(p,r=>r.game==="sketch" && r.position.page===page && test(r.position),"sketch "+page);
  for (let page=1;page<=2;page++) {
    const [p,q]=page===1?[host,guest]:[guest,host];
    await artist(p).click();
    const word=await prompt(p);
    const before=await sync(q,page,v=>v.phase==="draw");
    assert.equal(before.position.prompt,"");
    assert.ok(await guessBox(q).isDisabled());
    let length=0;
    await line(p,async()=>{
      const partial=await sync(q,page,v=>!!v.ink);
      length=partial.position.ink.length;
    });
    const finished=await sync(q,page,v=>v.ink.length>length);
    if (page===1) {
      await watcher.goto(host.url());
      const watch=btn(watcher,"Watch instead");
      await watcher.locator(".join-form").waitFor();
      if (!await watch.isVisible()) await watcher.locator(".join-form button[type=submit]").click();
      await watch.click();
    }
    const spectator=await sync(watcher,page,v=>v.ink.length>=finished.position.ink.length);
    assert.equal(spectator.seat,0);
    assert.equal(spectator.position.prompt,"");
    await pad(watcher).waitFor();
    assert.equal(await guessBox(watcher).count(),0);
    assert.equal(await watcher.locator(".sketch-tools").count(),0);
    if (page===1) {
      await btn(p,"Undo stroke").click();
      await sync(watcher,page,v=>!v.ink);
      await btn(p,"Redo stroke").click();
      await sync(q,page,v=>!!v.ink);
      await q.reload();
      await guessBox(q).waitFor();
      await shot(watcher,"sketch-watcher");
    } else {
      await guess(q,"zzzzz");
      await sync(q,page,v=>v.attempts[0]===1);
    }
    const lost=page===1 ? await dropMoveResponse(q) : null;
    await guess(q,word);
    const expected=page===1?[2,3]:[4,5];
    // A retry can deliver the reveal in a conflict response, after which
    // unchanged polls only carry presence. Check what each person sees.
    await Promise.all(pages.map(async tab=>{
      await wait(tab,".sketch-reveal",word);
      assert.deepEqual(await scores(tab),expected);
    }));
    const result=await sync(watcher,page,v=>v.phase==="reveal");
    assert.equal(result.position.prompt,word);
    assert.deepEqual(result.position.points,expected);
    if (page===2) assert.equal(result.position.winner,2);
    if (lost) assert.equal(lost(),true);
    if (page===1) await btn(q,"Next sketch").click();
  }
  await wait(watcher,".sketch-reveal","wins");
  assert.equal(await btn(watcher,"Play again").count(),0);
  await Promise.all([host,guest].map(p=>btn(p,"Play again").click()));
  for (const p of pages) {
    const r=await room(p,r=>r.round===2,"rematch");
    assert.equal(r.position.artist,2);
    assert.deepEqual(r.position.points,[0,0]);
    assert.deepEqual(r.scores,[0,1]);
  }
  assert.deepEqual(disclosures,[]);
  await Promise.all(pages.map(p=>p.close()));
  console.log("Sketch Relay online passed live ink, late spectator, hidden prompts, lost guess response, scoring and rematch.");
}

await run({solo,local,online});
