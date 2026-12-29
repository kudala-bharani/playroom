// Run against the local preview. The shared browser harness mutes Chrome,
// disables Web Audio, turns off sound in Playroom and fails on audio requests.
import assert from "node:assert/strict";
import { btn, home, join, open, room, run, select, shot, wait } from "./board-browser.mjs";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:5173/";
const title = { signal:"Odd Signal", sync:"In Sync" };

async function capture(p, name) {
  await p.evaluate(() => document.fonts.ready);
  const cut = await p.locator(".social-panel").evaluate(root => {
    const outside = node => {
      const r = node.getBoundingClientRect();
      return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 2);
    };
    return [root, ...root.querySelectorAll("button, h2, .social-results li, .signal-secret, .sync-question, .social-seats > span")]
      .filter(outside).map(el => el.className);
  });
  assert.deepEqual(cut, [], name + " has clipped elements");
  await shot(p, name);
}

async function chooseOne(p, game, mode) {
  await home(p);
  await select(p, title[game], mode);
  const group = p.getByRole("group", { name:"Rounds", exact:true });
  await btn(group, "1").click();
  await btn(p, mode === "online" ? "Create room" : "Start game").click();
}

async function local(p, game, players, seconds = 0) {
  await p.goto(new URL("?game=" + game + "&mode=local&players=" + players +
    "&level=hard&rounds=1&seconds=" + seconds, base).href);
  await p.locator(".social-pass").waitFor();
}

async function clue(p, i) {
  await p.getByLabel("Your clue").fill("Personal hint " + i);
  await btn(p,"Lock in clue").click();
}

async function vote(p, i) {
  await p.locator("button.signal-choice").nth(i).click();
  await btn(p,"Lock in vote").click();
}

async function answer(p, choice, prediction) {
  await p.locator(".sync-answer").nth(choice).click();
  await p.locator(".sync-forecast button").nth(prediction).click();
  await btn(p,"Lock in pick").click();
}

async function solo() {
  const p = await open();
  await chooseOne(p,"signal","solo");
  await p.locator(".signal-clue").waitFor();
  await capture(p,"signal-solo");
  const word = await p.locator(".signal-word strong").textContent();
  await p.getByLabel("Your clue").fill(word);
  await btn(p,"Lock in clue").click();
  await p.locator(".signal-error").waitFor();
  await clue(p,1);
  await capture(p,"signal-vote");
  await vote(p,0);
  await p.locator(".signal-result").waitFor();
  await capture(p,"signal-result");
  await btn(p,"Play again").click();
  await p.locator(".signal-clue").waitFor();
  await chooseOne(p,"sync","solo");
  await p.locator(".sync-pick").waitFor();
  assert.equal(await p.locator(".sync-bots > span").count(), 2);
  assert.ok(await btn(p,"Lock in pick").isDisabled());
  await capture(p,"sync-solo");
  await answer(p,0,2);
  await p.locator(".sync-result").waitFor();
  await capture(p,"sync-result");
  await btn(p,"Play again").click();
  await p.locator(".sync-pick").waitFor();
  await p.close();
}

async function handoffs() {
  const p = await open(true);
  await local(p, "sync", 4);
  await capture(p,"sync-handoff");
  for (let i = 0; i < 4; i++) {
    await wait(p, ".social-pass h2", "Player " + (i+1));
    assert.equal(await p.locator(".sync-question").count(), 0);
    await btn(p, "Show question").click();
    assert.equal(await p.locator(".sync-answer[aria-pressed=true]").count(), 0);
    if (i === 0) {
      await capture(p,"sync-picks-mobile");
      await p.reload();
      await btn(p,"Show question").click();
    }
    await answer(p, i === 3 ? 0 : 1, i === 0 ? 2 : 1);
  }
  await wait(p,".social-next","Player 1 wins");
  assert.deepEqual(await p.locator(".social-gain").allTextContents(), ["+3","+2","+2","+0"]);
  await capture(p,"sync-result-mobile");
  await local(p,"signal",4);
  await capture(p,"signal-handoff");
  const words = [];
  for (let i = 0; i < 4; i++) {
    await wait(p, ".social-pass h2", "Player " + (i+1));
    assert.equal(await p.locator(".signal-secret, .signal-field, .signal-choice").count(), 0);
    await btn(p, "Reveal my word").click();
    words.push(await p.locator(".signal-word strong").textContent());
    if (i === 0) await capture(p,"signal-clue-mobile");
    await clue(p,i);
  }
  const odd = words.findIndex(word => words.indexOf(word) === words.lastIndexOf(word));
  assert.ok(odd >= 0);
  for (let i = 0; i < 4; i++) {
    await wait(p, ".social-pass h2", "Player " + (i+1));
    assert.equal(await p.locator(".signal-secret, .signal-field, .signal-choice").count(), 0);
    await btn(p,"See the clues").click();
    assert.equal(await p.locator(".signal-word strong").textContent(), words[i]);
    assert.equal(await p.locator(".signal-choice[aria-pressed=true]").count(), 0);
    if (i === 0) await capture(p,"signal-vote-mobile");
    await vote(p,odd);
  }
  await wait(p,".social-next","It’s a tie");
  assert.deepEqual(await p.locator(".social-gain").allTextContents(), Array(4).fill("+1"));
  await capture(p,"signal-result-mobile");
  await p.close();
}

async function seats(game) {
  const host = await open();
  await chooseOne(host, game, "online");
  const code = await host.locator(".room-code strong").textContent();
  const link = new URL("?room=" + code, base).href;
  const players = [host,await open(true)];
  if (game === "signal") players.push(await open());
  await Promise.all(players.slice(1).map(p => join(p,link)));
  await Promise.all(players.map(p => room(p, r => r.status === "playing", "party room")));
  const watcher = await open(true);
  await watcher.goto(link);
  await btn(watcher,"Watch instead").click();
  const watch = await room(watcher,r => !!r.position.phase, "watcher");
  assert.equal(watch.seat,0);
  await watcher.locator(".social-wait").waitFor();
  assert.equal(await watcher.locator(".social-panel input, .social-panel button").count(),0);
  return { players, host, watcher };
}

async function complete({ players, watcher }) {
  const all = [...players,watcher];
  const final = await Promise.all(all.map(p => room(p,r => r.status==="ended","party results")));
  for (const result of final) {
    assert.deepEqual(result.position, final[0].position);
    assert.equal(result.night.completed, 1);
  }
  assert.equal(await btn(watcher,"Play again").count(),0);
  await Promise.all(players.map(p => btn(p,"Play again").click()));
  const rematches = await Promise.all(all.map(p => room(p, r => r.round === 2, "party rematch")));
  for (const next of rematches) {
    assert.equal(next.status,"playing");
    assert.equal(next.night.completed,1);
    assert.deepEqual(next.position.points,players.map(() => 0));
  }
  await Promise.all(all.map(p => p.close()));
}

async function syncOnline() {
  const group = await seats("sync");
  const { players:[host, guest], watcher } = group;
  await answer(host,0,1);
  await host.locator(".social-wait").waitFor();
  const waiting = await room(watcher, r => r.position.ready[0], "first locked pick");
  assert.deepEqual(waiting.position.answers, [null,null]);
  await capture(watcher,"sync-watcher");
  await host.reload();
  await host.locator(".social-wait").waitFor();
  await answer(guest,0,0);
  await wait(watcher,".sync-verdict","Perfect sync");
  assert.deepEqual(await watcher.locator(".social-gain").allTextContents(), ["+2","+1"]);
  await complete(group);
}

async function signalOnline() {
  const group = await seats("signal");
  const { players, host, watcher } = group;
  const own = await Promise.all(players.map(p => room(p, r => !!r.position.word, "own word")));
  assert.equal(new Set(own.map(r => r.position.word)).size, 2);
  await clue(host,0);
  const waiting = await room(watcher, r => r.position.ready[0], "first locked clue");
  assert.equal(waiting.position.word, "");
  assert.deepEqual(waiting.position.clues, [null,null,null]);
  await capture(watcher,"signal-watcher");
  await Promise.all(players.slice(1).map((p,i) => clue(p,i+1)));
  await watcher.locator(".signal-vote").waitFor();
  await vote(host,0);
  const polls = await room(watcher, r => r.position.phase==="vote" && r.position.ready[0], "first locked vote");
  assert.equal(polls.position.word,"");
  assert.equal(polls.position.odd,0);
  assert.deepEqual(polls.position.votes,[null,null,null]);
  assert.equal(await watcher.locator(".signal-vote button").count(),0);
  await Promise.all(players.slice(1).map((p,i) => vote(p,i+1)));
  await watcher.locator(".signal-result").waitFor();
  await complete(group);
}

async function timers() {
  const p = await open(true);
  await p.setViewportSize({ width:320,height:568 });
  await p.clock.install();
  await local(p, "sync", 2, 15);
  await p.clock.fastForward(20000);
  assert.equal(await p.locator(".social-clock").count(), 0);
  await btn(p,"Show question").click();
  await p.locator(".social-clock").waitFor();
  await capture(p,"sync-countdown");
  await p.clock.fastForward(16000);
  await wait(p,".social-pass","Player 2");
  await btn(p,"Show question").click();
  await answer(p,1,0);
  await wait(p,".social-next","Player 2 wins");
  assert.deepEqual(await p.locator(".social-gain").allTextContents(), ["+0","+1"]);
  await local(p,"signal",3,15);
  await btn(p, "Reveal my word").click();
  await p.locator(".social-clock").waitFor();
  await capture(p,"signal-countdown");
  await p.clock.fastForward(16000);
  await wait(p,".social-pass","Player 2");
  await p.close();
}

async function keyboard() {
  const p = await open();
  await p.goto(new URL("?game=sync&mode=solo&players=3&seconds=0&rounds=3", base).href);
  await p.locator(".sync-pick").waitFor();
  await p.keyboard.press("a");
  await p.keyboard.press("1");
  await p.keyboard.press("Enter");
  await btn(p,"Next round").click();
  await wait(p,".social-ribbon","Round 2");
  assert.equal(await p.locator(".sync-answer[aria-pressed=true]").count(), 0);
  await p.goto(new URL("?game=signal&mode=solo&rounds=1", base).href);
  await p.getByLabel("Your clue").fill("A very special hint");
  await p.keyboard.press("Enter");
  await p.locator(".signal-vote").waitFor();
  await p.keyboard.press("2");
  await p.keyboard.press("Enter");
  await p.locator(".signal-result").waitFor();
  await p.close();
}

async function softKeyboard() {
  for (const [width, height, visible] of [[320,568,260], [844,390,155]]) {
    const p = await open(true);
    await p.setViewportSize({ width,height });
    await local(p,"signal",3,30);
    await btn(p,"Reveal my word").tap();
    await p.getByLabel("Your clue").tap();
    // Simulate a software keyboard that changes only the visual viewport.
    await p.evaluate(space => {
      Object.defineProperties(visualViewport, {
        height:{ value:space, configurable:true },
        offsetTop:{ value:65, configurable:true },
      });
      visualViewport.dispatchEvent(new Event("resize"));
    },visible);
    await p.locator(".social-signal[data-keyboard]").waitFor();
    for (const selector of [".social-clock", ".signal-word", ".signal-field", ".signal-clue .pill"]) {
      const rect = await p.locator(selector).boundingBox();
      assert.ok(rect?.y >= 65 && rect.y + rect.height <= 65 + visible, selector + " obscured by keyboard");
    }
    await capture(p,"signal-keyboard-" + width);
    await clue(p,1);
    await wait(p,".social-pass","Player 2");
    assert.equal(await p.locator("[data-keyboard], .signal-secret, .signal-field").count(),0);
    await p.close();
  }
}

async function compact() {
  const p = await open(true);
  await p.setViewportSize({ width:320,height:568 });
  await p.goto(new URL("?game=sync&mode=solo&players=4&level=hard&rounds=1", base).href);
  await p.locator(".sync-pick").waitFor();
  await capture(p,"sync-small");
  await answer(p,1,0);
  await p.locator(".sync-result").waitFor();
  await capture(p,"sync-small-result");
  await local(p,"signal",4);
  for (let i = 0; i < 4; i++) {
    await btn(p,"Reveal my word").click();
    await p.getByLabel("Your clue").fill(i ? "A very special hint" : "W".repeat(42));
    await btn(p,"Lock in clue").click();
  }
  await btn(p,"See the clues").click();
  await capture(p,"signal-small-vote");
  await p.setViewportSize({width:844,height:390});
  await capture(p,"signal-landscape-vote");
  await p.close();
}

async function roomRequest(p,data) {
  const response = await p.request.post(new URL("/api/rooms",base).href, { data });
  const body = await response.json();
  assert.equal(response.status(),200,data.action + " " + (body.message ?? ""));
  return body;
}

// Seven room clients use the real API. A phone joins as player eight and
// navigates both games using the largest legal shortcuts and predictions.
async function eightPlayers() {
  const p = await open(true);
  const post = data => roomRequest(p,data);
  const host = await post({ action:"create", game:"lobby", night:true, name:"Mica" });
  const { code, token } = host;
  const others = [host];
  for (const name of ["Sam", "Jordan Marks", "Briar Winter", "Andre", "Nina", "Kai"]) {
    others.push(await post({ action:"join",code,name }));
  }
  const guest = await join(p, new URL("?room=" + code,base).href);
  assert.equal(guest.night.me,8);
  const start = async game => {
    const states = await Promise.all(others.map(c => post({ action:"sync",code,token:c.token })));
    const { version, round, night } = states[0];
    const board = await post({ action:"switch",game,code,token,version,round,stage:night.stage,
      players:[1,2,3,4,5,6,7,8], bots:0, rounds:1, seconds:0, level:"hard" });
    const next = await room(p,r => r.night.stage === board.night.stage,game + " in eight-player room");
    assert.equal(next.seat,8);
    assert.equal(next.count,8);
    assert.equal(next.night.completed,game === "signal" ? 1 : 0);
    return next;
  };
  const send = async (board,kind,values) => {
    await Promise.all(others.map((c,i) => post({
      action:"move", code, token:c.token, version:board.version, round:board.round, stage:board.night.stage,
      move:{ stage:1, phase:kind, kind, ...values(i) },
    })));
  };
  const sizes = async label => {
    for (const [width,height] of [[320,568],[568,320],[844,390],[1240,858],[390,844]]) {
      await p.setViewportSize({width,height});
      await capture(p,label + "-" + width);
    }
  };
  const sync = await start("sync");
  await p.locator(".sync-pick").waitFor();
  assert.equal(await p.locator(".sync-forecast button").count(),8);
  await p.keyboard.press("a");
  await p.keyboard.press("7");
  await sizes("sync-group");
  await p.keyboard.press("Enter");
  const locked = await room(p, r => r.position.ready[7],"high prediction");
  assert.deepEqual(locked.position.answers[7],{choice:0,prediction:7});
  await p.locator(".social-wait").waitFor();
  await capture(p,"sync-group-wait");
  await send(sync,"pick",() => ({choice:0,prediction:0}));
  await wait(p,".social-next","You win");
  const first = await room(p,r => r.status==="ended","eight matching picks");
  assert.deepEqual(first.position.gains,[7,7,7,7,7,7,7,8]);
  assert.equal(first.night.members[7].wins,1);
  await sizes("sync-group-result");

  const signal = await start("signal");
  await p.locator(".signal-clue").waitFor();
  await capture(p,"signal-group-clue");
  await clue(p,8);
  await p.locator(".social-wait").waitFor();
  await capture(p,"signal-group-wait");
  await send(signal,"clue",i => ({clue:i === 3 ? "W".repeat(42) : "Personal hint " + (i+1)}));
  await p.locator(".signal-vote").waitFor();
  await p.keyboard.press("8");
  assert.equal(await p.locator("button.signal-choice").nth(7).getAttribute("aria-pressed"),"true");
  await sizes("signal-group-vote");
  await p.keyboard.press("Enter");
  const polled = await room(p,r => r.position.phase==="vote" && r.position.ready[7],"eighth vote");
  assert.deepEqual(polled.position.votes,Array(8).fill(null));
  await send(polled,"vote",() => ({vote:8}));
  await p.locator(".signal-result").waitFor();
  const result = await room(p,r => r.status==="ended","eight votes");
  assert.equal(result.night.completed,2);
  assert.deepEqual(result.position.votes,Array(8).fill(8));
  assert.equal(await p.locator(".social-results li").count(),8);
  await sizes("signal-group-result");
  await p.close();
}

async function largeBotTable() {
  const p = await open(true);
  await home(p);
  await select(p,title.sync,"online");
  const people = p.getByRole("group",{name:"People, including you"});
  await btn(people,"8").tap();
  assert.equal(await p.getByRole("group",{name:"Add bots"}).count(),0);
  await btn(people,"5").tap();
  await btn(p,"3 bots").tap();
  await btn(p.getByRole("group",{name:"Rounds"}),"1").tap();
  await shot(p,"sync-group-setup");
  await btn(p,"Create room").tap();
  const code = await p.locator(".room-code strong").textContent();
  const guests = [];
  for (let i=0;i<4;i++) guests.push(await roomRequest(p,{action:"join",code}));
  const board = await room(p,r => r.status === "playing","five friends and three bots");
  assert.deepEqual(board.position.botSeats,[6,7,8]);
  assert.deepEqual(board.position.answers,Array(8).fill(null));
  await p.locator(".sync-pick").waitFor();
  assert.equal(await p.locator(".sync-bots > span").count(),3);
  for (const [width,height] of [[320,568],[568,320],[844,390],[390,844]]) {
    await p.setViewportSize({width,height});
    await capture(p,"sync-bots-" + width);
  }
  await answer(p,0,7);
  await p.locator(".social-wait").waitFor();
  await Promise.all(guests.map(g => roomRequest(p,{
    action:"move", code, token:g.token, version:board.version, round:board.round, stage:board.night.stage,
    move:{ kind:"pick",phase:"pick",stage:1,choice:0,prediction:5 },
  })));
  await p.locator(".sync-result").waitFor();
  const result = await room(p,r=>r.status==="ended","five humans and three bot picks");
  assert.equal(result.position.answers.length,8);
  assert.equal(result.position.answers[0].prediction,7);
  assert.equal(result.night.members.length,5);
  await p.close();
}

await run({ solo, handoffs, timers, keyboard, softKeyboard, compact, syncOnline, signalOnline, eightPlayers, largeBotTable });
