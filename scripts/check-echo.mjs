import assert from "node:assert/strict";
import { btn, join, open, room, run, shot, wait } from "./board-browser.mjs";
import { start, inspect, watch } from "./party-browser.mjs";

const name="Echo Tiles";

// Follow what a person sees, rather than reading the answer out of storage.
async function remember(page) {
  await page.evaluate(()=>{
    window.seen=[];
    const observer=new MutationObserver(()=>{
      const digit=document.querySelector(".echo-grid [data-glow=true]")?.textContent;
      if (digit && window.seen.at(-1)!==digit) window.seen.push(digit);
      if(document.querySelector(".echo-keys")) observer.disconnect();
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["data-glow"]});
  });
}
async function pattern(p,size) {
  await p.locator(".echo-keys").waitFor();
  const seen=await p.evaluate(()=>window.seen);
  assert.equal(seen.length,size);
  assert.equal(await p.locator(".echo-flash,.echo-grid [data-glow=true]").count(),0);
  return seen;
}
async function repeat(p,tiles,touch) {
  if (touch) {
    await btn(p,"Tile 4").tap();
    await btn(p,"Undo last tile").tap();
    for (const n of tiles) await btn(p,"Tile "+n).tap();
  } else {
    await p.keyboard.press("4");
    await p.keyboard.press("Backspace");
    await p.keyboard.type(tiles.join(""));
  }
  assert.equal(await p.locator(".echo-prompt .echo-sequence").textContent(),tiles.join(""));
  assert.ok(await btn(p,"Lock in").isEnabled());
  if (touch) await btn(p,"Lock in").tap();
  else await p.keyboard.press("Enter");
}

async function solo() {
  const p=await open();
  await start(p,name,"solo",{"Add bots":"3 bots",Rounds:3,Difficulty:"hard"});
  await inspect(p,"start");
  for(const [i,size] of [5,6,6].entries()) {
    await remember(p);
    await btn(p,"Watch pattern").click();
    await p.locator(".echo-grid [data-glow=true]").waitFor();
    if(!i) {
      await shot(p,"flash");
      assert.equal(await p.locator(".echo-grid button:enabled").count(),0);
      await p.keyboard.press("1");
    }
    const seen=await pattern(p,size);
    assert.ok(await btn(p,"Lock in").isDisabled());
    if(!i) await inspect(p,"input");
    await repeat(p,seen,false);
    await p.locator(".echo-results").waitFor();
    assert.equal(await p.locator(".echo-results > .echo-sequence").textContent(),seen.join(""));
    assert.equal(await p.locator(".echo-results li > b").first().textContent(),"+"+(size+2));
    if (i<2) await btn(p,"Next round").click();
  }
  await inspect(p,"results");
  await btn(p,"Play again").click();
  await btn(p,"Watch pattern").waitFor();
  await p.close();
  console.log("Three real-time patterns, keyboard repeat, undo, perfect bonuses and a rematch passed.");
}

async function local() {
  const p=await open(true);
  await p.clock.install();
  await start(p,name,"local",{"People, including you":4,Timer:"15s",Difficulty:"easy"});
  await p.clock.fastForward(40000);
  for (let i=1;i<=4;i++) {
    await wait(p,".social-pass h2","Player "+i);
    assert.equal(await p.locator(".echo-grid,.echo-sequence").count(),0);
    await btn(p,"Watch pattern").tap();
    await p.locator(".echo-grid").waitFor();
    await p.clock.fastForward(4000);
    await p.locator(".echo-keys").waitFor();
    if(i===1) {
      await p.reload();
      await btn(p,"Continue").tap();
      await p.locator(".echo-keys").waitFor();
      assert.equal(await p.locator(".echo-flash").count(),0);
      await p.clock.fastForward(16000);
    } else await repeat(p,["1","2","3"],true);
  }
  await wait(p,".echo-results li","Time’s up");
  assert.equal(await p.locator(".echo-results li > b").first().textContent(),"+0");
  await shot(p,"four-player");
  await btn(p,"Next round").tap();
  await wait(p,".social-pass h2","Player 2");
  await p.close();
  console.log("Shared phone handoffs, timeout, no replay on refresh and rotating starts passed.");
}

async function online() {
  const [host,guest,viewer]=await Promise.all([open(),open(true),open(true)]);
  await start(host,name,"online",{"Add bots":"2 bots",Timer:"Off",Difficulty:"easy"});
  await join(guest,host.url());
  await watch(viewer,host);
  await remember(host);
  await remember(guest);
  await btn(host,"Watch pattern").click();
  await host.locator(".echo-grid [data-glow=true]").waitFor();
  const started=await room(host,r=>r.position.watchAt>0,"first replay");
  for(const p of [guest,viewer]) {
    const other=await room(p,r=>r.version>=started.version,"hidden pattern");
    assert.deepEqual(other.position.pattern,[]);
    assert.deepEqual(other.position.guesses,[]);
    assert.equal(other.position.watchAt,0);
  }
  await btn(guest,"Watch pattern").tap();
  const a=await pattern(host,3);
  await repeat(host,a,false);
  await host.locator(".social-wait").waitFor();
  await host.reload();
  await host.locator(".social-wait").waitFor();
  const b=await pattern(guest,3);
  assert.deepEqual(a,b);
  await repeat(guest,b,true);
  for(const p of [host,guest,viewer]) {
    const end=await room(p,r=>r.position.phase==="reveal","reveal");
    assert.deepEqual(end.position.gains.slice(0,2),[5,5]);
    await p.locator(".echo-results").waitFor();
    assert.equal(await p.locator(".echo-results > .echo-sequence").textContent(),a.join(""));
  }
  assert.equal(await viewer.locator(".social-panel button:enabled").count(),0);
  await btn(guest,"Next round").tap();
  await btn(host,"Watch pattern").waitFor();
  await Promise.all([host,guest,viewer].map(p=>p.close()));
  console.log("Independent starts, fair playback, hidden patterns, two bots, watcher and synchronized reveal passed.");
}

await run({solo,local,online});
