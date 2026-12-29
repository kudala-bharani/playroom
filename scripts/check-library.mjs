import assert from "node:assert/strict";
import { btn, home, join, leaveRoom, open, room, run, select, shot } from "./board-browser.mjs";
import { screens } from "./screen-sizes.mjs";

const packGames = ["checkers", "reversi", "ladders", "hangman", "merge", "angle", "quiz", "lines", "rally"];
const latest = ["curling", "bank", "conquest", "auction", "sprint", "echo"];
const sections = {
  Party: [...latest, "sketch", "trivia", "signal", "sync"],
  New: latest,
  Board: ["tic", "four", "ludo", "chess", "boxes", "conquest", "mancala", "ladders", "lines", "checkers", "reversi"],
  Words: ["sprint", "vault", "trails", "hangman"],
  Puzzles: ["echo", "memory", "sudoku", "merge", "angle", "quiz"],
  Arcade: ["curling", "snake", "rally"],
};

async function filter(p, name) {
  const button = btn(p, name);
  await button.focus();
  await button.press("Enter");
  await p.locator(".game-filter [aria-pressed=true]").filter({hasText:name}).waitFor();
  const games = await p.locator(".game-card").evaluateAll(cards => cards.map(c => c.classList[1].slice(5)));
  assert.equal(new URL(p.url()).searchParams.get("category"), name==="All"?null:name.toLowerCase());
  if (name==="All") assert.equal(games.length, 30);
  else assert.deepEqual(games, sections[name]);
  assert.equal(await p.getByRole("status").first().textContent(), games.length+" games shown");
}

async function layout(phone = false) {
  const p = await open(phone);
  const slug = phone ? "mobile" : "desktop";
  await home(p);
  const issues = [];
  const extra = [[320,640],[374,700],[548,850],[549,844],[631,844],[791,844],[948,985],[1119,800],[1120,800],[1400,784],[2560,1440]];
  for (const [width, height] of [...screens, ...extra]) {
    await p.setViewportSize({width, height});
    const errors = await p.evaluate(() => {
      const problems = new Set();
      const rect = el => el.getBoundingClientRect();
      const box = name => rect(document.querySelector(name));
      const overlap = (a,b) => a.left < b.right-0.75 && b.left < a.right-0.75 && a.top < b.bottom-0.75 && b.top < a.bottom-0.75;
      const cards = [...document.querySelectorAll(".game-card")];
      const grid = box(".game-grid");
      const filters = box(".game-filter");
      const welcome = box(".welcome");
      const navigation = box(".topbar");
      if (document.documentElement.scrollWidth>innerWidth+1 || navigation.top < -1 || welcome.top<navigation.bottom-1 ||
        filters.top<welcome.bottom-1 || grid.top<filters.bottom || box(".promise").top<grid.bottom+6) problems.add("section alignment");
      if (grid.top>innerHeight-54) problems.add("cards not visible");
      for (const filter of document.querySelectorAll(".game-filter button")) {
        const {x, right, height} = rect(filter);
        if (x < 3 || right>innerWidth-3 || height<34 || filter.scrollWidth>filter.clientWidth+1) problems.add(filter.innerText+" filter");
      }
      for (const [i,card] of cards.entries()) {
        const edge = rect(card);
        if (edge.left<5 || edge.right>innerWidth-5 || edge.bottom>grid.bottom+1 ||
          cards.slice(0,i).some(other=>overlap(edge,rect(other)))) problems.add("card bounds");
        const title = card.querySelector("strong");
        const text = rect(title);
        if (title.scrollWidth > title.clientWidth+1 || text.right>edge.right-4) problems.add(title.innerText+" title");
        if (Number.parseFloat(getComputedStyle(title).fontSize) < 14) problems.add("tiny type");
        const meta = rect(card.querySelector(".card-meta"));
        const button = rect(card.querySelector(".play-pill"));
        if (button.left<meta.right+1 || button.top<text.bottom-1 || meta.top < text.bottom || button.right>edge.right-6) problems.add(title.innerText+" spacing");
        const toy = rect(card.querySelector(".main-toy"));
        const art = rect(card.querySelector(".game-art"));
        if (toy.width < art.width*.38 || toy.height<art.height*.48) problems.add(title.innerText+" artwork");
      }
      return [...problems];
    });
    if (errors.length) issues.push([width,height,errors]);
  }
  for (const [width,height] of phone ? [[320,568],[390,844],[844,390]] : [[1440,900],[1280,720],[948,985],[1120,800]]) {
    await p.setViewportSize({width,height});
    await shot(p, slug+"-"+width);
    await filter(p,"New");
    await shot(p, slug+"-"+width+"-new");
    await filter(p,"All");
  }
  await p.close();
  assert.deepEqual(issues, [], slug+" "+JSON.stringify(issues.slice(0,4)));
  console.log("All 30 games and seven filters fit",screens.length+extra.length, slug, "viewports.");
}

async function partySetup() {
  const p=await open(true);
  await home(p);
  await filter(p,"New");
  const titles=await p.locator(".game-card strong").allTextContents();
  const problems=[];
  for (const title of titles) {
    await select(p,title,"online");
    const group=p.getByRole("group",{name:"People, including you"});
    await btn(group,"4").tap();
    await btn(p,"3 bots").tap();
    await btn(group,"8").tap();
    assert.equal(await p.getByRole("group",{name:"Add bots"}).count(),0);
    await btn(group,"4").tap();
    await btn(p,"2 bots").tap();
    for (const [width,height] of [[320,500],[320,568],[360,640],[375,660],[414,715],[390,844],[568,320],[844,390],[1024,768]]) {
      await p.setViewportSize({width,height});
      const bad=await p.getByRole("dialog").evaluate(d=>{
        d.scrollTop=0;
        const {left,right,top,bottom}=d.getBoundingClientRect();
        const c=d.querySelector(".wide").getBoundingClientRect();
        const buttons=[...d.querySelectorAll("button")];
        const cut=buttons.some(el=>{
          const b=el.getBoundingClientRect();
          return b.x<left || b.right>right || b.height<32 || el.scrollWidth>el.clientWidth+1;
        });
        const close=d.querySelector(".close").getBoundingClientRect();
        const line=document.createRange();
        line.selectNodeContents(d.querySelector("h2"));
        const heading=line.getBoundingClientRect();
        return cut || c.bottom>bottom || c.top<top || heading.right>close.left && heading.top<close.bottom ?
          {cut,hidden:Math.round(c.bottom-bottom),overlap:Math.round(heading.right-close.left)} : null;
      });
      if (bad) problems.push({title,width,height,bad});
      if (bad || title==="Pocket Curling") await shot(p,"setup-"+title+"-"+width+"x"+height);
    }
    await btn(p,"Close").click();
    await p.getByRole("dialog").waitFor({state:"hidden"});
  }
  await p.close();
  assert.deepEqual(problems,[],JSON.stringify(problems.slice(0,8)));
  console.log("All six party setups fit from 320px to tablet, including maximum room options.");
}

async function hover() {
  for (const withMotion of [false,true]) {
    const p=await open(false,withMotion);
    await home(p);
    for (const name of ["Ludo","Checkers","Reversi"]) {
      const card=btn(p,"Play "+name);
      await card.scrollIntoViewIfNeeded();
      const edge=await card.boundingBox();
      await p.mouse.move(edge.x+edge.width/2,edge.y+edge.height-1);
      const stable=await card.evaluate(async el=>{
        const top=el.getBoundingClientRect().top;
        for (let n=0;n<18;n++) {
          await new Promise(requestAnimationFrame);
          if (!el.matches(":hover") || Math.abs(el.getBoundingClientRect().top-top)>.2) return false;
        }
        return true;
      });
      assert.ok(stable,name+" bottom edge should remain clickable");
      await p.mouse.down();
      await p.mouse.up();
      await p.getByRole("dialog").waitFor();
      await btn(p,"Close").click();
    }
    await p.close();
  }
  console.log("Card edges remain clickable with regular and reduced motion.");
}

async function browse(phone=false) {
  const p=await open(phone);
  await home(p);
  for (const name of [...Object.keys(sections),"All","New"]) await filter(p,name);
  await p.reload();
  await p.locator(".group-new").waitFor();
  assert.equal(await p.locator(".game-card").count(),latest.length);
  await filter(p,"Arcade");
  await btn(p,"Play Road Rally").scrollIntoViewIfNeeded();
  const before=await p.evaluate(()=>scrollY);
  await select(p,"Road Rally","solo");
  await p.locator(".strategy-title").waitFor();
  assert.equal(await p.evaluate(()=>scrollY),0);
  await btn(p,"All games").click();
  await p.locator(".game-grid").waitFor();
  assert.equal(await p.locator(".game-card").count(), sections.Arcade.length);
  assert(Math.abs(await p.evaluate(()=>scrollY)-before)<3,"Library restored its scroll position");
  assert.equal(new URL(p.url()).search,"?category=arcade");
  await filter(p,"All");
  await btn(p,"Play Wild Lines").scrollIntoViewIfNeeded();
  await btn(p,"Play Wild Lines").click();
  await p.getByRole("dialog").waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({state:"hidden"});
  await select(p,"Hangman","local");
  await btn(p,"Start game").click();
  await p.locator(".strategy-title").waitFor();
  await btn(p,"How to play").click();
  await btn(p,"Got it").click();
  await p.reload();
  await p.locator(".strategy-title").waitFor();
  assert.equal(await p.evaluate(()=>scrollY),0);
  await btn(p,"All games").click();
  await btn(p,"Play Hangman").waitFor();
  await p.close();
  console.log("Keyboard filters, game launch, return to category, scroll, rules and reload on",phone?"mobile.":"desktop.");
}

async function links() {
  const p=await open();
  await home(p);
  const origin=p.url();
  for (const suffix of ["?category=unknown","?game=ladders&mode=local&bots=3",
      "?game=checkers&mode=solo&first=0","?game=reversi&mode=solo&level=unknown",
      "?game=rally&mode=solo&speed=invalid","?game=merge&mode=local&target=65",
      "?game=echo&mode=local&players=6","?game=curling&mode=solo&rounds=90","?game=auction&mode=local&seconds=16"]) {
    await p.goto(origin+suffix);
    await btn(p,"Enable sound").waitFor();
    await p.locator(".group-all").waitFor();
    await btn(p,"Play Road Rally").waitFor();
  }
  await p.goto(origin+"?category=words");
  await p.locator(".group-words").waitFor();
  await select(p,"Hangman","solo");
  await p.locator(".hangman-match").waitFor();
  await p.keyboard.press("a");
  await p.waitForFunction(()=>JSON.parse(sessionStorage.getItem("playroom.hangman"))?.position.moves.length===1);
  const before=await p.evaluate(()=>JSON.parse(sessionStorage.getItem("playroom.hangman")));
  await p.goBack();
  await p.locator(".group-words").waitFor();
  await p.goForward();
  await p.locator(".hangman-match").waitFor();
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const restored=await p.evaluate(()=>JSON.parse(sessionStorage.getItem("playroom.hangman")));
  assert.deepEqual(restored, {...before, options: {...before.options, resume:true}});
  await btn(p,"All games").click();
  await btn(p,"Leave").click();
  await p.locator(".group-words").waitFor();
  assert.equal(await p.evaluate(()=>sessionStorage.getItem("playroom.hangman")),null);
  await p.close();
  console.log("Malformed addresses fall back to the library. Browser history restores the category and current puzzle.");
}

async function temporary() {
  // A browser that blocks saving progress must still be able to play a round.
  // Keep the suite's muted audio preference independent of the simulated error.
  for (const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const p=await open(phone);
    await p.addInitScript(()=>{
      for (const method of ["getItem","setItem","removeItem"]) {
        const previous=Storage.prototype[method];
        Storage.prototype[method]=function(key,...args) {
          if (key==="playroom.sound") return previous.call(this,key,...args);
          throw new DOMException("Storage unavailable","SecurityError");
        };
      }
    });
    await home(p);
    const origin=p.url();
    for (const game of packGames) {
      await p.goto(origin+"?game="+game+"&mode=local");
      await p.locator("."+game+"-match").waitFor();
      await btn(p,"Enable sound").waitFor();
      switch (game) {
        case "checkers":
        case "reversi":
          if (game === "checkers") await p.locator(".disc-cell.source").first().click();
          await p.locator(".disc-cell.target").first().click();
          await p.locator('.disc-grid[data-moves="1"]').waitFor();
          break;
        case "ladders":
          await btn(p,"Roll die").click();
          await p.locator(".ladders-player b").first().filter({hasText:"Square"}).waitFor();
          break;
        case "hangman":
          await p.locator("#secret-word").fill("kite");
          await btn(p,"Lock in word").click();
          await btn(p,"I’m ready").click();
          await p.keyboard.press("a");
          await p.locator(".brain-key[data-state]").waitFor();
          break;
        case "quiz":
          await p.keyboard.press("1");
          await p.locator(".quiz-answer").waitFor();
          break;
        case "angle":
          await p.keyboard.press("9");
          await p.keyboard.press("0");
          assert.equal(await p.locator(".angle-field output").innerText(),"90°");
          await btn(p,"Submit estimate").click();
          await p.locator(".angle-field").waitFor({state:"hidden"});
          break;
        case "merge":
          for (const key of ["ArrowRight","ArrowUp","ArrowLeft","ArrowDown"]) await p.keyboard.press(key);
          await p.locator('.merge-frame:not([data-ticks="0"])').waitFor();
          break;
        case "rally":
          await btn(p,"Start").click();
          await p.locator('.rally-frame:not([data-ticks="0"])').waitFor();
          await btn(p,"Pause").click();
          break;
        case "lines":
          await p.locator(".lines-cell.playable").first().click();
          await p.locator(".lines-cell.claimed").waitFor();
          break;
      }
      await btn(p,"All games").click();
      await btn(p,"Leave").click();
      await btn(p,"Play Hangman").waitFor();
    }
    await p.close();
  }
  console.log("All nine same-device games still accept moves when saving progress is blocked.");
}

async function guides() {
  const keys = {checkers:"Enter",reversi:"Enter",ladders:"Space",hangman:"a",quiz:"1",angle:"9",lines:"w",merge:"ArrowRight",rally:"ArrowLeft"};
  for (const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const p=await open(phone);
    await home(p);
    const origin=p.url();
    for (const game of packGames) {
      await p.goto(origin+"?game="+game+"&mode=local");
      await p.locator("."+game+"-match").waitFor();
      await p.waitForFunction(g=>sessionStorage.getItem("playroom."+g)!==null,game);
      const before=await p.evaluate(g=>sessionStorage.getItem("playroom."+g),game);
      await btn(p,"How to play").click();
      const rules=p.getByRole("dialog");
      assert.equal(await rules.locator(".rules li").count(),4);
      // Space activates the focused close button. Click the text before testing a game shortcut.
      await rules.locator("li").first().click();
      await p.keyboard.press(keys[game]);
      assert.equal(await p.evaluate(g=>sessionStorage.getItem("playroom."+g),game),before,"Help blocks "+game+" controls");
      for (const [width,height] of (phone ? [[390,844],[320,568],[568,320],[844,390]] : [[1280,720],[768,1024]])) {
        await p.setViewportSize({width,height});
        const box = await rules.evaluate(dialog=>{
          const rect=dialog.getBoundingClientRect();
          const button=dialog.querySelector(".pill").getBoundingClientRect();
          return {outside: rect.left < 0 || rect.right > innerWidth+1 || rect.top < 0 || rect.bottom > innerHeight+1,
            overflow:dialog.scrollWidth>dialog.clientWidth+1, clipped:button.bottom>rect.bottom+2 && getComputedStyle(dialog).overflowY==="hidden"};
        });
        assert.deepEqual(box,{outside:false,overflow:false,clipped:false},game+" guide at "+width);
        if (game==="merge" && width===320 || game==="ladders" && width===568) await shot(p,game+"-guide-"+width);
      }
      await btn(p,"Got it").click();
      await rules.waitFor({state:"hidden"});
      assert.equal(await p.evaluate(g=>sessionStorage.getItem("playroom."+g),game),before);
    }
    await p.close();
  }
  console.log("All nine guides open and close at phone, tablet and desktop sizes without passing moves to the board.");
}

async function recovery() {
  for (const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const host=await open(!phone);
    let built=false;
    host.on("request",req=>{if (req.url().includes("/assets/page-")) built=true;});
    await home(host);
    if (!built) {
      await host.close();
      console.log("Use a production build for interrupted game downloads.");
      return;
    }
    const origin=host.url();
    for (const [game,setting,chunk] of [["rally","speed=turbo","RallyMatch"],["merge","target=512","MergeMatch"]]) {
      const p=await open(phone);
      const route="**/assets/"+chunk+"-*.js";
      await p.route(route,r=>r.abort("failed"));
      const url=origin+"?game="+game+"&mode=local&"+setting;
      await p.goto(url);
      await btn(p,"Reload").waitFor();
      await p.unroute(route);
      await btn(p,"Reload").click();
      await p.locator("."+game+"-match").waitFor();
      assert.equal(p.url(),url);
      await btn(p,"Enable sound").waitFor();
      await p.close();
    }
    // A lost game file shouldn't lose the seat issued by the room.
    const guest=await open(phone);
    const chunk="**/assets/PackMatch-*.js";
    await select(host,"Hangman","online");
    await btn(host,"Create room").click();
    await room(host,r=>r.status==="waiting","created");
    await guest.route(chunk,r=>r.fulfill({status:503,body:"Temporary issue"}));
    await join(guest,host.url());
    await btn(guest,"Reload").waitFor();
    await host.locator(".hangman-match").waitFor();
    await host.locator("#secret-word").fill("KITE");
    await btn(host,"Lock in word").click();
    const played=await room(host,r=>r.position.phase==="guessing","host locked word");
    await guest.unroute(chunk);
    await btn(guest,"Reload").click();
    await guest.locator(".hangman-match").waitFor();
    const restored=await room(guest,r=>r.position.phase==="guessing","restored opponent");
    assert.equal(restored.seat,2);
    assert.deepEqual(restored.position,played.position);
    await leaveRoom(host,guest);
    await Promise.all([host.close(),guest.close()]);
  }
  console.log("All three new game downloads recover with settings, seats and moves intact.");
}

await run({
  layout: () => layout(),
  mobile: () => layout(true),
  browse: () => browse(),
  touch: () => browse(true),
  partySetup, hover, links, recovery, guides, temporary,
});
