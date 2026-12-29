// The shared browser harness mutes all contexts before loading Playroom.
import assert from "node:assert/strict";
import { btn, home, join, open, room, run, select, shot, wait } from "./board-browser.mjs";
import { sprintError, sprintPoints } from "../lib/sprint.js";
import { sprintFamiliar, sprintLexicon } from "../lib/sprintWords.js";

const choose = (p,label,name) => btn(p.getByRole("group",{name:label,exact:true}),name).click();
const tile = (p,c) => p.locator('.sprint-tile[data-letter="'+c+'"]');
const rack = async p => (await p.locator(".sprint-tile").allTextContents()).join("");
const found = p => p.locator(".sprint-bank .sprint-words > span");

async function options(p,level="medium") {
  await p.locator(".sprint-write").waitFor();
  const letters = await rack(p);
  const gold = (await p.locator(".sprint-tile[data-gold=true]").allTextContents()).join("");
  assert.equal(letters.length,6);
  assert.equal(gold.length,Number(level==="hard"));
  return sprintFamiliar.filter(word=>!sprintError({level,rack:letters,gold},word));
}

async function finish(p,local=false) {
  await btn(p,"Finish").click();
  await btn(p,local ? "Finish turn" : "Finish round").click();
}

async function tap(p,word) {
  for (const c of word) await tile(p,c).tap();
  await btn(p,"Add word").tap();
  await wait(p,".sprint-bank",word);
}

async function trace(p,word) {
  for (let i=0;i<word.length;i++) {
    const {x,y,width,height} = await tile(p,word[i]).boundingBox();
    await p.mouse.move(x+width/2,y+height/2,{steps:5});
    if (!i) await p.mouse.down();
  }
  await p.mouse.up();
  await wait(p,".sprint-bank",word);
}

async function solo() {
  const p = await open();
  await home(p);
  await btn(p,"Play Word Sprint").scrollIntoViewIfNeeded();
  await shot(p,"sprint-card");
  await select(p,"Word Sprint","solo");
  await choose(p,"Timer","Off");
  await btn(p,"Start game").click();
  const choices = await options(p);
  const first = choices.find(w=>w.length===6);
  const second = choices.find(w=>w.length<6);
  assert.equal(await p.locator(".social-clock").count(),0);
  await shot(p,"sprint-desktop");
  await p.keyboard.type(first[0]+first[0]);
  await wait(p,".sprint-tip","each tile once");
  await p.keyboard.press("Backspace");
  await p.keyboard.type(first.toLowerCase());
  await shot(p,"sprint-draft");
  await p.keyboard.press("Enter");
  await wait(p,".sprint-bank",first);
  await p.keyboard.type(first);
  await p.keyboard.press("Enter");
  await wait(p,".sprint-tip","Already found");
  await p.keyboard.press("Escape");
  assert.equal(await found(p).count(),1);
  const initial = await rack(p);
  await btn(p,"Shuffle letters").click();
  assert.notEqual(await rack(p),initial);
  await trace(p,second);
  assert.equal(await found(p).count(),2);
  await p.reload();
  await wait(p,".sprint-bank",second);
  await btn(p,"Finish").click();
  await btn(p,"Keep playing").click();
  await finish(p);
  const score = 5+sprintPoints(second);
  await wait(p,".sprint-result h2",score+" points · Best "+score);
  await shot(p,"sprint-record");
  await btn(p,"Play again").click();
  await p.locator(".sprint-write").waitFor();
  assert.equal(await found(p).count(),0);
  await p.close();
  console.log("Keyboard, tracing, duplicate rejection, shuffle, saved words and personal best passed.");
}

async function handoff() {
  const p = await open(true);
  await home(p);
  await select(p,"Word Sprint","local");
  await choose(p,"People, including you","4");
  await choose(p,"Difficulty","hard");
  await choose(p,"Rounds","3");
  await btn(p,"Start game").click();
  let choices;
  for (let i=0;i<4;i++) {
    await wait(p,".social-pass h2","Player "+(i+1));
    assert.equal(await p.locator(".sprint-tile,.social-clock,.sprint-words").count(),0);
    await btn(p,"Show letters").tap();
    const words = await options(p,"hard");
    choices ??= words;
    assert.deepEqual(words,choices);
    await p.locator(".social-clock").waitFor();
    assert.equal(await found(p).count(),0);
    if (!i) {
      await shot(p,"sprint-phone");
      for (const [width,height] of [[320,568],[568,320],[390,844]]) {
        await p.setViewportSize({width,height});
        const bounds = await btn(p,"Add word").boundingBox();
        assert.ok(bounds.y+bounds.height<=height,JSON.stringify({bounds,width,height}));
        const wheel = await p.locator(".sprint-wheel").boundingBox();
        assert.ok(wheel.y+wheel.height<=height,JSON.stringify({wheel,width,height}));
        assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
        await shot(p,"sprint-width-"+width);
      }
    }
    await tap(p,choices[i]);
    if (!i) {
      await p.reload();
      await btn(p,"Show letters").waitFor();
      assert.equal(await p.locator(".sprint-tile,.sprint-words").count(),0);
      await btn(p,"Show letters").tap();
      await wait(p,".sprint-bank",choices[i]);
    }
    await finish(p,true);
  }
  await p.locator(".sprint-tabs").waitFor();
  for (let i=0;i<4;i++) {
    await p.locator(".sprint-tabs button").nth(i).tap();
    await wait(p,".sprint-found",choices[i]);
    assert.equal(await p.locator(".sprint-found b").textContent(),"+"+(sprintPoints(choices[i])+1));
  }
  await shot(p,"sprint-four-players");
  await btn(p,"Next round").tap();
  await wait(p,".social-pass h2","Player 2");
  await p.close();
  console.log("Four private turns, reload covers, touch targets and phone results passed.");
}

async function timed() {
  const p = await open(true);
  await p.clock.install();
  await home(p);
  await select(p,"Word Sprint","solo");
  await choose(p,"Difficulty","easy");
  await choose(p,"Timer","30s");
  await choose(p,"Add bots","3 bots");
  await btn(p,"Start game").click();
  await options(p,"easy");
  const letters = await rack(p);
  await tap(p,[...sprintLexicon].find(w=>w.length===3 && [...w].every(c=>letters.includes(c))));
  await p.clock.fastForward(31000);
  await p.locator(".sprint-result").waitFor();
  assert.equal(await p.locator(".sprint-tabs button").count(),4);
  await p.close();
  console.log("Three bots, short words and automatic timer scoring passed.");
}

async function mixed() {
  const [host,guest,viewer]=await Promise.all([open(true),open(),open(true)]);
  await home(host);
  await select(host,"Word Sprint","online");
  await choose(host,"Timer","Off");
  await choose(host,"Add bots","2 bots");
  await btn(host,"Create room").click();
  await host.locator(".room-code").waitFor();
  await join(guest,host.url());
  await viewer.goto(host.url());
  await btn(viewer,"Watch instead").click();
  await wait(viewer,".sprint-watch","Watching live");
  const [first,second]=await options(host);
  await tap(host,first);
  await guest.keyboard.type(second);
  await guest.keyboard.press("Enter");
  await wait(guest,".sprint-bank",second);
  const r=await room(viewer,r=>r.position.counts?.every(n=>n>0),"Watcher sees progress");
  assert.deepEqual(r.position.lists,[[],[],[],[]]);
  assert.deepEqual(r.position.examples,[]);
  assert.equal(await viewer.locator(".sprint-tile:enabled").count(),0);
  await shot(viewer,"sprint-viewer");
  await finish(host);
  await wait(host,".sprint-watch","Words locked in");
  await host.reload();
  await wait(host,".sprint-watch","Words locked in");
  await finish(guest);
  for (const p of [host,guest,viewer]) {
    const end=await room(p,r=>r.position.phase==="reveal","Revealed words");
    assert.deepEqual(end.position.lists.slice(0,2),[[first],[second]]);
    await p.locator(".sprint-result").waitFor();
    await p.close();
  }
  console.log("Simultaneous online play, two bots, private lists, reload and spectator reveal passed.");
}

async function fullRoom() {
  const host=await open(true);
  await home(host);
  await select(host,"Word Sprint","online");
  await choose(host,"People, including you","8");
  await choose(host,"Timer","Off");
  await btn(host,"Create room").click();
  await host.locator(".room-code").waitFor();
  const players=[host];
  while (players.length<8) {
    const guest=await open();
    await join(guest,host.url());
    players.push(guest);
  }
  const choices=await options(host);
  await Promise.all(players.map(async(p,i)=>{
    await p.locator(".sprint-write").waitFor();
    await p.keyboard.type(choices[i]);
    await p.keyboard.press("Enter");
    await wait(p,".sprint-bank",choices[i]);
  }));
  await Promise.all(players.map(p=>finish(p)));
  const state=await room(host,r=>r.position.phase==="reveal","Eight-player scores");
  assert.equal(state.position.count,8);
  assert.deepEqual(state.position.gains,choices.slice(0,8).map(w=>sprintPoints(w)+1));
  await host.locator(".sprint-tabs").waitFor();
  assert.equal(await host.locator(".sprint-tabs button").count(),8);
  await host.locator(".sprint-tabs button").last().tap();
  await wait(host,".sprint-found",choices[7]);
  await shot(host,"sprint-eight");
  await Promise.all(players.map(p=>p.close()));
  console.log("Eight independent clients entered words, finished concurrently and shared one scoreboard.");
}

await run({solo,handoff,timed,mixed,fullRoom});
