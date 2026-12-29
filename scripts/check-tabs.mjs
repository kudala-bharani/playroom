import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const base=new URL("/",process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/").href;
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL ?? "chrome",args:["--mute-audio"],headless:true});
const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
await context.addInitScript(()=>{Object.defineProperty(window,"AudioContext",{value:undefined});if(location.protocol.startsWith("http"))localStorage.setItem("playroom.sound","off")});
context.setDefaultTimeout(7500);
const p=await context.newPage();
const q=await context.newPage();
let errors=[];
context.on("weberror",e=>errors.push(e.error().message));
let external=new Set();
context.on("request",req=>{if(!req.url().startsWith(base))external.add(req.url().slice(0,45))});
const pick=(p,i)=>p.locator('[data-move="'+i+'"]');
const ready=async(p)=>{await p.getByRole("button",{name:"Enable sound"}).waitFor()};
try{
 await p.goto(base);
 await ready(p);
 await p.locator(".game-card").nth(1).tap();
 await p.locator(".mode").nth(1).tap();
 await pick(p,3).dblclick({delay:20});
 await p.waitForTimeout(490);
 assert.match(await p.locator(".turn").textContent(),/Player 2/);
 assert.equal(await p.locator(".pr-drop").count(),1);
 console.log("Repeated click cannot place a second chip during a drop.");
 await p.locator(".nav-button").tap();
 await p.getByText("Leave",{exact:true}).tap();
 await p.locator(".game-card").first().tap();
 await p.locator(".mode").nth(2).tap();
 const code=await p.locator(".room-code strong").textContent();
 const link=p.url();
 await q.goto(link);
 await ready(q);
 assert.equal(await q.locator("#invite-code").inputValue(),code);
 let id;
 await q.route("**/api/rooms",async route=>{
   if (route.request().postDataJSON().action==="join"&&!id) {
     id=route.request().postDataJSON().requestId;
     const response=await route.fetch();
     assert.equal(response.status(),200);
     await route.abort("failed");
   } else {
     if(route.request().postDataJSON().action==="join")assert.equal(route.request().postDataJSON().requestId,id);
     await route.continue();
   }
 });
 await q.locator("form button").tap();
 await q.locator("[role=alert]").waitFor();
 await q.reload();
 await ready(q);
 await q.locator("form button").tap();
 await q.locator(".player-2").filter({hasText:"You"}).waitFor();
 await p.locator(".player-1").filter({hasText:"You"}).waitFor();
 await pick(p,0).tap();
 await q.locator(".turn").filter({hasText:"Your turn"}).waitFor();
 await pick(q,4).tap();
 await p.locator(".turn").filter({hasText:"Your turn"}).waitFor();
 console.log("Two tabs sharing one browser profile can recover a dropped join response, take separate seats and exchange moves.");
 await p.locator(".nav-button").tap();
 await p.getByText("Leave",{exact:true}).tap();
 await q.locator(".turn").filter({hasText:"left"}).waitFor();
 assert.deepEqual([...external],[]);
 assert.deepEqual(errors,[]);
 console.log("No third-party requests or unexpected errors.");
} finally{await browser.close()}
