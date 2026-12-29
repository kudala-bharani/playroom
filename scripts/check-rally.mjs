import assert from "node:assert/strict";
import { createMerge, mergeTick, mergeTilt } from "../lib/merge.js";
import { RALLY_STEPS, rallyRow } from "../lib/rally.js";
import { screens } from "./screen-sizes.mjs";
import {
  open, shot, btn, wait, home, join, room, restart, rematch, leaveRoom, dropMoveResponse, run,
} from "./board-browser.mjs";

const games = { rally:"Road Rally", merge:"Merge 2048" };
const defaults = { rally:"Classic", merge:"2048" };
const frame = (p,game) => p.locator("."+game+"-frame");
const ticks = async (p,game) => Number(await frame(p,game).getAttribute("data-ticks"));
const saved = (p,game) => p.evaluate(name=>JSON.parse(sessionStorage.getItem("playroom."+name)),game);
const scores = p => p.locator(".duel-player b").evaluateAll(nodes=>nodes.map(n=>Number(n.textContent)));
const waitTicks = (p,game,minimum) => p.waitForFunction(([game,n])=>
  Number(document.querySelector("."+game+"-frame")?.dataset.ticks)>=n,[game,minimum]);

async function begin(p,game,mode,setting = defaults[game]) {
  await home(p);
  await btn(p,"Play "+games[game]).click();
  const chosen = p.locator(".segments [aria-pressed=true]");
  assert.equal(await chosen.textContent(),defaults[game]);
  await btn(p,setting).click();
  assert.equal(await chosen.textContent(),setting);
  await p.locator(".mode").nth({ solo:0, local:1, online:2 }[mode]).click();
  const param = game==="rally" ? "speed" : "target";
  if (mode==="online") {
    await p.locator(".room-code").waitFor();
    const state = await room(p,r=>r.game===game && r.status==="waiting","new room");
    assert.equal(String(state.position[param]),setting.toLowerCase());
  } else {
    await frame(p,game).waitFor();
    assert.equal(new URL(p.url()).searchParams.get(param),setting.toLowerCase());
  }
}

async function reload(p,game) {
  await p.reload();
  await btn(p,"Enable sound").waitFor();
  await frame(p,game).waitFor();
}

async function swipe(p,game,dx,dy) {
  const box = await frame(p,game).boundingBox();
  const x = box.x+box.width/2, y = box.y+box.height/2;
  await p.mouse.move(x,y);
  await p.mouse.down();
  await p.mouse.move(x + dx*box.width, y + dy*box.height,{steps:3});
  await p.mouse.up();
}

async function checkSizes(p) {
  await p.evaluate(()=>document.fonts.ready);
  const problems=[];
  for (const [width,height] of screens) {
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(()=>{
      const errors = [];
      const box = s=>document.querySelector(s).getBoundingClientRect();
      const overlap = (a,b)=>a.left<b.right-.5 && b.left<a.right-.5 && a.top<b.bottom-.5 && b.top<a.bottom-.5;
      const selectors = [".brand","nav",".strategy-title",".strategy-stage",".strategy-rail"];
      for (const [i,s] of selectors.entries()) {
        const r=box(s);
        if (r.top<-.5 || r.left<-.5 || r.bottom>innerHeight+1 || r.right>innerWidth+1) {
          errors.push(s+" offscreen "+Math.round(r.bottom-innerHeight));
        }
        for (const other of selectors.slice(0,i)) if (overlap(r,box(other))) errors.push(s+" overlaps "+other);
      }
      const outer = box(".strategy-stage"), board = box(".rally-frame,.merge-frame");
      if (Math.abs(board.height-board.width)>1 || Math.abs(board.height-outer.height)>1 ||
          Math.abs(board.width-outer.width)>1 || board.width<204) errors.push("stretched board");
      for (const el of document.querySelectorAll(".strategy-tools,.duel-player,.strategy-rail,.merge-power,.rally-pad,.merge-pad")) {
        if (el.scrollWidth>el.clientWidth+1) errors.push(el.className+" overflows");
      }
      return errors;
    });
    if (issues.length) problems.push([width,height,issues]);
  }
  return problems;
}

async function layout() {
  const failures = [];
  for (const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const p=await open(phone);
    const suffix = phone ? "-phone" : "";
    for (const game of Object.keys(games)) for (const mode of ["solo","local","online"]) {
      await begin(p,game,mode);
      let guest;
      if (mode==="online") {
        guest = await open(!phone);
        await join(guest,p.url());
        await frame(p,game).waitFor();
      }
      await shot(p,game+"-"+mode+suffix);
      const problems = await checkSizes(p);
      if (problems.length) {
        const record = [game,mode,phone ? "mobile" : "desktop",problems];
        console.log(JSON.stringify(record));
        failures.push(record);
      }
      await p.setViewportSize(phone ? {width:390,height:844} : {width:1280,height:800});
      if (guest) {
        await leaveRoom(p,guest);
        await guest.close();
      }
    }
    await p.close();
  }
  assert.deepEqual(failures,[]);
  console.log("Both arcade boards fit "+screens.length+" viewport sizes in solo, same-device and online play.");
}

const arrows = ["ArrowUp","ArrowRight","ArrowDown","ArrowLeft"];
const dirNames = ["up","right","down","left"];
const tiles = p=>p.locator(".merge-draw .merge-tile").evaluateAll(nodes=>{
  const grid=Array(16).fill(0);
  for(const node of nodes)grid[Number(node.dataset.cell)]=Number(node.dataset.value);
  return grid;
});

async function move(p,dir,by="key") {
  if (by==="key") await p.keyboard.press(arrows[dir]);
  else if (by==="letter") await p.keyboard.press("wdsa"[dir]);
  else if (by==="swipe") await swipe(p,"merge",[0,.24,0,-.24][dir],[-.24,0,.24,0][dir]);
  else if (by==="tap") await btn(p,"Slide "+dirNames[dir]).tap();
  else await btn(p,"Slide "+dirNames[dir]).click();
}

// Drive the visible game through the same public controls as a player, and
// compare every resulting board and score to an independent engine replay.
async function mergeRun(p,start,options={}) {
  const { to=Infinity,methods=[],snap,pass=false,watch=false } = options;
  let current=start;
  while (!current.over && current.ticks<to) {
    const rate = r=>r.won ? 1e8 : (r.over?-500:0) + r.tiles.filter(x=>!x).length*30 +
      r.chain*70 + Math.max(...r.tiles)*1.3 + r.score/40;
    const next=[0,1,2,3].map(d=>mergeTick(current,d));
    const best=next.filter(Boolean).sort((a,b)=>rate(b)-rate(a))[0];
    await move(p,next.indexOf(best),methods[current.ticks]);
    current=best;
    if (current.over && (pass || watch)) break;
    assert.equal(await ticks(p,"merge"),current.ticks);
    assert.deepEqual(await tiles(p),current.tiles);
    assert.equal(Number(await frame(p,"merge").getAttribute("data-score")),current.score);
    if (current.ticks===28 && snap) await shot(p,snap);
  }
  return current;
}

async function modal(p,game) {
  await btn(p,"How to play").click();
  await p.getByRole("dialog").waitFor();
  const n=await ticks(p,game);
  await p.keyboard.press("ArrowLeft");
  if(game==="rally")await p.waitForTimeout(180);
  assert.equal(await ticks(p,game),n);
  await btn(p,"Close").click();
}

async function merge() {
  const solo=await open(false,true);
  await begin(solo,"merge","solo","512");
  await modal(solo,"merge");
  const initial=createMerge((await saved(solo,"merge")).seed,512,1,true).runs[0];
  const first=await mergeRun(solo,initial,{to:6,methods:["key","letter","click","swipe"]});
  assert.equal(first.ticks,6);
  await reload(solo,"merge");
  assert.deepEqual(await tiles(solo),first.tiles);
  await solo.locator(".nav-button").click();
  await btn(solo,"Close").click();
  await restart(solo);
  assert.equal(await ticks(solo,"merge"),0);
  const fresh=createMerge((await saved(solo,"merge")).seed,512,1,true).runs[0];
  assert.notEqual(fresh.seed,initial.seed);
  const final=await mergeRun(solo,fresh,{snap:"merge-charged"});
  await btn(solo,"Play again").waitFor();
  assert.equal(await solo.evaluate(()=>Number(localStorage.getItem("playroom.merge.best.512"))),final.score);
  await shot(solo,"merge-result");
  await btn(solo,"Play again").click();
  assert.equal(await ticks(solo,"merge"),0);
  await solo.close();

  const phone=await open(true);
  await begin(phone,"merge","local","1024");
  const opening=createMerge((await saved(phone,"merge")).seed,1024).runs[0];
  let stage=await mergeRun(phone,opening,{to:5,methods:["tap","swipe","tap","letter"]});
  for(let i=0; i<8; i++){
    const blocked=arrows.findIndex((_,dir)=>!mergeTilt(stage.tiles,dir));
    if(blocked!==-1) {
      await move(phone,blocked);
      await wait(phone,".strategy-notice","Try another way");
      assert.equal(await ticks(phone,"merge"),stage.ticks);
      break;
    }
    stage=await mergeRun(phone,stage,{to:stage.ticks+1});
  }
  const one=await mergeRun(phone,stage,{pass:true,snap:"merge-chain-phone"});
  await btn(phone,"Start as Player 2").waitFor();
  assert.deepEqual(await scores(phone),[one.score,0]);
  await phone.keyboard.press("ArrowDown");
  assert.equal(await ticks(phone,"merge"),0);
  await reload(phone,"merge");
  await shot(phone,"merge-pass-phone");
  await btn(phone,"Start as Player 2").tap();
  assert.deepEqual(await tiles(phone),opening.tiles);
  const two=await mergeRun(phone,opening);
  assert.deepEqual(two,one);
  await wait(phone,".strategy-notice","tie");
  assert.deepEqual(await scores(phone),[one.score,two.score]);
  await btn(phone,"Play again").tap();
  await wait(phone,".strategy-title","Round 2");
  await wait(phone,".strategy-notice","Player 2");
  await phone.close();
  console.log("Merge slides, swipes, power, handoff, replay, reload, settings and best score passed.");
}

async function mergeOnline() {
  const a=await open(), b=await open(true,true);
  await begin(a,"merge","online");
  const guest=await join(b,a.url(),true);
  await Promise.all([a,b].map(p=>frame(p,"merge").waitFor()));
  const fresh=guest.position.runs[0];
  assert.deepEqual(await tiles(a),await tiles(b));
  const lost=await dropMoveResponse(a);
  const [one,two]=await Promise.all([mergeRun(a,fresh,{to:7}),mergeRun(b,fresh,{to:4})]);
  await room(a,r=>r.position.runs[0].ticks===7 && r.position.runs[1].ticks===4,"both runs");
  assert.equal(lost(),true);
  await reload(a,"merge");
  assert.deepEqual(await tiles(a),one.tiles);
  const end=await mergeRun(a,one,{watch:true});
  await room(a,r=>r.position.runs[0].over,"first finish");
  await wait(a,".strategy-notice","Friend’s run");
  await a.waitForFunction(()=>document.querySelector(".merge-frame").dataset.ticks==="4");
  assert.deepEqual(await tiles(a),two.tiles);
  await shot(a,"merge-watching");
  const last=await mergeRun(b,two);
  assert.deepEqual(end,last);
  await Promise.all([a,b].map(p=>wait(p,".strategy-notice","tie")));
  assert.deepEqual(await scores(a),[end.score,last.score]);
  assert.deepEqual(await scores(b),await scores(a));
  await rematch([a,b],2);
  assert.equal(await ticks(a,"merge"),0);
  assert.deepEqual(await tiles(a),await tiles(b));
  await leaveRoom(a,b);
  await a.close();
  await b.close();
  console.log("Merge online play, concurrent inputs, missed response, spectating and rematch passed.");
}

async function changeLane(p,to) {
  const from=Number(await frame(p,"rally").getAttribute("data-lane"));
  for (let i=0; i<Math.abs(to-from); i++) await p.keyboard.press(to>from ? "d" : "a");
}

async function drive(p,seed,options={}) {
  const { first=0,stars=1,ending=true }=options;
  if (!first) await btn(p,"Start").click();
  for (let row=first; row<stars+(ending ? 3 : 0); row++) {
    const course = rallyRow(seed,row);
    await changeLane(p,row<stars ? course.star : course.traffic[0]);
    if (row<stars+2) await waitTicks(p,"rally",(row+1)*RALLY_STEPS);
  }
}

async function rally() {
  const solo=await open(false,true);
  await begin(solo,"rally","solo","Turbo");
  await solo.keyboard.press("Space");
  await waitTicks(solo,"rally",2);
  await solo.keyboard.press("ArrowLeft");
  await solo.locator(".rally-frame[data-lane='0']").waitFor();
  await swipe(solo,"rally",.33,0);
  await solo.locator(".rally-frame[data-lane='2']").waitFor();
  await solo.keyboard.press("p");
  await btn(solo,"Resume").waitFor();
  const paused=await ticks(solo,"rally");
  await solo.waitForTimeout(190);
  assert.equal(await ticks(solo,"rally"),paused);
  await reload(solo,"rally");
  assert.equal(await ticks(solo,"rally"),paused);
  await btn(solo,"Resume").click();
  await waitTicks(solo,"rally",paused+1);
  await modal(solo,"rally");
  await btn(solo,"Resume").waitFor();
  await restart(solo);
  const seed=(await saved(solo,"rally")).seed;
  await drive(solo,seed,{stars:3,ending:false});
  await shot(solo,"rally-speed");
  await drive(solo,seed,{first:3,stars:3});
  await wait(solo,".strategy-notice","Out of hearts");
  assert.equal(await frame(solo,"rally").getAttribute("data-score"),"75");
  assert.equal(await solo.evaluate(()=>localStorage.getItem("playroom.rally.best.turbo")),"75");
  await shot(solo,"rally-result");
  await btn(solo,"Play again").click();
  assert.equal(await ticks(solo,"rally"),0);

  // Restore a legitimate late-game replay to test all forty gates, the
  // final checkpoint and the personal best without sleeping through a lap.
  const restored = await saved(solo,"rally");
  let lane=1;
  for (let row=0; row<38; row++) {
    const star=rallyRow(restored.seed,row).star;
    for(let step=0; step<RALLY_STEPS; step++) {
      lane+=Math.sign(star-lane);
      restored.paths[0]+=lane;
    }
  }
  await solo.evaluate(value=>sessionStorage.setItem("playroom.rally",JSON.stringify(value)),restored);
  await reload(solo,"rally");
  assert.equal(await ticks(solo,"rally"),38*RALLY_STEPS);
  await btn(solo,"Resume").click();
  await drive(solo,restored.seed,{first:38,stars:40,ending:false});
  await wait(solo,".strategy-notice","Finish line");
  assert.equal(await frame(solo,"rally").getAttribute("data-score"),"1370");
  await shot(solo,"rally-finish");
  await solo.close();

  const phone=await open(true);
  await begin(phone,"rally","local","Turbo");
  await frame(phone,"rally").tap();
  await waitTicks(phone,"rally",1);
  await btn(phone,"Steer right").tap();
  await phone.locator(".rally-frame[data-lane='2']").waitFor();
  await btn(phone,"Pause").tap();
  await restart(phone);
  const common=(await saved(phone,"rally")).seed;
  await drive(phone,common);
  await wait(phone,".strategy-notice","Player 2 is up");
  await shot(phone,"rally-pass-phone");
  assert.deepEqual(await scores(phone),[15,0]);
  await phone.keyboard.press("ArrowLeft");
  assert.equal(await ticks(phone,"rally"),0);
  await reload(phone,"rally");
  await drive(phone,common);
  await wait(phone,".strategy-notice","tie");
  assert.deepEqual(await scores(phone),[15,15]);
  await btn(phone,"Play again").tap();
  await wait(phone,".strategy-title","Round 2");
  await wait(phone,".strategy-notice","Player 2");
  await phone.close();
  console.log("Rally timing, swipes, keyboard, pause, scores, handoff and replay passed.");
}

async function rallyOnline() {
  const a=await open(), b=await open(true,true);
  await begin(a,"rally","online","Turbo");
  const guest=await join(b,a.url());
  await Promise.all([a,b].map(p=>frame(p,"rally").waitFor()));
  const seed=guest.position.seed;
  const lost=await dropMoveResponse(a);
  const pauseGuest = async () => {
    await drive(b,seed,{stars:1,ending:false});
    await btn(b,"Pause").click();
  };
  await Promise.all([drive(a,seed),pauseGuest()]);
  const paused=await ticks(b,"rally");
  await room(b,r=>r.position.runs[1].ticks===paused,"paused tail");
  await wait(a,".strategy-notice","Run complete");
  assert.equal(lost(),true);
  await a.locator(".rally-frame[data-watch='true']").waitFor();
  await shot(a,"rally-watching");
  await reload(b,"rally");
  assert.equal(await ticks(b,"rally"),paused);
  await btn(b,"Resume").click();
  const row=Math.floor(paused/RALLY_STEPS);
  await drive(b,seed,{first:row,stars:row+2});
  await Promise.all([a,b].map(p=>btn(p,"Play again").waitFor()));
  assert.deepEqual(await scores(a),await scores(b));
  assert.ok((await scores(b))[1]>(await scores(b))[0]);
  await rematch([a,b],2);
  await leaveRoom(a,b);
  await a.close();
  await b.close();
  console.log("Rally concurrent online play, missed response, pause, spectating, recovery and rematch passed.");
}

await run({merge,mergeOnline,rally,rallyOnline,layout});
