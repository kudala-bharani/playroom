// Every page uses the shared sound-off browser harness.
import assert from "node:assert/strict";
import { btn, home, join, open, room, run, select, shot, wait } from "./board-browser.mjs";

const answers=p=>p.locator(".trivia-choice");
const picked=p=>p.locator(".trivia-choice[aria-pressed=true]");
const choose=(p,label,name)=>btn(p.getByRole("group",{name:label,exact:true}),name).click();
const question=async p=>p.locator(".trivia-sheet h2").textContent();

async function solo() {
  const p=await open();
  await home(p);
  await select(p,"Trivia Pop","solo");
  await choose(p,"Timer","Off");
  await choose(p,"Difficulty","hard");
  await btn(p,"Start game").click();
  const seen=new Set();
  let score=0;
  for(let turn=0;turn<5;turn++) {
    await answers(p).first().waitFor();
    assert.equal(await p.locator(".social-clock").count(),0);
    const topic=await question(p);
    assert.ok(!seen.has(topic));
    seen.add(topic);
    await p.keyboard.press(String(turn%4+1));
    await p.locator(".trivia-fact").waitFor();
    assert.equal(await p.locator(".trivia-choice[data-state=right]").count(),1);
    if(await p.locator(".trivia-choice[data-state=right]").nth(0).getAttribute("aria-pressed")==="true") score++;
    if(turn===1) {
      await p.reload();
      await p.locator(".trivia-fact").waitFor();
      assert.equal(await question(p),topic);
    }
    if(turn<4) await btn(p,"Next round").click();
  }
  await wait(p,".social-next",score+" of 5 correct");
  await shot(p,"trivia-solo-finish");
  await btn(p,"Play again").click();
  await wait(p,".social-ribbon","Round 1");
  assert.equal(await p.locator(".party-scores b").textContent(),"0");
  await p.close();
  console.log("Solo keyboard play passed five questions, facts, restored scores and restart.");
}

async function handoff() {
  const p=await open(true);
  await home(p);
  await select(p,"Trivia Pop","local");
  await choose(p,"People, including you","4");
  await choose(p,"Timer","15s");
  await btn(p,"Start game").click();
  let prompt;
  for(let i=0;i<4;i++) {
    await wait(p,".social-pass h2","Player "+(i+1));
    assert.equal(await p.locator(".social-clock").count(),0);
    assert.equal(await answers(p).count(),0);
    await btn(p,"Show question").tap();
    await p.locator(".social-clock").waitFor();
    prompt ??= await question(p);
    assert.equal(await question(p),prompt);
    assert.equal(await picked(p).count(),0);
    if(i===0) {
      await p.reload();
      await btn(p,"Show question").tap();
      assert.equal(await question(p),prompt);
      await shot(p,"trivia-phone-question");
    }
    await answers(p).nth(i).tap();
  }
  await p.locator(".trivia-fact").waitFor();
  assert.equal(await p.locator(".trivia-outcomes span[data-win=true]").count(),1);
  await shot(p,"trivia-four-answers");
  await btn(p,"Next round").tap();
  await wait(p,".social-pass h2","Player 2");
  await p.close();
  console.log("Private handoffs conceal choices and start the next timer after uncovering.");
}

async function mixed() {
  const [host,guest,viewer]=await Promise.all([open(true),open(),open(true)]);
  await home(host);
  await select(host,"Trivia Pop","online");
  await choose(host,"Add bots","2 bots");
  await choose(host,"Timer","Off");
  await btn(host,"Create room").click();
  await host.locator(".room-code").waitFor();
  await join(guest,host.url());
  await viewer.goto(host.url());
  await btn(viewer,"Watch instead").click();
  await wait(viewer,".social-wait","Waiting for answers");
  await answers(host).first().tap();
  await wait(host,".social-wait","Answer locked");
  const state=await room(viewer,r=>r.position.ready?.[0],"Watcher sees readiness");
  assert.deepEqual(state.position.answers,[null,null,null,null]);
  assert.equal(state.position.correct,null);
  assert.equal(state.position.fact,"");
  assert.deepEqual(state.botSeats,[3,4]);
  assert.equal(await picked(viewer).count(),0);
  assert.equal(await viewer.locator(".trivia-choice:enabled").count(),0);
  await host.reload();
  await wait(host,".social-wait","Answer locked");
  assert.equal(await picked(host).count(),1);
  await answers(guest).nth(1).click();
  await viewer.locator(".trivia-fact").waitFor();
  assert.equal(await btn(viewer,"Next round").count(),0);
  await btn(guest,"Next round").click();
  await room(host,r=>r.position.stage===2,"Next question");
  await Promise.all([host,guest,viewer].map(p=>p.close()));
  console.log("Two people and two bots answered together while a viewer saw only readiness until reveal.");
}

await run({solo,handoff,mixed});
