import assert from "node:assert/strict";
import { btn, dropMoveResponse, join, open, room, run, shot, wait } from "./board-browser.mjs";
import { start, inspect, watch } from "./party-browser.mjs";

const name="Gem Auction";
async function choose(p,n,touch=false) {
  const target=btn(p,n?"Bid "+n:"Save +2");
  if(touch) await target.tap(); else await target.click();
  const button=btn(p,n?"Lock bid · "+n:"Save coins");
  assert.ok(await button.isEnabled());
  if (touch) await button.tap(); else await button.click();
}
async function solo() {
  const p=await open();
  await start(p,name,"solo",{Gems:5,"Add bots":"3 bots",Difficulty:"hard"});
  assert.equal(await p.locator(".lot-values button").count(),8);
  assert.ok(await btn(p,"Lock bid").isDisabled());
  await inspect(p,"bid");
  for(let i=1;i<=5;i++) {
    if(i===1) {
      await p.keyboard.press("8");
      assert.equal(await btn(p,"Bid 8").getAttribute("aria-pressed"),"true");
      await btn(p,"Lock bid · 8").click();
    } else await choose(p,i===2?0:1);
    await p.locator(".lot-ledger").waitFor();
    const winner=await p.locator(".lot-ledger > h2").innerText();
    assert.ok(!winner.includes("You wins"));
    assert.equal(await p.locator(".lot-bids li").count(),4);
    if(i<5) await btn(p,"Next round").click();
  }
  await shot(p,"finished");
  await btn(p,"Play again").click();
  await wait(p,".lot-wallet","12 coins");
  await p.close();
  console.log("Solo auction with three bots, bidding, saving, reveal, totals and rematch passed.");
}

async function local() {
  const p=await open(true);
  await p.clock.install();
  await start(p,name,"local",{"People, including you":4,Timer:"15s",Difficulty:"hard"});
  for (const [seat,n] of [6,6,3,0].entries()) {
    await wait(p,".social-pass h2","Player "+(seat+1));
    assert.equal(await p.locator(".lot-bids,.lot-values").count(),0);
    await btn(p,"See the gem").tap();
    assert.ok(await btn(p,"Lock bid").isDisabled());
    if(seat===0) {
      await btn(p,"Bid 1").tap();
      await p.reload();
      await btn(p,"See the gem").tap();
      await inspect(p,"private");
      assert.ok(await btn(p,"Lock bid").isDisabled());
    }
    if(n) await choose(p,n,true);
    else await p.clock.fastForward(16000);
  }
  await wait(p,".lot-ledger h2","Player 3 wins");
  assert.equal(await p.locator(".lot-bids s").count(),2);
  await wait(p,".lot-bids li","Saved +2");
  await inspect(p,"cancel");
  await btn(p,"Next round").tap();
  await wait(p,".social-pass h2","Player 2");
  await p.close();
  console.log("Four private turns, covered reload, tied bids, timeout to save and rotating start passed.");
}

async function online() {
  const [host,guest,viewer]=await Promise.all([open(),open(true),open(true)]);
  await start(host,name,"online",{Gems:5});
  await join(guest,host.url());
  await watch(viewer,host);
  const lost=await dropMoveResponse(host);
  await choose(host,5);
  await wait(host,".lot-ledger","Bid locked · 5");
  assert.equal(lost(),true);
  await host.reload();
  await wait(host,".lot-ledger","Bid locked · 5");
  for(const p of [guest,viewer]) {
    const {position}=await room(p,r=>r.position.ready?.[0],"first private bid");
    assert.equal(position.mine,null);
    assert.deepEqual(position.bids,[]);
    assert.ok(!("sequence" in position));
    assert.deepEqual(position.wallets,[12,12]);
  }
  await choose(guest,5,true);
  await wait(viewer,".lot-ledger","No winning bid");
  await shot(viewer,"watch");
  for(let i=2;i<=5;i++) {
    await btn(guest,"Next round").tap();
    const [before]=await Promise.all([host,guest].map(p=>room(p,r=>r.position.stage===i,"next gem")));
    await Promise.all([choose(host,2),choose(guest,0,true)]);
    const {position:v}=await room(viewer,r=>r.position.stage===i && r.position.phase==="reveal","reveal");
    assert.deepEqual(v.bids,[2,0]);
    assert.equal(v.buyer,1);
    assert.deepEqual(v.wallets,[before.position.wallets[0]-2,before.position.wallets[1]+2]);
  }
  await wait(host,".social-next","You win!");
  await Promise.all([host,guest].map(p=>btn(p,"Play again").click()));
  const replay=await room(viewer,r=>r.round===2 && r.position.stage===1,"rematch");
  assert.deepEqual(replay.position.wallets,[12,12]);
  await Promise.all([host,guest,viewer].map(p=>p.close()));
  console.log("Simultaneous bids, lost replies, private reconnect, matching wallets and spectator rematch passed.");
}

await run({solo,local,online});
