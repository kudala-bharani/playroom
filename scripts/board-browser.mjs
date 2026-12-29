// Run against the local development server or a production build with npm start.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright-core";
const base = new URL("/", process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/").href;
const output = process.env.SCREENSHOTS;
if (output) await mkdir(output, {recursive:true});
const desktop = await chromium.launch({channel:process.env.CHROME_CHANNEL || "chrome", headless:true, args:["--mute-audio"]});
const mobile = process.env.WEBKIT ? await webkit.launch({headless:true}) : desktop;
const errors = [];
const pages = new Set();
const rooms = new Map();
const btn = (p,name) => p.getByRole("button",{name,exact:true});
const wait = (p,selector,hasText) => p.locator(selector).filter({hasText}).first().waitFor();
async function shot(p,name) {
  if (!output) return;
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await p.screenshot({path:output+"/"+name+".png",animations:"disabled"});
}
async function open(phone=false, motion=false) {
  const p = await (phone ? mobile : desktop).newPage({
    viewport: phone ? {width:390,height:844} : {width:1280,height:800},
    isMobile:phone, hasTouch:phone, reducedMotion:motion ? "no-preference" : "reduce",
  });
  pages.add(p);
  p.setDefaultTimeout(10000);
  p.on("close",()=>{pages.delete(p);rooms.delete(p);});
  p.on("pageerror",e=>errors.push([phone?"mobile":"desktop",rooms.get(p)?.game,rooms.get(p)?.status,e.message]));
  p.on("request",r=>{
    if (!r.url().startsWith(base)) errors.push("External request "+r.url());
    if (r.url().includes("/sounds/")) errors.push("Unexpected audio fetch");
  });
  p.on("response",async res=>{
    if (res.url()!==base+"api/rooms") return;
    const response = await res.json().catch(()=>null);
    const r = res.ok() ? response : response?.room;
    if (r?.game==="sudoku" && ("solution" in r.position || "moves" in r.position))
      errors.push("Private puzzle data in room response");
    if (r?.game==="vault" && !r.position.winner && !r.position.draw &&
        (r.position.answer || (r.position.moves.length < 3 && r.position.clue))) errors.push("Early vault reveal");
    if (r?.game==="trails" && "routes" in r.position) errors.push("Word routes in room response");
    if (r?.game==="lines" && ("deal" in r.position || "draws" in r.position)) errors.push("Private card supply");
    if ((r?.game==="quiz" || r?.game==="angle") && "seed" in r.position) errors.push("Private challenge seed");
    if (r?.game==="hangman" && ("spots" in r.position || "word" in r.position ||
        (!r.position.winner && !r.position.draw && r.position.answer))) errors.push("Private word data in room response");
    if (r?.game==="memory") {
      const { position } = r;
      if ("cards" in position || "moves" in position || position.faces.some((face,i)=>
          (face>=0) !== (!!position.owners[i] || position.open.includes(i)))) errors.push("Private card data in room response");
    }
    const prior = rooms.get(p);
    if (r?.unchanged) {
      if (prior?.night && prior.version===r.version) {
        const members=prior.night.members.map((m,i)=>({...m,online:r.members[i]}));
        const online=prior.online.map((_,i)=>prior.botSeats?.includes(i+1) ||
          !!members.find(m=>m.id===prior.night.seats[i])?.online);
        rooms.set(p,{...prior,night:{...prior.night,members},online});
      }
      return;
    }
    // A retried move may encounter the committed board as a conflict response.
    if (r?.game && (!prior || prior.code!==r.code || r.version>=prior.version)) rooms.set(p,r);
  });
  await p.addInitScript(()=>{
    Object.defineProperty(window,"AudioContext",{value:undefined});
    if (location.protocol.startsWith("http")) localStorage.setItem("playroom.sound","off");
  });
  return p;
}
async function home(p) {
  await p.goto(base);
  await btn(p,"Enable sound").waitFor();
  await p.evaluate(()=>document.fonts.ready);
  assert.deepEqual(await p.locator(".game-card strong").allTextContents(), ["Tic-Tac-Toe","Four in a Row","Ludo","Chess","Dots & Boxes","Pocket Curling","Roll or Bank","Color Conquest","Gem Auction","Word Sprint","Echo Tiles","Sketch Relay","Trivia Pop","Odd Signal","In Sync","Mancala","Memory Match","Snake","Sudoku","Word Vault","Word Trails","Snakes & Ladders","Hangman","Merge 2048","Angle Quest","Brain Blitz","Wild Lines","Road Rally","Checkers","Reversi"]);
}
async function select(p,title,mode) {
  await btn(p,"Play "+title).click();
  await p.locator(".mode").nth({solo:0,local:1,online:2}[mode]).click();
}
async function restart(p) {
  await btn(p,"Restart").click();
  await btn(p.getByRole("dialog"),"Restart").click();
  await p.getByRole("dialog").waitFor({state:"hidden"});
}
async function room(p,test,label) {
  const until=Date.now()+14000;
  while (Date.now()<until) {
    const current=rooms.get(p);
    if (current && test(current)) return current;
    await p.waitForTimeout(50);
  }
  const state=rooms.get(p);
  throw new Error(label+" timed out at version "+state?.version+", status "+state?.status+", turn "+state?.position.turn);
}
async function join(p,link,byCode=false) {
  const code=new URL(link).searchParams.get("room");
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);
  if (byCode) {
    await home(p);
    await btn(p,"Join room").click();
    await p.locator("#invite-code").fill(code.toLowerCase());
  } else {
    await p.goto(link);
    await btn(p,"Enable sound").waitFor();
  }
  await p.locator("#invite-code").waitFor();
  assert.equal(await p.locator("#invite-code").inputValue(),code);
  await p.locator(".join-form button").click();
  return room(p,r=>r.code===code,"guest");
}
async function leaveRoom(host,...guests) {
  await host.locator(".nav-button").click();
  await btn(host,"Leave").click();
  await btn(host,"Play Chess").waitFor();
  await Promise.all(guests.map(async guest=>{
    await wait(guest,".strategy-notice","Room closed");
    await guest.locator(".nav-button").click();
    await btn(guest,"Play Chess").waitFor();
  }));
}
async function rematch(players,number) {
  await Promise.all(players.map(async p=>{
    await btn(p,"Play again").click();
    await wait(p,".strategy-title","Round "+number);
    const state=await room(p,r=>r.round===number,"rematch");
    assert.equal(state.status,"playing");
    assert.equal(state.position.starter,1+(number-1)%(state.count||2));
  }));
}
async function dropMoveResponse(p) {
  let lost=false;
  await p.route("**/api/rooms",async route=>{
    if (!lost && route.request().postDataJSON()?.action==="move") {
      lost=true;
      const first=await route.fetch();
      assert.equal(first.status(),200);
      await route.abort("connectionreset");
    } else await route.continue();
  });
  return ()=>lost;
}

export async function run(cases) {
  const requested=process.argv.slice(2);
  try {
    for (const name of requested.length ? requested : Object.keys(cases)) {
      assert.ok(cases[name],"Unknown case "+name);
      await cases[name]();
      assert.deepEqual(errors,[]);
    }
  } catch(error) {
    let n=0;
    for (const p of pages) await shot(p,"error-"+n++).catch(()=>{});
    throw error;
  } finally {
    if (mobile!==desktop) await mobile.close();
    await desktop.close();
  }
}

export { open, shot, btn, wait, home, select, restart, room, rooms, join, leaveRoom, rematch, dropMoveResponse };
