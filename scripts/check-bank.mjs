import assert from "node:assert/strict";
import { btn, dropMoveResponse, join, open, room, run, shot, wait } from "./board-browser.mjs";
import { start, inspect, watch } from "./party-browser.mjs";

const name="Roll or Bank";
const pot=async p=>Number(await p.locator(".bank-pot strong").textContent());

async function solo() {
  const p=await open();
  await p.clock.install();
  await start(p,name,"solo",{"Add bots":"3 bots",Rounds:3,Difficulty:"easy"});
  await inspect(p,"first-roll");
  const first=await pot(p);
  assert.ok(first>=2 && first<=6);
  await p.keyboard.press("r");
  await p.locator(".bank-spin").waitFor();
  await p.clock.fastForward(1050);
  await btn(p,"Roll again").waitFor();
  assert.ok(await pot(p)>=first);
  // From here the bots play to the end even if all people bank immediately.
  for(let stage=1;stage<=3;stage++) {
    const saved=await pot(p);
    await p.keyboard.press("b");
    for(let i=0;i<6 && await p.locator(".bank-spin").count();i++) await p.clock.fastForward(1200);
    await p.locator(".bank-payouts").waitFor();
    assert.equal(await p.locator(".bank-payouts b").first().innerText(),"+"+saved);
    if(stage<3) await btn(p,"Next round").click();
  }
  await shot(p,"solo-result");
  await btn(p,"Play again").click();
  assert.equal(await p.locator(".bank-rolls [data-filled=true]").count(),1);
  await p.close();
  console.log("Rolled and banked with three bots, including full matches and a rematch.");
}

async function local() {
  const p=await open(true);
  await p.clock.install();
  await start(p,name,"local",{"People, including you":4,Timer:"15s",Difficulty:"hard"});
  await inspect(p,"cover");
  // The clock must not run on a handoff.
  await p.clock.fastForward(40000);
  let amount;
  for (let i=1;i<=4;i++) {
    await wait(p,".social-pass h2","Player "+i);
    assert.equal(await p.locator(".bank-pot").count(),0);
    await btn(p,"See the roll").tap();
    const current=await pot(p);
    if (i===1) {
      amount=current;
      assert.ok(amount>=3);
      await p.reload();
      await btn(p,"See the roll").tap();
      assert.equal(await pot(p),amount);
      await p.clock.fastForward(16000);
    } else {
      assert.equal(current,amount);
      await btn(p,"Bank "+amount).tap();
    }
  }
  await p.locator(".bank-payouts").waitFor();
  assert.deepEqual(await p.locator(".bank-payouts b").allTextContents(),Array(4).fill("+"+amount));
  await inspect(p,"protected");
  await btn(p,"Next round").tap();
  await wait(p,".social-pass h2","Player 2");
  await p.close();
  console.log("Four people, private handoffs, timed reload and automatic banking passed.");
}

async function online() {
  const [host,guest,viewer]=await Promise.all([open(),open(true),open(true)]);
  await start(host,name,"online",{Rounds:3});
  await join(guest,host.url(),true);
  await watch(viewer,host);
  const rolled=await dropMoveResponse(host);
  await btn(host,"Roll again").click();
  await wait(host,".bank-choice h2","Roll locked");
  assert.equal(rolled(),true);
  for (const p of [viewer,guest]) {
    const r=await room(p,r=>r.position.ready?.[0],"locked choice");
    assert.equal(r.position.mine,null);
    assert.ok(!("choices" in r.position));
  }
  const opening=await pot(guest);
  await btn(guest,"Bank "+opening).tap();
  const settled=await room(host,r=>r.position.faces?.length===2,"single roll");
  assert.equal(settled.position.gains[1],opening);
  if (settled.position.phase==="decide") {
    await btn(host,"Bank "+settled.position.pot).click();
  }
  for (let stage=1;stage<=3;stage++) {
    const snapshot=await room(viewer,r=>r.position.stage===stage && r.position.phase==="reveal","round reveal");
    await Promise.all([host,guest].map(async p=>{
      const current=await room(p,r=>r.version>=snapshot.version,"player scores");
      assert.deepEqual(current.position.points,snapshot.position.points);
    }));
    if(stage===3) break;
    await btn(guest,"Next round").tap();
    await Promise.all([host,guest].map(async p=>{
      await btn(p,"Roll again").waitFor();
      await btn(p,"Bank "+await pot(p)).click();
    }));
  }
  await shot(viewer,"watch-end");
  await Promise.all([host,guest].map(p=>btn(p,"Play again").click()));
  await room(viewer,r=>r.round===2 && r.position.stage===1,"rematch");
  await Promise.all([host,guest,viewer].map(p=>p.close()));
  console.log("Lost request recovery, private choices, synced rolls, watchers and rematch passed.");
}

await run({solo,local,online});
