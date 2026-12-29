// Run against a local preview. Set WEBKIT=1 to check WebKit touch controls.
import assert from "node:assert/strict";
import { btn, dropMoveResponse, home, join, open, room, run, select, shot, wait } from "./board-browser.mjs";
import { measure, sizes } from "./mobile-layout.mjs";

const rink=p=>p.locator(".curl-rink");
const stage=(p,n,phase="aim")=>p.locator(`.curl-sheet[data-stage="${n}"][data-phase="${phase}"]`).waitFor();
const points=p=>p.locator(".party-scores b").evaluateAll(items=>items.map(item=>Number(item.textContent)));
const setting=(p,label,name)=>btn(p.getByRole("group",{name:label}),name).click();

async function start(p,mode,custom) {
  await home(p);
  await select(p,"Pocket Curling",mode);
  if (custom) await custom();
  await btn(p,mode==="online"?"Create room":"Start game").click();
  if (mode==="online") await p.locator(".room-code").waitFor();
  else await stage(p,1);
}

// The portrait sheet is rotated 90 degrees, so transform ice coordinates
// through the current SVG before using the actual touch or mouse controls.
async function icePoint(p,x,y) {
  return p.locator(".curl-rink > g").evaluate((surface,{x,y})=>{
    const point=new DOMPoint(x,y).matrixTransform(surface.getScreenCTM());
    return {x:point.x,y:point.y};
  },{x,y});
}
async function aim(p,x,y,touch=false) {
  const point=await icePoint(p,x,y);
  if (touch) await p.touchscreen.tap(point.x,point.y);
  else await p.mouse.click(point.x,point.y);
}
async function drag(p,x,y) {
  const from=await icePoint(p,64,180);
  const to=await icePoint(p,x,y);
  await p.mouse.move(from.x,from.y);
  await p.mouse.down();
  await p.mouse.move(to.x,to.y,{steps:12});
  await p.mouse.up();
}

async function layout() {
  const p=await open(true);
  await start(p,"local",async()=>{
    await setting(p,"People, including you","4");
    await setting(p,"Timer","60s");
  });
  const issues=[];
  const viewports=[...sizes,[390,670],[600,700],[611,820],[1280,800],[1440,980],
    [611,511],[521,511],[320,700],[350,670],[366,670],[621,580]];
  for (const [width,height] of viewports) {
    await p.setViewportSize({width,height});
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const problems=await p.evaluate(measure);
    const cuts=await p.evaluate(()=>[...document.querySelectorAll(".curl-rink,.curl-actions button,.curl-status,.curl-stone-count")].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.x<0 || r.right>innerWidth || r.y<0 || r.bottom>innerHeight || el.scrollWidth>el.clientWidth+2;
    }).map(el=>[el.tagName,el.getAttribute("class"),Math.round(el.getBoundingClientRect().bottom),el.scrollWidth,el.clientWidth]));
    if(problems.length || cuts.length) issues.push([width,height,problems,cuts]);
    await shot(p,"curl-rink-"+width+"x"+height);
  }
  assert.deepEqual(issues,[]);
  await p.close();
  console.log("Pocket Curling rink and throwing controls fit "+viewports.length+" portrait, landscape and desktop viewports.");
}

async function solo() {
  const p=await open(true);
  await start(p,"solo",()=>setting(p,"Difficulty","easy"));
  await btn(p,"Curl right").tap();
  assert.equal(await btn(p,"Curl right").getAttribute("aria-pressed"),"true");
  await aim(p,584,180,true);
  await shot(p,"curl-aim");
  await p.setViewportSize({width:844,height:390});
  await p.locator('.curl-sheet[data-portrait="false"]').waitFor();
  assert.equal(await btn(p,"Curl right").getAttribute("aria-pressed"),"true");
  await p.setViewportSize({width:390,height:844});
  await p.locator('.curl-sheet[data-portrait="true"]').waitFor();
  await btn(p,"Slide").tap();
  await stage(p,1,"slide");
  await p.reload();
  await stage(p,3);
  assert.equal(await rink(p).getAttribute("data-active"),"true");
  await wait(p,".curl-stone-count","Stone 2/2");
  await btn(p,"Curl left").tap();
  await aim(p,600,126,true);
  await shot(p,"curl-guide");
  await btn(p,"Slide").tap();
  await stage(p,4,"reveal");
  assert.equal((await points(p)).length,2);
  await shot(p,"curl-solo-result");
  await btn(p,"Play again").tap();
  await stage(p,1);
  assert.deepEqual(await points(p),[0,0]);
  await p.close();
  console.log("Solo touch aiming, curves, refresh, bot movement, scoring and rematch passed.");
}

async function local() {
  const p=await open(false,true);
  await start(p,"local",async()=>{
    await setting(p,"People, including you","4");
    await setting(p,"Ends","3");
  });
  const play=btn(p,"Slide");
  await rink(p).focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("1");
  assert.equal(await btn(p,"Curl left").getAttribute("aria-pressed"),"true");
  await btn(p,"How to play").click();
  await p.keyboard.press("ArrowDown");
  await btn(p,"Got it").click();
  await rink(p).focus();
  await p.keyboard.press("Enter");
  await stage(p,1,"slide");
  await stage(p,2);
  const rock=p.locator('.curl-rock[data-seat="1"]');
  const before=await rock.getAttribute("transform");
  await drag(p,42,200);
  assert.equal(await play.isEnabled(),true);
  await drag(p,640,180);
  await stage(p,2,"slide");
  await p.waitForFunction(()=>document.querySelector('.curl-rock[data-seat="2"]')?.transform.baseVal.getItem(0).matrix.e>155);
  await shot(p,"curl-drag");
  await stage(p,3);
  assert.notEqual(await rock.getAttribute("transform"),before);
  await p.reload();
  await stage(p,3);
  assert.equal(await p.locator('.curl-rock[data-ready="false"]').count(),2);
  for (let n=3;n<=8;n++) {
    await stage(p,n);
    await wait(p,".curl-status","Player "+((n-1)%4+1));
    await aim(p,n===8?584:208, n===8?180:45+(n-3)*52);
    await play.click();
  }
  await stage(p,8,"reveal");
  const scores=await points(p);
  assert.ok(scores.some(v=>v>0));
  await shot(p,"curl-end");
  await btn(p,"Next end").click();
  await stage(p,9);
  await wait(p,".curl-status","Player 2");
  assert.deepEqual(await points(p),scores);
  await p.close();
  console.log("Four on one device passed keyboard, drag, animated collision, reload and rotated ends.");
}

async function online() {
  const pages=await Promise.all([open(),open(true),open(true)]);
  const [a,b,c]=pages;
  await start(a,"online",()=>setting(a,"Timer","15s"));
  await join(b,a.url());
  await c.goto(a.url());
  await btn(c,"Watch instead").click();
  await Promise.all(pages.map(p=>stage(p,1)));
  assert.equal(await btn(c,"Slide").count(),0);
  await c.keyboard.press("Enter");
  const lost=await dropMoveResponse(a);
  const throws=[[584,180],[210,115],[584,246],[226,270]];
  for (const [i,[x,y]] of throws.entries()) {
    const player=i%2===0?a:b;
    await stage(player,i+1);
    await stage(c,i+1);
    await btn(player,"Slide").waitFor();
    if(i===2) await btn(player,"Curl right").click();
    await aim(player,x,y,player===b);
    await btn(player,"Slide").click();
    if (i===1) {
      await stage(c,3);
      await c.reload();
      await stage(c,3);
      await shot(c,"curl-watching");
    }
  }
  assert.ok(lost());
  await Promise.all(pages.map(async p=>{
    await stage(p,4,"reveal");
    assert.deepEqual(await points(p),[6,0]);
    const final=await room(p,r=>r.status==="ended","Curl result");
    assert.equal(final.position.winner,1);
    assert.equal(final.night.completed,1);
  }));
  await btn(a,"Play again").click();
  await btn(b,"Play again").click();
  await Promise.all(pages.map(async p=>{
    await stage(p,1);
    const next=await room(p,r=>r.round===2,"Curl rematch");
    assert.equal(next.position.turn,2);
  }));
  await btn(b,"Slide").waitFor();
  await Promise.all(pages.map(p=>p.close()));
  console.log("Online curling passed timers, response loss, spectating, reconnect, identical scores and rematch.");
}

await run({layout,solo,local,online});
