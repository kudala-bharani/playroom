// Optional browser suite. Run against a development or locally built instance.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright-core";
const base = new URL(process.env.PLAYROOM_URL || "http://127.0.0.1:5173/");
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome", headless: true, args: ["--mute-audio"] });
const mobileBrowser = process.env.WEBKIT ? await webkit.launch({headless:true}) : browser;
const output = process.env.SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const errors = [];
const opened = new Set();
const btn = (page,name) => page.getByRole("button",{name,exact:true});
const move = (page,i) => page.locator('[data-move="' + i + '"]');
const wait = (page,selector,text) => page.locator(selector).filter({hasText:text}).first().waitFor({state:"visible"});
const shot = async(page,name) => {
  if (!output) return;
  await page.waitForTimeout(560);
  await page.screenshot({path:output + "/" + name + ".png",fullPage:true});
};
async function open(mobile=false) {
  const engine = mobile ? mobileBrowser : browser;
  const page = await engine.newPage({
    viewport:mobile ? {width:390,height:844} : {width:1280,height:800},
    hasTouch:mobile, isMobile:mobile, reducedMotion:mobile ? "reduce" : "no-preference",
    permissions:engine === browser ? ["clipboard-read","clipboard-write"] : []
  });
  // Keep test play silent on every browser, including WebKit on macOS.
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", { value: undefined });
    if (location.protocol.startsWith("http")) localStorage.setItem("playroom.sound","off");
  });
  opened.add(page);
  page.on("close",()=>opened.delete(page));
  page.on("pageerror",e => { console.error("Browser exception",new Date().toISOString(),e.message); errors.push(e.message); });
  page.setDefaultTimeout(10000);
  return page;
}
async function home(page) {
  await page.goto(base.href);
  await page.locator(".game-grid").waitFor();
  await page.waitForFunction(()=>document.readyState === "complete");
  // The stored preference is applied after hydration.
  await btn(page,"Enable sound").waitFor();
}
async function select(page,game,index) {
  await page.locator(".game-card").nth(game === "tic"?0:1).click();
  await page.locator(".mode").nth(index).click();
}
async function mark(page,i) {
  await page.locator('[data-move="' + i + '"][aria-disabled=false]').click();
}
async function localTest(game) {
  const p=await open(game==="four");
  await home(p);
  await select(p,game,1);
  await wait(p,".turn","Player 1");
  const tic=game==="tic";
  const first=move(p,0);
  await first.focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator(":focus").getAttribute("data-move"),"1");
  await p.keyboard.press("Enter");
  await wait(p,".turn","Player 2");
  await btn(p,"Undo").click();
  await wait(p,".turn","Player 1");
  assert.equal(await btn(p,"Undo").isDisabled(),true);
  await btn(p,"How to play").click();
  await p.keyboard.press("Escape");
  await p.locator("dialog").waitFor({state:"hidden"});
  await mark(p,0);
  await p.reload();
  await wait(p,".turn","Player 2");
  await btn(p,"Restart").click();
  await p.locator("dialog").getByText("Restart",{exact:true}).click();
  await wait(p,".turn","Player 1");
  const moves=tic?"03142":"01123223353";
  for (const col of moves) await mark(p,col);
  await wait(p,".turn","Player 1 wins!");
  assert.equal(await p.locator(".pr-win").count(),tic?3:4);
  assert.equal(await p.locator(".player-1 strong").textContent(),"1");
  assert.equal(await p.locator('.pr-target[aria-disabled=false]').count(),0);
  await shot(p,game+"-winner");
  await p.reload();
  await wait(p,".turn","Player 1 wins!");
  await btn(p,"Play again").click();
  await wait(p,".turn","Player 2");
  await wait(p,".tally","Round 2");
  const draw=tic?"012435768":"153065253614361464010001164246025423535322";
  for (const m of draw) await mark(p,m);
  await wait(p,".turn","draw");
  await wait(p,".tally","1 draw");
  await btn(p,"All games").click();
  await p.locator(".game-card").first().waitFor();
  await p.close();
  console.log(game,"shared-screen play, keyboard, undo, reload, restart, win, rematch and draw OK");
}
async function soloTest(game) {
  const p=await open(game==="tic");
  await p.addInitScript(() => {
    window.computerReplies = 0;
    window.Worker = class extends window.Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", ({data}) => {
          if (Number.isInteger(data)) window.computerReplies++;
        });
      }
    };
  });
  await home(p);
  await btn(p,"Enable sound").waitFor();
  await p.reload();
  await btn(p,"Enable sound").waitFor();
  for (const [index,difficulty] of ["Easy","Medium","Hard"].entries()) {
    await select(p,game,0);
    await p.locator(".segments").first().getByRole("button",{name:new RegExp(difficulty,"i")}).click();
    if (index===2) await btn(p,"Computer").click();
    await btn(p,"Start game").click();
    await wait(p,".turn","Your turn");
    await wait(p,".match-title",new RegExp(difficulty,"i"));
    const choices=p.locator('.pr-target[aria-disabled=false]');
    if (index===2 && game==="tic") assert.equal(await choices.count(),8);
    await choices.first().click();
    await btn(p,"Undo").click();
    await p.waitForTimeout(820);
    await wait(p,".turn","Your turn");
    assert.equal(await btn(p,"Undo").isDisabled(),true);
    await choices.first().click();
    await wait(p,".turn","Your turn");
    await btn(p,"Undo").click();
    assert.equal(await btn(p,"Undo").isDisabled(),true);
    await choices.first().click();
    await btn(p,"All games").click();
    await btn(p,"Keep playing").click();
    let n=0;
    while (++n < 43) {
      await p.locator(".turn.result").or(choices.first()).first().waitFor();
      if (await p.locator(".turn.result").count()) break;
      await choices.first().click();
    }
    await p.locator(".turn.result").waitFor();
    if (index===2 && game==="tic") assert.doesNotMatch(await p.locator(".turn").textContent(),/You win/);
    await btn(p,"All games").click();
    await p.locator(".game-grid").waitFor();
    console.log(game,difficulty,"computer game complete");
  }
  assert.ok(await p.evaluate(()=>window.computerReplies)>0,"Computer should reply from a worker");
  await p.close();
}
async function onlineTest(game) {
  const [a,b,c]=await Promise.all([open(), open(true), open()]);
  await Promise.all([home(a),home(b),home(c)]);
  await select(a,game,2);
  const code=await a.locator(".room-code strong").textContent();
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);
  await a.bringToFront();
  await btn(a,"Copy invite link").click();
  await wait(a,".invite","Link copied");
  const link=await a.evaluate(()=>navigator.clipboard.readText());
  assert.equal(link,new URL("?room="+code,base).href);
  assert.equal(a.url(),link);
  await a.reload();
  await a.locator(".room-code").waitFor();
  if(game==="tic"){
    await btn(b,"Join room").click();
    await b.locator("#invite-code").fill("000000");
    await b.locator("form button").click();
    await b.locator("[role=alert]").waitFor();
    await b.locator("#invite-code").fill(code.toLowerCase());
  }else{
    await b.goto(link);
    await b.locator("#invite-code").waitFor();
    assert.equal(await b.locator("#invite-code").inputValue(),code);
  }
  await b.locator("form button").click();
  await Promise.all([wait(a,".turn","Your turn"),wait(b,".turn","Friend")]);
  await c.goto(link);
  await c.locator("form button").click();
  await wait(c,"[role=alert]","already has two");
  await c.close();
  const moves=game==="tic"?"03142":"0616253";
  let latencies=[];
  for(let i=0;i<moves.length;i++){
    const [p,q]= i%2 ? [b,a] : [a,b];
    const time=Date.now();
    assert.equal(await q.locator('.pr-target[aria-disabled=false]').count(),0);
    await mark(p,moves[i]);
    await wait(q,".turn",i===moves.length-1?"Friend wins!":"Your turn");
    latencies.push(Date.now()-time);
    if(i===1){
      await b.reload();
      await wait(b,".turn","Friend");
    }
    if(i===2) {
      await shot(a,game+"-online");
      await shot(b,game+"-guest");
      console.log(game, "disconnecting guest");
      await b.context().setOffline(true);
      await wait(b,".turn","Reconnecting");
      await b.context().setOffline(false);
      console.log(game, "guest back online");
      await wait(b,".turn","Your turn");
    }
  }
  await wait(a,".turn","You win!");
  for(const p of [a,b]) assert.equal(await p.locator(".player-1 strong").textContent(),"1");
  await btn(a,"Rematch").click();
  await btn(b,"Accept rematch").click();
  await wait(a,".tally","Round 2");
  await wait(b,".turn","Your turn");
  await mark(b,1);
  await wait(a,".turn","Your turn");
  await btn(b,"All games").click();
  await btn(b,"Leave").click();
  await wait(a,".turn","left");
  await Promise.all([a.close(),b.close()]);
  console.log(game,"online room, reload, invite, full, disconnect, rematch, leave OK, opponent latency in ms",latencies);
}
try {
  const cases = {local:localTest,solo:soloTest,online:onlineTest};
  for (const k of process.argv.slice(2).length? process.argv.slice(2) : Object.keys(cases)) {
    // Headless Chrome profiles share their clipboard, so serialize copy tests.
    if (k === "online") {
      await onlineTest("tic");
      await onlineTest("four");
    } else await Promise.all(["tic","four"].map(g=>cases[k](g)));
  }
  assert.deepEqual(errors,[]);
  console.log("Browser suite passed.");
} catch(error) {
  console.error(errors);
  for(const p of opened) {
    console.log((await p.locator("body").innerText().catch(()=>"")).replace(/[A-Z0-9]{6}/g,"******").slice(-700));
    await shot(p,"failure-"+[...opened].indexOf(p)).catch(()=>{});
  }
  throw error;
} finally {
  await browser.close();
  if (mobileBrowser !== browser) await mobileBrowser.close();
}
