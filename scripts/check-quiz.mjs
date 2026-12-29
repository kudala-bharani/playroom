import assert from "node:assert/strict";
import { angleSheet } from "../lib/angle.js";
import { quizCard } from "../lib/quizCards.js";
import { fit } from "./brain-layout.mjs";
import { screens } from "./screen-sizes.mjs";
import {
  btn, dropMoveResponse, home, join, leaveRoom, open, rematch, room, rooms, run, shot, wait,
} from "./board-browser.mjs";

const games = {hangman:"Hangman",angle:"Angle Quest",quiz:"Brain Blitz"};
const ready = (p,game)=>p.locator("."+game+"-match").waitFor();
const save = (p,game)=>p.evaluate(name=>JSON.parse(sessionStorage.getItem("playroom."+name)),game);
const local = async(p,game)=>(await save(p,game)).position;
const points = p=>p.locator(".duel-player b").evaluateAll(els=>els.map(el=>Number(el.textContent)));
const choices = p=>p.locator(".quiz-choices button");
const next = p=>p.locator(".brain-next");
const best = (p,game,level)=>p.evaluate(k=>localStorage.getItem(k),"playroom."+game+".best."+level);
const click = (el,touch)=>touch ? el.tap() : el.click();

async function begin(p,game,mode="solo",level="hard") {
  await home(p);
  await btn(p,"Play "+games[game]).click();
  assert.equal(await p.locator(".segments [aria-pressed=true]").textContent(),"Medium");
  const difficulty=btn(p,level[0].toUpperCase()+level.slice(1));
  await difficulty.click();
  assert.equal(await difficulty.getAttribute("aria-pressed"),"true");
  await p.locator(".mode").nth({solo:0,local:1,online:2}[mode]).click();
  if (mode==="online") {
    await p.locator(".room-code").waitFor();
    const state=await room(p,r=>r.game===game,"host");
    assert.equal(state.position.level,level);
  } else {
    await ready(p,game);
    assert.equal((await local(p,game)).level,level);
  }
}

async function reload(p,game) {
  await p.reload();
  await btn(p,"Enable sound").waitFor();
  await ready(p,game);
}

async function puzzle(p) {
  await btn(p,"New puzzle").click();
  await btn(p.getByRole("dialog"),"New puzzle").click();
  await p.getByRole("dialog").waitFor({state:"hidden"});
}

async function layout() {
  let issues=0;
  for (const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const p=await open(phone);
    for (const game of Object.keys(games)) for (const mode of ["solo","local","online"]) {
      if (game==="hangman" && mode!=="solo") continue; // Covered by the private word suite.
      await begin(p,game,mode);
      let guest;
      if (mode==="online") {
        guest=await open(!phone);
        await join(guest,p.url());
        await wait(p,".strategy-notice","Your turn");
      }
      const label=game+"-"+mode+"-"+(phone?"touch":"desktop");
      issues+=(await fit(p,label)).length;
      if (game==="quiz") await choices(p).first().click();
      if (game==="angle") { await p.keyboard.type("89"); await p.keyboard.press("Enter"); }
      if (game!=="hangman") {
        await next(p).waitFor();
        issues+=(await fit(p,label+"-reveal")).length;
      }
      if (guest) {
        await leaveRoom(p,guest);
        await guest.close();
      }
    }
    await p.close();
  }
  assert.equal(issues,0);
  console.log("All three games fit "+screens.length+" screen sizes with answer reveals.");
}

async function gallery(){
  const p=await open();
  for(const game of Object.keys(games)){
    await p.setViewportSize({width:1280,height:800});
    await begin(p,game,"solo","hard");
    await shot(p,game+"-start");
    for(const [width,height] of [[390,844],[320,568],[568,320],[844,390]]) {
      await p.setViewportSize({width,height});
      await shot(p,game+"-"+width);
    }
    await p.setViewportSize({width:1280,height:800});
    if (game==="hangman") {
      const {answer}=await local(p,game);
      await p.keyboard.type(answer.slice(0,3).toLowerCase()+"qz");
      await shot(p,game+"-preview");
    }
    if (game==="angle") {
      await p.keyboard.type("142");
      await p.keyboard.press("Enter");
      await next(p).waitFor();
      await shot(p,game+"-preview");
    }
    if (game==="quiz") {
      const {level,seed}=await local(p,game);
      for(let i=0;i<10;i++){
        const card=quizCard(level,true,seed,i);
        await shot(p,game+"-"+card.question.kind);
        await choices(p).nth(card.correct).click();
        await wait(p,".quiz-answer",card.explanation);
        if(i===0 || i===9)await shot(p,game+"-preview-"+i);
        if(i<9)await next(p).click();
      }
    }
  }
  await p.close();
}



async function localHangman(phone) {
  const game="hangman";
  const p=await open(phone);
  const level=phone ? "easy":"medium";
  await begin(p,game,"solo",level);
  const {answer}=await local(p,game);
  const letters=[...new Set(answer)];
  const wrong=[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter(c=>!answer.includes(c));
  await btn(p,"How to play").click();
  await p.keyboard.press("A");
  await btn(p,"Got it").click();
  assert.deepEqual((await local(p,game)).moves,[]);
  const score=[0,0];
  for (const [i,letter] of letters.entries()) {
    if (phone) {
      await btn(p,letter).tap();
    } else {
      await p.keyboard.press(letter.toLowerCase());
      await p.keyboard.press(letter.toLowerCase());
    }
    const match=await local(p,game);
    assert.equal(match.moves.length,i+1);
    score[0]+=answer.split(letter).length-1+(i===letters.length-1?3:0);
    assert.deepEqual(match.points,score);
    assert.equal(match.letters,[...answer].map(c=>match.moves.includes(c)?c:"_").join(""));
    assert.equal(await btn(p,letter+", hit").isDisabled(),true);
    if (i===0) {
      await shot(p,"hangman-hit-"+level);
      await reload(p,game);
      assert.deepEqual(await local(p,game),match);
    }
  }
  const end=await local(p,game);
  assert.equal(end.winner,1);
  await btn(p,"Play again").waitFor();
  assert.equal(await best(p,game,level),"6");
  await shot(p,"hangman-solved-"+level);
  await btn(p,"Play again").click();
  const next=await local(p,game);
  assert.notEqual(next.answer,answer);
  assert.equal(next.turn,1);
  const misses=[...new Set([...wrong,..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"])].filter(c=>!next.answer.includes(c)).slice(0,6);
  for (const [i,c] of misses.entries()) {
    await click(btn(p,c),phone);
    assert.equal((await local(p,game)).misses,i+1);
    assert.equal(await btn(p,c+", miss").isDisabled(),true);
    if(i===4)await shot(p,"hangman-one-"+level);
  }
  await btn(p,"Play again").waitFor();
  assert.equal((await local(p,game)).draw,true);
  assert.equal(await p.locator(".hang-word span").allTextContents().then(t=>t.join("")),next.answer);
  assert.equal(await best(p,game,level),"6");
  await shot(p,"hangman-miss-"+level);
  await p.close();
}

async function input(p,guess,touch) {
  if (touch) {
    for(const digit of String(guess))await btn(p,digit).tap();
    await btn(p,"Submit estimate").tap();
  } else {
    await p.keyboard.type(String(guess));
    await p.keyboard.press("Enter");
  }
}
async function localAngle(shared) {
  const game="angle",level=shared?"medium":"hard";
  const p=await open(shared);
  await begin(p,game,shared?"local":"solo",level);
  const initial=await local(p,game);
  await btn(p,"How to play").click();
  await p.keyboard.type("10");
  await btn(p,"Got it").click();
  assert.equal(await btn(p,"Submit estimate").isDisabled(),true);
  await p.keyboard.type("999");
  assert.equal(await btn(p,"Submit estimate").isDisabled(),true);
  await p.keyboard.press("Enter");
  assert.deepEqual((await local(p,game)).moves,[]);
  await p.keyboard.type("107");
  await p.keyboard.press("Backspace");
  await reload(p,game);
  assert.equal(await p.locator(".angle-field output").textContent(),"10°");
  await puzzle(p);
  assert.equal(await p.locator(".angle-field output").textContent(),"?°");
  const position=await local(p,game);
  assert.notEqual(position.seed,initial.seed);
  const sheet=angleSheet(position);
  const score=[0,0];
  for (const [i,{actual}] of sheet.entries()) {
    const actor=shared?i%2:0;
    if(shared)await wait(p,".strategy-notice","Player "+(1+actor));
    const guess=actual-actor*3;
    await input(p,guess,shared);
    await wait(p,".angle-readings",actual+"°");
    assert.equal(await p.locator(".angle-readings b").nth(1).textContent(),guess+"°");
    score[actor]+=100-actor*6;
    const match=await local(p,game);
    assert.deepEqual(match.points,score);
    if (shared) assert.deepEqual(await points(p),score);
    if (i===0) {
      await reload(p,game);
      await wait(p,".angle-readings",actual+"°");
      assert.deepEqual(await local(p,game),match);
      await shot(p,"angle-hit-"+level);
    }
    if(i<sheet.length-1) {
      if(shared)await next(p).tap();
      else await p.keyboard.press("Enter");
      await p.locator(".angle-field").waitFor();
    }
  }
  await btn(p,"Play again").waitFor();
  assert.equal((await local(p,game)).winner,1);
  if(!shared)assert.equal(await best(p,game,level),"500");
  await shot(p,"angle-end-"+level);
  await btn(p,"Play again").click();
  const fresh=await local(p,game);
  assert.equal(fresh.turn,shared?2:1);
  assert.deepEqual(fresh.moves,[]);
  await input(p,0,shared);
  assert.deepEqual((await local(p,game)).moves,[0]);
  await p.close();
}

async function localQuiz(shared) {
  const game="quiz",level=shared?"hard":"medium";
  const p=await open(shared);
  await begin(p,game,shared?"local":"solo",level);
  const {seed}=await local(p,game);
  const score=[0,0];
  const topics=new Set();
  for (let i=0;i<10;i++) {
    const actor=shared?i%2:0;
    const {question,correct,explanation}=quizCard(level,!shared,seed,i);
    topics.add(question.kind);
    const chosen=(correct+actor)%4;
    if(shared)await wait(p,".strategy-notice","Player "+(1+actor));
    await wait(p,".quiz-sheet h2",question.ask);
    assert.deepEqual(await choices(p).evaluateAll(els=>els.map(el=>el.getAttribute("aria-label"))),question.choices);
    if (i===0) {
      await btn(p,"How to play").click();
      await p.keyboard.press("1");
      await btn(p,"Got it").click();
      assert.deepEqual((await local(p,game)).moves,[]);
    }
    if(shared)await choices(p).nth(chosen).tap();
    else await p.keyboard.press(String(chosen+1));
    await wait(p,".quiz-answer",explanation);
    assert.equal(await choices(p).nth(correct).getAttribute("data-state"),"correct");
    if (chosen===correct)score[actor]++;
    else assert.equal(await choices(p).nth(chosen).getAttribute("data-state"),"wrong");
    const match=await local(p,game);
    assert.deepEqual(match.points,score);
    if(shared)assert.deepEqual(await points(p),score);
    if(i===1) {
      await reload(p,game);
      await wait(p,".quiz-answer",explanation);
      assert.deepEqual(await local(p,game),match);
      await shot(p,"quiz-feedback-"+level);
    }
    if (i<9) {
      if(shared)await next(p).tap();
      else await p.keyboard.press("Enter");
      await p.locator(".quiz-answer").waitFor({state:"hidden"});
    }
  }
  await btn(p,"Play again").waitFor();
  assert.equal(topics.size,shared?5:10);
  assert.equal((await local(p,game)).winner,1);
  if (!shared)assert.equal(await best(p,game,level),"10");
  await shot(p,"quiz-end-"+level);
  await btn(p,"Play again").click();
  const fresh=await local(p,game);
  assert.notEqual(fresh.seed,seed);
  assert.equal(fresh.turn,shared?2:1);
  assert.deepEqual(fresh.moves,[]);
  await p.close();
}

async function localSuite(shared) {
  await localHangman(shared);
  await localAngle(shared);
  await localQuiz(shared);
  console.log((shared?"Same-device":"Solo")+" games passed controls, scoring, reloads and rematches.");
}



async function online(game) {
  const host=await open(), guest=await open(true);
  const players=[host,guest];
  await begin(host,game,"online",game==="angle"?"easy":"hard");
  await join(guest,host.url(),game!=="angle");
  await wait(host,".strategy-notice","Your turn");
  await wait(guest,".strategy-notice","Friend’s turn");
  assert.equal(await guest.locator(".brain-key:enabled").count(),0);
  const lost=await dropMoveResponse(host);
  if (game==="angle") {
    await host.keyboard.type("12");
    await host.context().setOffline(true);
    await wait(host,".strategy-notice","Reconnecting");
    assert.equal(await btn(host,"Submit estimate").isDisabled(),true);
    await host.context().setOffline(false);
    await host.locator(".brain-key:enabled").first().waitFor();
    await reload(host,game);
    await wait(host,".strategy-notice","Your turn");
    assert.equal(await host.locator(".angle-field output").textContent(),"12°");
    assert.equal(await guest.locator(".angle-field output").textContent(),"?°");
    await host.keyboard.press("Backspace");
    await host.keyboard.press("Backspace");
  }
  const score=[0,0];
  let state=rooms.get(host);
  for(let i=0;state.status==="playing" && i<20;i++){
    const view=state.position;
    assert.equal(view.moves.length,i);
    assert.ok(!("seed" in view));
    const actor=players[view.turn-1], other=players[2-view.turn];
    await wait(actor,".strategy-notice","Your turn");
    await wait(other,".strategy-notice","Friend’s turn");
    const touch=actor===guest;
    if (view.feedback) {
      assert.equal(await next(other).isDisabled(),true);
      await click(next(actor),touch);
    } else if (game==="angle") {
      assert.equal(view.history.length,i/2);
      assert.ok(!("actual" in view));
      // Serialization collapses negative zero, so a straight line can read as -180°.
      const actual=(Math.round(Math.atan2(-view.end[1],view.end[0])*180/Math.PI)+360)%360;
      const guess=actual-(touch?10:0);
      assert.ok(guess>=0 && guess<=180);
      await input(actor,guess,touch);
    } else {
      assert.ok(!("correct" in view.question) && !("explanation" in view.question));
      await click(choices(actor).nth(i/2%4),touch);
    }
    const [a,b]=await Promise.all(players.map(p=>room(p,s=>s.position.moves.length===i+1,"step "+i)));
    assert.deepEqual(a.position,b.position);
    const after=a.position;
    if (!view.feedback) {
      assert.equal(after.turn,3-view.turn);
      const earned=game==="angle" ? touch?80:100 : Number(after.feedback.choice===after.feedback.correct);
      score[view.turn-1]+=earned;
    } else assert.equal(after.turn,view.turn);
    assert.deepEqual(after.points,score);
    if(i===1) {
      await reload(guest,game);
      await wait(guest,".strategy-notice",after.turn===2 ? "Your turn":"Friend’s turn");
      await shot(guest,game+"-guest");
    }
    state=a;
  }
  assert.equal(state.status,"ended");
  assert.ok(lost());
  await Promise.all(players.map(async p=>{
    await btn(p,"Play again").waitFor();
    assert.deepEqual(await points(p),score);
    assert.equal(await p.locator(".brain-key:enabled").count(),0);
  }));
  await rematch(players,2);
  await wait(guest,".strategy-notice","Your turn");
  assert.deepEqual(rooms.get(host).scores,state.scores);
  assert.deepEqual(rooms.get(host).position.moves,[]);
  assert.equal(rooms.get(host).position.feedback,null);
  await leaveRoom(host,guest);
  await Promise.all(players.map(p=>p.close()));
  console.log(games[game]+" online passed response loss, synchronized turns, scoring, reload, rematch and leave.");
}

await run({
  solo:()=>localSuite(false),local:()=>localSuite(true),
  angle:()=>online("angle"),quiz:()=>online("quiz"),
  gallery,layout,
});
