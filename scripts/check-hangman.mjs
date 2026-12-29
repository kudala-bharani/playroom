import assert from "node:assert/strict";
import { fit } from "./brain-layout.mjs";
import { screens } from "./screen-sizes.mjs";
import {
  open, home, select, btn, wait, shot, run, room, join, rematch, leaveRoom, dropMoveResponse,
} from "./board-browser.mjs";

const word = p => p.locator("#secret-word");
const clue = p => p.locator("#word-clue");
const lock = p => btn(p,"Lock in word");
const ready = p => btn(p,"I’m ready");
const scores = p => p.locator(".word-players b").evaluateAll(els=>els.map(el=>Number(el.textContent)));
const saved = p => p.evaluate(()=>JSON.parse(sessionStorage.getItem("playroom.hangman")));
const notice = (p,text) => wait(p,".strategy-notice",text);
const answer = p => p.locator(".hang-word span").allTextContents().then(letters=>letters.join(""));
const click = (button,phone) => phone ? button.tap() : button.click();

async function setup(p,mode,count) {
  await home(p);
  await select(p,"Hangman",mode);
  assert.equal(await btn(p,"2").getAttribute("aria-pressed"),"true");
  if(count!==2)await btn(p,String(count)).click();
  assert.equal(await p.locator(".lineup > span").count(),count);
  if (mode==="online") {
    await btn(p,"Create room").click();
    const r=await room(p,s=>s.game==="hangman" && s.status==="waiting","empty room");
    assert.equal(r.count,count);
    assert.equal(r.position.phase,"setting");
    assert.equal(r.position.letters,"");
  } else {
    await btn(p,"Start game").click();
    await word(p).waitFor();
    assert.equal(new URL(p.url()).search,"?game=hangman&mode=local&players="+count);
  }
}

async function reload(p) {
  await p.reload();
  await btn(p,"Enable sound").waitFor();
  await p.locator(".secret-match").waitFor();
}

async function noSecret(p,secret) {
  assert.equal(await word(p).count(),0);
  assert.equal(await clue(p).count(),0);
  assert.equal(await p.evaluate(text=>[
    document.querySelector("main").outerHTML,location.href,JSON.stringify(history.state),
    JSON.stringify(sessionStorage),JSON.stringify(localStorage),
  ].some(part=>part?.toUpperCase().includes(text)),secret.toUpperCase()),false);
}

async function local(count,phone) {
  const p=await open(phone,true);
  const label="local-"+count;
  await setup(p,"local",count);
  await notice(p,"Player 1");
  assert.equal(await word(p).getAttribute("type"),"password");
  await lock(p).click();
  await wait(p,"[role=alert]","Enter a word");
  await word(p).fill("secret word");
  await word(p).press("Enter");
  await wait(p,"[role=alert]","A–Z");
  await word(p).fill("a".repeat(21));
  await lock(p).click();
  await wait(p,"[role=alert]","20");
  await word(p).fill("RaCCoOn");
  await clue(p).fill("a R A C C O O N");
  await lock(p).click();
  await wait(p,"[role=alert]","Leave the secret word");
  await clue(p).fill("Striped tail");
  await click(btn(p,"Show word"),phone);
  assert.equal(await word(p).getAttribute("type"),"text");
  await p.keyboard.press("Escape");
  await btn(p,"Show word").waitFor();
  assert.equal(await word(p).getAttribute("type"),"password");
  await click(btn(p,"Show word"),phone);
  await click(btn(p,"Hide word"),phone);
  assert.equal(await word(p).getAttribute("type"),"password");
  await click(btn(p,"Show word"),phone);
  await clue(p).focus();
  await btn(p,"Show word").waitFor();
  assert.equal(await word(p).getAttribute("type"),"password");
  assert.doesNotMatch(JSON.stringify(await saved(p)),/RACCOON|party/i);
  await btn(p,"All games").click();
  await btn(p,"Keep playing").click();
  assert.equal(await word(p).inputValue(),"RaCCoOn");
  await shot(p,label+"-entry");
  if (phone)await lock(p).tap();
  else await word(p).press("Enter");
  await notice(p,"Pass to Player 2");
  await noSecret(p,"RACCOON");
  await p.keyboard.press("X");
  assert.deepEqual((await saved(p)).position.moves,[]);
  await shot(p,label+"-pass");
  await reload(p);
  await ready(p).waitFor();
  await noSecret(p,"RACCOON");
  await click(ready(p),phone);
  await notice(p,"Player 2’s turn");
  assert.equal(await p.locator(".hang-word h3").innerText(),"Striped tail");
  assert.equal(await answer(p),"");
  await noSecret(p,"RACCOON");
  await btn(p,"How to play").click();
  await p.keyboard.press("Z");
  await btn(p,"Got it").click();
  assert.deepEqual((await saved(p)).position.moves,[]);
  await btn(p,"New word").click();
  await btn(p,"Keep playing").click();
  await p.keyboard.press("o");
  await p.keyboard.press("o");
  assert.equal(await answer(p),"OO");
  assert.equal((await saved(p)).position.letters,"____OO_");
  assert.deepEqual((await saved(p)).position.moves,["O"]);
  await p.keyboard.press("z");
  const before=await saved(p);
  await reload(p);
  await noSecret(p,"RACCOON");
  assert.deepEqual(await saved(p),before);
  assert.equal(await answer(p),"OO");
  await shot(p,label+"-play");
  for(const [i,letter] of [..."CRAN"].entries()){
    const actor=2+(2+i)%(count-1);
    await notice(p,"Player "+actor+"’s turn");
    await click(btn(p,letter),phone);
  }
  await btn(p,"Play again").waitFor();
  assert.equal(await answer(p),"RACCOON");
  assert.deepEqual(await scores(p),Array.from({length:count},(_,i)=>Number(i!==0)));
  await shot(p,label+"-win");
  await btn(p,"Play again").click();
  await notice(p,"Player 2");
  assert.equal(await word(p).inputValue(),"");
  assert.equal(await clue(p).inputValue(),"");
  await word(p).fill("hidden");
  await lock(p).click();
  await btn(p,"New word").click();
  await btn(p.getByRole("dialog"),"New word").click();
  await notice(p,"Player 2");
  assert.equal(await word(p).inputValue(),"");
  await word(p).fill("kiwi");
  await lock(p).click();
  await notice(p,"Pass to Player "+(count===2?1:3));
  await ready(p).click();
  await noSecret(p,"KIWI");
  assert.equal(await p.locator(".hang-word h3").innerText(),"4 letters");
  await p.keyboard.type("abcdef");
  await btn(p,"Play again").waitFor();
  assert.equal(await answer(p),"KIWI");
  assert.deepEqual(await scores(p),Array.from({length:count},(_,i)=>Number(i!==0)+Number(i===1)));
  await reload(p);
  assert.equal(await answer(p),"KIWI");
  await btn(p,"All games").click();
  await btn(p,"Play Hangman").waitFor();
  assert.equal(await saved(p),null);
  await p.close();
  console.log(count+" on one device passed masked typing, validation, handoff, refresh, scores, role rotation and cleanup.");
}

async function online(count) {
  const players=await Promise.all(Array.from({length:count},(_,i)=>open(i%2===1)));
  const [host,guest]=players;
  const label="online-"+count;
  await setup(host,"online",count);
  for (let i=1;i<count;i++) {
    await join(players[i],host.url(),i%2===0);
    if (i<count-1) {
      await room(host,r=>r.joined===i+1,"guest arrival");
      assert.equal(await host.locator(".fill-seats").count(),0);
    }
  }
  await word(host).waitFor();
  await word(host).fill("Kettle");
  await clue(host).fill("Tea time");
  for(const p of players.slice(1)) {
    await notice(p,"Waiting for a word");
    await noSecret(p,"KETTLE");
    assert.equal(await p.locator(".brain-key").count(),0);
  }
  await shot(guest,label+"-waiting");
  if(count===2){
    await host.context().setOffline(true);
    await notice(host,"Reconnecting");
    assert.equal(await lock(host).isDisabled(),true);
    await host.context().setOffline(false);
    await host.locator(".word-entry button.pill:enabled").waitFor();
    assert.equal(await word(host).inputValue(),"Kettle");
  }
  const lost=await dropMoveResponse(host);
  await lock(host).click();
  await Promise.all(players.map(async (p,i)=>{
    const s=await room(p,r=>r.position.phase==="guessing","locked");
    assert.deepEqual(s.position.moves,[]);
    assert.equal(s.position.turn,2);
    assert.equal(s.position.category,"Tea time");
    assert.equal(s.position.letters,"______");
    assert.equal(s.position.answer,"");
    assert.doesNotMatch(JSON.stringify(s),/kettle|spots/i);
    await p.locator(".hang-word").waitFor();
    await noSecret(p,"KETTLE");
    assert.equal(await p.locator(".brain-key:enabled").count(),i===1?26:0);
  }));
  assert.ok(lost());
  await shot(host,label+"-watch");
  await host.keyboard.press("e");
  await reload(guest);
  await notice(guest,"Your turn");
  assert.equal(await answer(guest),"");
  await shot(guest,label+"-guess");
  for(const [i,c] of [..."TEKL"].entries()){
    const actor=players[1+i%(count-1)];
    await notice(actor,"Your turn");
    await click(btn(actor,c),actor===guest);
    const records=await Promise.all(players.map(p=>room(p,r=>r.position.moves.length===i+1,"synchronized guesses")));
    for(const state of records) {
      assert.deepEqual(state.position,records[0].position);
      assert.equal(state.position.answer,i===3?"KETTLE":"");
      if (i===0) assert.equal(state.position.letters,"__TT__");
    }
    if(i===0) {
      await reload(host);
      await noSecret(host,"KETTLE");
      assert.equal(await host.locator(".brain-key:enabled").count(),0);
    }
  }
  for(const p of players) {
    await btn(p,"Play again").waitFor();
    assert.equal(await answer(p),"KETTLE");
    assert.deepEqual(await scores(p),players.map((_,i)=>Number(i>0)));
  }
  await rematch(players,2);
  await word(guest).waitFor();
  await notice(host,"Waiting for a word");
  assert.equal(await word(host).count(),0);
  await word(guest).fill("Poppy");
  await lock(guest).tap();
  for (const [i,c] of [..."ASDFGH"].entries()) {
    const remaining=players.filter(p=>p!==guest);
    const actor=remaining[(1+i)%remaining.length];
    await notice(actor,"Your turn");
    await btn(actor,c).click();
    await room(actor,r=>r.round===2 && r.position.moves.length===i+1,"miss "+i);
  }
  await Promise.all(players.map(async p=>{
    await btn(p,"Play again").waitFor();
    assert.equal(await answer(p),"POPPY");
    assert.deepEqual(await scores(p),players.map((_,i)=>Number(i!==0)+Number(i===1)));
  }));
  await notice(guest,"You win!");
  await shot(guest,label+"-win");
  await rematch(players,3);
  await word(players[2%count]).waitFor();
  await leaveRoom(host,...players.slice(1));
  await Promise.all(players.map(p=>p.close()));
  console.log(count+" browsers passed private setup, code/link joins, response loss, reload, every shared turn, rematches and closing.");
}

async function layout() {
  const issues=[];
  for(const phone of process.env.WEBKIT ? [false,true] : [false]){
    const p=await open(phone);
    const label=phone?"mobile":"desktop";
    const measure=async name=>issues.push(...await fit(p,label+"-"+name));
    await setup(p,"local",4);
    await measure("entry");
    await word(p).fill("Too long for the field");
    await lock(p).click();
    await measure("invalid");
    await word(p).fill("w".repeat(19)+"y");
    await clue(p).fill("M".repeat(28));
    await lock(p).click();
    await ready(p).waitFor();
    await measure("handoff");
    await ready(p).click();
    await p.keyboard.press("w");
    await measure("long");
    await shot(p,label+"-20");
    await p.keyboard.press("y");
    await btn(p,"Play again").waitFor();
    await measure("solved");
    const other=await open(!phone);
    await setup(other,"online",2);
    await join(p,other.url());
    await notice(p,"Waiting for a word");
    await measure("waiting");
    await word(other).fill("r".repeat(13));
    await clue(other).fill("Mystery");
    await lock(other).click();
    await notice(p,"Your turn");
    await measure("online");
    for(const letter of "abcdef"){
      await p.locator(".brain-key:enabled").first().waitFor();
      await p.keyboard.press(letter);
      await btn(p,letter.toUpperCase()+", miss").waitFor();
    }
    await btn(p,"Play again").click();
    await btn(p,"Ready").waitFor();
    await measure("voted");
    await leaveRoom(other,p);
    await other.close();
    await p.close();
  }
  assert.equal(issues.length,0);
  console.log("Private word entry, handoff, long words, online turns and rematch votes fit "+screens.length+" screen sizes.");
}

await run({
  pair:()=>local(2,false),trio:()=>local(3,false),touch:()=>local(4,true),
  online:()=>online(2),three:()=>online(3),four:()=>online(4),layout,
});
