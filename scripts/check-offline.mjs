// Simulate launching the installed app in a fresh, muted browser profile.
// Run against a production build. Nothing is installed on the user's device.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { gameAddress, games } from "./mobile-layout.mjs";

const base = new URL(process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/").href;
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome", headless:true, args:["--mute-audio"],
});
try {
  const context = await browser.newContext({
    viewport:{width:390,height:844}, hasTouch:true, isMobile:true, reducedMotion:"reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (!request.url().startsWith(base) || request.url().includes("/sounds/")) errors.push(request.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(window,"AudioContext",{value:undefined});
    if (location.protocol.startsWith("http")) {
      localStorage.setItem("playroom.sound","off");
      if (sessionStorage.installed) Object.defineProperty(navigator,"standalone",{value:true});
    }
  });
  await page.goto(base);
  await page.locator(".lobby").waitFor();
  const manifest = await page.evaluate(async()=>{
    const link=document.querySelector('link[rel="manifest"]').href;
    const data=await (await fetch(link)).json();
    return { root:new URL(data.scope,link).href, display:data.display, start:new URL(data.start_url,link).href };
  });
  assert.deepEqual(manifest,{root:base,display:"standalone",start:base});
  assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0);
  await page.evaluate(()=>{sessionStorage.installed="yes";});
  await page.reload();
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.active);
  assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.ready).scope),base);
  await context.setOffline(true);
  await page.reload();
  await page.getByText(/Offline · Play solo/).waitFor();
  for (const mode of ["solo","local"]) {
    for (const game of games) {
      const response=await page.goto(gameAddress(base,game,mode));
      assert.ok(response.fromServiceWorker(),game+" must open offline");
      await page.locator(".in-game main h1").first().waitFor();
      if (game==="tic") {
        await page.locator('[data-move="0"]').tap();
        await page.locator('[data-move="0"][aria-disabled=true]').waitFor();
      }
    }
    console.log(games.length+" games opened offline in "+mode+" mode.");
  }
  await context.setOffline(false);
  await page.goto(base+"?room=ABC234");
  await page.locator("#invite-code").waitFor();
  const saved = await page.evaluate(async()=>{
    const cachesForApp = (await caches.keys()).filter(name=>name.startsWith("playroom:"));
    const cached = await Promise.all(cachesForApp.map(async key=>(await (await caches.open(key)).keys()).map(r=>r.url)));
    return cached.flat();
  });
  assert.ok(saved.includes(base) && saved.some(url=>url.includes("WordMatch-")));
  assert.ok(saved.every(url=>url.startsWith(base) && !url.includes("?") && !url.includes("/api/")));
  assert.deepEqual(errors,[]);
  console.log("Verified manifest scope, online recovery, and public-assets-only storage.");
} finally { await browser.close(); }
