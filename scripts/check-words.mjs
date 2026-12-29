import assert from "node:assert/strict";
import { vaultWords } from "../lib/vaultWords.js";
import { screens } from "./screen-sizes.mjs";
import {
  open, shot, btn, wait, home, join, room, rooms, rematch, leaveRoom, dropMoveResponse, run,
} from "./board-browser.mjs";

const names = { vault: "Word Vault", trails: "Word Trails" };
const tile = (p,i) => p.locator('[data-cell="' + i + '"]');
const points = p => p.locator(".duel-player b").evaluateAll(els => els.map(el => Number(el.textContent)));
const history = p => p.locator(".vault-line").evaluateAll(els => els.map(el => el.dataset.guess));
const save = (p,game) => p.evaluate(name=>JSON.parse(sessionStorage.getItem("playroom."+name)),game);
const localPosition = async (p,game) => (await save(p,game)).position;
const ready = (p,game) => p.locator("." + game + "-match").waitFor();
const getCell = (p,index) => tile(p,index).evaluate(el=>{
  const r=el.getBoundingClientRect();
  return [r.x+r.width/2, r.y+r.height/2];
});

async function begin(p,game,mode,size=5) {
  await home(p);
  await btn(p,"Play "+names[game]).click();
  const name = n => game==="vault" ? n+" letters" : n+" × "+n;
  assert.equal((await p.locator(".segments [aria-pressed=true]").textContent()).trim(),name(5));
  await btn(p,name(size)).click();
  assert.equal(await btn(p,name(size)).getAttribute("aria-pressed"),"true");
  await p.locator(".mode").nth({solo:0,local:1,online:2}[mode]).click();
  if (mode==="online") {
    await p.locator(".room-code").waitFor();
    assert.equal(rooms.get(p).position.size,size);
  } else {
    await ready(p,game);
    assert.equal(new URL(p.url()).searchParams.get("size"),String(size));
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
async function typeWord(p,word,touch=false) {
  if (touch) {
    for(const letter of word) await btn(p,letter).tap();
    await btn(p,"Enter").tap();
  } else {
    await p.keyboard.type(word.toLowerCase());
    await p.keyboard.press("Enter");
  }
}
async function clickPath(p,path,touch=false) {
  for(const i of path) await (touch ? tile(p,i).tap() : tile(p,i).click());
}
async function drag(p,path) {
  for(const [i,cell] of path.entries()) {
    const xy=await getCell(p,cell);
    await p.mouse.move(...xy);
    if(!i) await p.mouse.down();
  }
  await p.mouse.up();
}

// Solve only from displayed letters and targets. This test must never depend
// on a private generator route, even when an alternate trail shares a tile.
function solve(board,size,word,path=[]) {
  if(word.length===path.length)return path;
  const last=path.at(-1);
  for(const [i,letter] of board.entries()) {
    if(letter!==word[path.length] || path.includes(i))continue;
    if(path.length && (Math.abs(i%size - last%size)>1 || Math.abs(Math.floor(i/size)-Math.floor(last/size))>1))continue;
    const found=solve(board,size,word,[...path,i]);
    if(found)return found;
  }
  return null;
}
async function visible(p) {
  const board=await p.locator(".trail-tile span").allTextContents();
  const words=await p.locator(".trail-words li").evaluateAll(els => els.map(el=>el.dataset.word));
  const paths=words.map(word=>solve(board,Math.sqrt(board.length),word));
  assert.ok(paths.every(Boolean));
  return {words,paths,board};
}

async function vaultSolo() {
  const p=await open();
  await begin(p,"vault","solo",5);
  await shot(p,"vault-start");
  const {answer,clue}=await localPosition(p,"vault");
  await btn(p,"A").focus();
  await p.keyboard.press("Enter");
  await p.keyboard.press("Enter");
  assert.equal(await p.locator(".vault-input").textContent(),"AA");
  await p.keyboard.press("Escape");
  await btn(p,"D").click();
  await p.keyboard.press("Enter");
  await wait(p,".vault-message","Enter a 5-letter word");
  await p.keyboard.press("Escape");
  await typeWord(p,"ZZZZZ");
  await wait(p,".vault-message","dictionary");
  assert.equal(await p.locator(".vault-input").getAttribute("aria-invalid"),"true");
  assert.equal(await p.locator(".vault-input").getAttribute("aria-describedby"),"vault-instructions");
  assert.deepEqual(await history(p),[]);
  await p.keyboard.press("Escape");
  await p.keyboard.type("ad");
  assert.equal(await p.locator(".vault-input").getAttribute("aria-invalid"),"false");
  await btn(p,"How to play").click();
  await p.keyboard.type("x");
  await btn(p,"Got it").click();
  assert.equal(await p.locator(".vault-input").textContent(),"AD");
  await btn(p,"Clue").click();
  await wait(p,".vault-message",clue);
  await reload(p,"vault");
  assert.equal(await p.locator(".vault-input").textContent(),"AD");
  await wait(p,".vault-message",clue);
  await typeWord(p,"ieu");
  await wait(p,".vault-log","ADIEU");
  await typeWord(p,"ADIEU");
  await wait(p,".vault-message","Already tried");
  await btn(p,"Backspace").click();
  assert.equal(await p.locator(".vault-input").textContent(),"ADIE");
  await p.keyboard.press("Escape");
  await typeWord(p,"LOOPS");
  await shot(p,"vault-clue");
  await p.locator(".nav-button").click();
  await btn(p,"Keep playing").click();
  await reload(p,"vault");
  assert.deepEqual(await history(p),["ADIEU","LOOPS"]);
  await typeWord(p,answer);
  await wait(p,".strategy-notice","Vault opened");
  assert.equal(await p.locator(".vault-locks").textContent(),answer);
  assert.equal(await p.evaluate(()=>localStorage.getItem("playroom.vault.best.5")),"3");
  await shot(p,"vault-solved");
  await btn(p,"Play again").click();
  const fresh=await localPosition(p,"vault");
  assert.notEqual(fresh.answer,answer);
  assert.deepEqual(await history(p),[]);
  for(const guess of ["ADIEU","LOOPS","NOTES","HANDS","ARISE"])await typeWord(p,guess);
  await wait(p,".strategy-notice","1 guess left");
  assert.equal(await p.locator(".vault-keys").getAttribute("aria-label"),"1 guess left");
  await typeWord(p,"PEARS");
  await wait(p,".strategy-notice","Out of guesses");
  assert.equal(await p.locator(".vault-locks").textContent(),fresh.answer);
  await reload(p,"vault");
  await wait(p,".strategy-notice","Out of guesses");
  await btn(p,"Play again").click();
  const other=await localPosition(p,"vault");
  await puzzle(p);
  assert.notEqual((await localPosition(p,"vault")).answer,other.answer);
  await p.close();
  console.log("Vault solo passed keyboard, editing, hints, invalid words, duplicates, reload, loss, best and replay.");
}

async function vaultLocal() {
  const p=await open(true);
  await begin(p,"vault","local",4);
  const {answer,clue}=await localPosition(p,"vault");
  await shot(p,"vault-phone");
  assert.equal(await btn(p,"Clue").count(),0);
  const guesses=Object.keys(vaultWords).filter(w=>w.length===4 && w!==answer &&
    [...w].every((l,i)=>l!==answer[i])).slice(0,3);
  for (let i=0;i<guesses.length;i++) {
    await typeWord(p,guesses[i],true);
    await wait(p,".strategy-notice","Player "+(2-i%2));
    if(i===1) {
      assert.ok(!(await p.locator(".vault-message").textContent()).includes(clue));
      await reload(p,"vault");
    }
  }
  await wait(p,".vault-message",clue);
  await shot(p,"vault-phone-tries");
  await typeWord(p,answer,true);
  await wait(p,".strategy-notice","Player 2 wins");
  assert.deepEqual(await points(p),[0,7]);
  await btn(p,"Play again").tap();
  await wait(p,".strategy-notice","Player 2");
  await wait(p,".strategy-title","Round 2");
  assert.deepEqual((await save(p,"vault")).scores,[0,1,0]);
  const roundTwo=(await localPosition(p,"vault")).answer;
  const oneLock=Object.keys(vaultWords).find(w=>w.length===4 && [...w].filter((l,i)=>l===roundTwo[i]).length===1);
  assert.ok(oneLock);
  await typeWord(p,oneLock,true);
  await wait(p,".strategy-notice","Player 1");
  assert.equal(await p.locator(".vault-earned").getAttribute("aria-label"),"1 point");
  assert.equal(await p.locator(".vault-seat").getAttribute("aria-label"),"Player 2");
  await p.close();
  console.log("Vault local passed touch keyboard, clue unlock, shared scores, refresh, solve bonus and alternating starters.");
}

async function trailsSolo() {
  const p=await open();
  await begin(p,"trails","solo",6);
  const {words,paths,board}=await visible(p);
  assert.equal(words.length,8);
  await shot(p,"trails-start");
  await btn(p,"Hint").click();
  assert.equal(await p.locator(".trail-tile.hint").count(),1);
  await btn(p,"Hint").click();
  assert.equal(await p.locator(".trail-tile.hint").count(),2);
  await reload(p,"trails");
  assert.equal(await p.locator(".trail-tile.hint").count(),2);
  const directions=await p.locator(".trail-preview .sr-only").textContent();
  for(const step of [1,2]) {
    const cell=p.locator('.trail-tile[data-hint="'+step+'"]');
    assert.equal(await cell.getAttribute("aria-description"),"Hint step "+step);
    assert.ok(directions.includes("Step "+step+". "+await cell.getAttribute("aria-label")+"."));
  }
  await p.keyboard.press("Tab");
  await p.locator('.trail-tile[data-hint="1"]').focus();
  assert.equal(await p.locator('.trail-tile[data-hint="1"]').evaluate(el=>getComputedStyle(el,"::after").content),'"1"');
  await shot(p,"trails-hint");
  await btn(p,"Clear hint").click();
  assert.equal(await p.locator(".trail-tile[aria-description]").count(),0);
  await tile(p,0).focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Space");
  assert.equal(await tile(p,7).getAttribute("aria-pressed"),"true");
  await p.keyboard.press("Backspace");
  assert.equal(await p.locator(".trail-tile[aria-pressed=true]").count(),0);
  await clickPath(p,paths[0].slice(0,2));
  await reload(p,"trails");
  assert.equal(await p.locator(".trail-preview b").textContent(),words[0].slice(0,2));
  await tile(p,paths[0][1]).click();
  assert.equal(await p.locator(".trail-tile[aria-pressed=true]").count(),1);
  await btn(p,"Clear trail").click();
  await drag(p,[...paths[0]].reverse());
  await p.locator(".claimed").first().waitFor();
  await clickPath(p,paths[0]);
  await wait(p,".trail-preview","Already found");
  await p.keyboard.press("Escape");
  await btn(p,"Pause").click();
  const time=await p.locator(".trail-stats b").first().innerText();
  await reload(p,"trails");
  await btn(p,"Resume").waitFor();
  assert.equal(await p.locator(".trail-tile").count(),0);
  assert.equal(await p.locator(".trail-stats b").first().innerText(),time);
  await btn(p,"Resume").click();
  assert.deepEqual((await visible(p)).board,board);
  for(let i=1;i<words.length;i++){
    await drag(p,i%2 ? paths[i] : [...paths[i]].reverse());
    assert.equal(await p.locator(".claimed").count(),i+1,"Drag "+words[i]);
    if(i===3)await shot(p,"trails-mid");
  }
  await wait(p,".strategy-notice","All words found");
  assert.ok(await p.evaluate(()=>localStorage.getItem("playroom.trails.best.6"))!==null);
  await shot(p,"trails-solved");
  await btn(p,"Play again").click();
  assert.notDeepEqual((await visible(p)).board,board);
  await p.close();
  console.log("Trails solo passed hint steps, backtracking, arrows, pause, resume, drag, reverse, duplicates and record.");
}

async function trailsLocal(){
  const p=await open(true);
  await begin(p,"trails","local",5);
  const {board,words,paths}=await visible(p);
  const score=[0,0];
  for(let i=0;i<words.length;i++){
    await wait(p,".strategy-notice","Player "+(1+i%2));
    await clickPath(p,i%2 ? paths[i] : [...paths[i]].reverse(),true);
    const bonus=i>0 && words[i].includes(words[i-1].at(-1)) ? 3 : 0;
    score[i%2]+=words[i].length+bonus;
    assert.deepEqual(await points(p),score);
    if(i===2){
      await reload(p,"trails");
      assert.deepEqual((await visible(p)).board,board);
      assert.deepEqual(await points(p),score);
      await shot(p,"trails-phone");
    }
  }
  await wait(p,".strategy-notice",score[0]===score[1] ? "tie" : "Player "+(score[0]>score[1]?1:2)+" wins");
  await btn(p,"Play again").tap();
  await wait(p,".strategy-notice","Player 2");
  await wait(p,".strategy-title","Round 2");
  assert.deepEqual(await points(p),[0,0]);
  await clickPath(p,(await visible(p)).paths[0],true);
  await puzzle(p);
  assert.deepEqual(await points(p),[0,0]);
  await wait(p,".strategy-notice","Player 2");
  await p.close();
  console.log("Trails local passed touch, reverse paths, all point awards, round scores, reload and fresh puzzles.");
}

async function online(game){
  const host=await open();
  const guest=await open(true);
  const vault=game==="vault";
  await begin(host,game,"online",5);
  await join(guest,host.url(),!vault);
  const players=[host,guest];
  await Promise.all(players.map(p=>ready(p,game)));
  await wait(host,".strategy-notice","Your turn");
  await wait(guest,".strategy-notice","Friend’s turn");
  const initial=rooms.get(host).position;
  const dropped=await dropMoveResponse(host);
  if(vault){
    await guest.keyboard.type("lo");
    assert.equal(await guest.locator(".vault-input").textContent(),"");
    assert.equal(await btn(guest,"Enter").isDisabled(),true);
  }else{
    assert.equal(await tile(guest,0).getAttribute("aria-disabled"),"true");
    await guest.touchscreen.tap(...await getCell(guest,0));
    assert.equal(await tile(guest,0).getAttribute("aria-pressed"),"false");
  }
  if(!vault){
    await tile(host,0).click();
    await reload(host,"trails");
    await wait(host,".strategy-notice","Your turn");
    assert.equal(await tile(host,0).getAttribute("aria-pressed"),"true");
    assert.equal(await tile(guest,0).getAttribute("aria-pressed"),"false");
    await btn(host,"Clear trail").click();
  }
  if(vault) {
    await host.keyboard.type("ad");
    await host.context().setOffline(true);
    await wait(host,".vault-message","Reconnecting");
    assert.equal(await btn(host,"Enter").isDisabled(),true);
    await host.context().setOffline(false);
    await wait(host,".vault-message","Earn a point");
    await reload(host,"vault");
    await wait(host,".strategy-notice","Your turn");
    assert.equal(await host.locator(".vault-input").textContent(),"AD");
    assert.equal(await guest.locator(".vault-input").textContent(),"");
    await host.keyboard.press("Escape");
  }
  const guesses=["ADIEU","LOOPS","ARISE"];
  const paths=vault ? [] : (await visible(host)).paths;
  const moves=vault ? 4 : paths.length;
  for(let i=0;i<moves;i++) {
    const p=players[i%2];
    await wait(p,".strategy-notice","Your turn");
    if(vault){
      const {answer,clue}=rooms.get(p).position;
      assert.equal(answer,"");
      if(i===3){
        const target=Object.keys(vaultWords).find(w=>w.length===5 && vaultWords[w]===clue);
        assert.ok(target);
        guesses.push(target);
      }else assert.equal(clue,"");
      await typeWord(p,guesses[i],p===guest);
    }else{
      if(p===guest)await clickPath(p,paths[i],true);
      else await drag(p,[...paths[i]].reverse());
    }
    await Promise.all(players.map(q=>room(q,r=>r.position.moves.length===i+1,"move "+i)));
    assert.deepEqual(rooms.get(host).position,rooms.get(guest).position);
    if(i===1){
      await reload(guest,game);
      await wait(guest,".strategy-notice","Friend’s turn");
      await shot(guest,game+"-guest");
    }
  }
  assert.ok(dropped());
  const end=rooms.get(host);
  assert.equal(end.status,"ended");
  if(vault) assert.equal(end.position.answer,guesses.at(-1));
  else {
    const scores=[0,0];
    initial.words.forEach((w,i)=>{
      scores[i%2]+=w.length + (i>0 && w.includes(initial.words[i-1].at(-1)) ? 3 : 0);
    });
    assert.deepEqual(end.position.points,scores);
  }
  await Promise.all(players.map(async p=>{
    await btn(p,"Play again").waitFor();
    assert.deepEqual(await points(p),end.position.points);
  }));
  await rematch(players,2);
  await wait(guest,".strategy-notice","Your turn");
  const next=rooms.get(host);
  if(vault)assert.equal(next.position.answer,"");
  else assert.notEqual(next.position.theme,initial.theme);
  assert.deepEqual(next.position.moves,[]);
  assert.deepEqual(next.scores,end.scores);
  await leaveRoom(host,guest);
  await Promise.all(players.map(p=>p.close()));
  console.log(names[game]+" online passed two browsers, invitation, turn checks, response loss, refresh, rematch and leaving.");
}

async function checkSizes(p,title) {
  await p.evaluate(()=>document.fonts.ready);
  const problems=[];
  for(const [width,height] of screens) {
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(()=>{
      const errors=[];
      const rect=el=>el.getBoundingClientRect();
      const box=s=>rect(document.querySelector(s));
      function overlap(a,b){
        return a.left<b.right-.5 && b.left<a.right-.5 && a.top<b.bottom-.5 && b.top<a.bottom-.5;
      }
      const selectors=[".brand","nav",".strategy-title",".strategy-stage",".strategy-rail"];
      for(const [i,sel] of selectors.entries()){
        const r=box(sel);
        if(r.top<-.5 || r.left<-.5 || r.bottom>innerHeight+1 || r.right>innerWidth+1)
          errors.push(sel+" offscreen "+Math.round(r.bottom-innerHeight));
        for (const other of selectors.slice(0,i)) if(overlap(r,box(other)))errors.push(sel+" overlaps "+other);
      }
      const outer=box(".strategy-stage"), frame=box(".vault-case,.trail-frame");
      if(Math.abs(frame.height-frame.width)>1 || Math.abs(frame.height-outer.height)>1 ||
          Math.abs(frame.width-outer.width)>1)errors.push("stretched board");
      for(const el of document.querySelectorAll(".strategy-tools,.duel-player,.strategy-rail,.trail-words li,.vault-center,.vault-keyboard,.vault-message,.trail-preview")){
        if(el.scrollWidth>el.clientWidth+1)errors.push(el.className+" overflows");
      }
      if(document.querySelector(".vault-log") && (overlap(box(".vault-log"),box(".vault-locks")) ||
          overlap(box(".vault-log"),box(".vault-keys"))))errors.push("history overlaps");
      return errors;
    });
    if(issues.length)problems.push([width,height,issues]);
  }
  assert.deepEqual(problems,[],title+" "+JSON.stringify(problems));
  await p.setViewportSize({width:390,height:844});
}
async function layout(){
  for(const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const p=await open(phone);
    await home(p);
    if(phone)await shot(p,"library-phone");
    else await shot(p,"library");
    for(const game of ["vault","trails"]) {
      for(const mode of ["solo","local","online"]) {
        await begin(p,game,mode,6);
        let guest;
        if(mode==="online"){
          guest=await open(!phone);
          await join(guest,p.url());
          await wait(p,".strategy-notice","Your turn");
        }
        if(game==="vault" && mode!=="online") {
          const {answer}=await localPosition(p,game);
          const words=Object.keys(vaultWords).filter(w=>w.length===6 && w!==answer);
          if(mode==="solo")await btn(p,"Clue").click();
          for(const w of words.slice(0,5))await typeWord(p,w);
        }
        if(game==="trails" && mode==="solo")await btn(p,"Hint").click();
        if (game==="vault" && mode==="local") {
          await typeWord(p,"ZZZZZZ");
          await wait(p,".vault-message","dictionary");
        }
        await checkSizes(p,[game,mode,phone].join(" "));
        if(guest){
          await leaveRoom(p,guest);
          await guest.close();
        }
      }
    }
    await p.close();
  }
  console.log("Word games fit "+screens.length+" screen sizes in solo, same-device and online play.");
}

// Only the production build uses fingerprinted module paths. Interrupt the
// actual HTTP requests and recover using the same button offered to players.
async function recovery() {
  for(const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const host=await open(!phone);
    let built=false;
    host.on("request",r=>{if(r.url().includes("/assets/page-"))built=true;});
    await home(host);
    if(!built) {
      console.log("Use npm start to exercise interrupted production downloads.");
      await host.close();
      return;
    }
    const p=await open(phone);
    const page="**/assets/page-*.js";
    const words="**/assets/WordMatch-*.js";
    await p.route(page,r=>r.abort("failed"));
    await p.goto(host.url()+"?game=vault&mode=solo&size=4");
    await btn(p,"Reload").waitFor();
    await p.unroute(page);
    await btn(p,"Reload").click();
    await ready(p,"vault");
    await wait(p,".strategy-title","4 letters");
    await btn(p,"Enable sound").waitFor();
    await p.close();

    // The guest joins successfully, but loses the game download before the
    // board appears. The host can still play while the guest reconnects.
    const guest=await open(phone);
    await begin(host,"trails","online",5);
    await guest.route(words,r=>r.fulfill({status:503,body:"Temporarily unavailable"}));
    await join(guest,host.url());
    await btn(guest,"Reload").waitFor();
    await wait(host,".strategy-notice","Your turn");
    const {paths}=await visible(host);
    await clickPath(host,paths[0]);
    await wait(host,".strategy-notice","Friend’s turn");
    await guest.unroute(words);
    await btn(guest,"Reload").click();
    await wait(guest,".strategy-notice","Your turn");
    assert.equal(guest.url(),host.url());
    assert.equal(rooms.get(guest).seat,2);
    assert.deepEqual(rooms.get(guest).position,rooms.get(host).position);
    await clickPath(guest,paths[1],phone);
    await wait(host,".strategy-notice","Your turn");
    assert.deepEqual(await points(host),await points(guest));
    await leaveRoom(host,guest);
    await Promise.all([host.close(),guest.close()]);
  }
  console.log("A missed lobby download and a failed game download both recover. Room seats, turns and points survive.");
}

await run({layout,vaultSolo,vaultLocal,trailsSolo,trailsLocal,vaultOnline:()=>online("vault"),trailsOnline:()=>online("trails"),recovery});
