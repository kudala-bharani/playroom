import assert from "node:assert/strict";
import { screens } from "./screen-sizes.mjs";
import {
  open, shot, btn, wait, home, join, room, rooms, rematch, leaveRoom, restart, dropMoveResponse, run,
} from "./board-browser.mjs";

const snake = p => p.locator(".snake-frame");
const ticks = async p => Number(await snake(p).getAttribute("data-ticks"));
const cell = (p, i) => p.locator('[data-cell="' + i + '"]');
const selected = p => p.locator(".sudoku-cell.selected");
const board = p => p.locator("[data-cell]").evaluateAll(els => els.map(e => Number(e.dataset.value)));
const duel = p => p.locator(".duel-player b").evaluateAll(els => els.map(e => Number(e.textContent)));

async function begin(p, game, mode, setting = "") {
  await btn(p, "Play " + game).click();
  assert.equal(await p.locator(".segments button[aria-pressed=true]").textContent(), game === "Snake" ? "classic" : "easy");
  if (setting) await p.locator(".segments button").filter({hasText:setting}).click();
  await p.locator(".mode").nth({solo:0, local:1, online:2}[mode]).click();
  await p.locator(mode === "online" ? ".room-code" : game === "Snake" ? ".snake-frame" : ".sudoku-frame").waitFor();
}
async function reload(p, locator) {
  await p.reload();
  await btn(p, "Enable sound").waitFor();
  await p.locator(locator).waitFor();
}
async function checkLayout(p, name) {
  await p.evaluate(() => document.fonts.ready);
  const issues = [];
  for (const [width,height] of screens) {
    await p.setViewportSize({width,height});
    const problems = await p.evaluate(() => {
      const errors = [];
      const rect = el => el.getBoundingClientRect();
      const selectors = [".brand", "nav", ".strategy-title", ".strategy-stage", ".strategy-rail"];
      const overlap = (a,b) => a.left < b.right-.5 && b.left < a.right-.5 && a.top < b.bottom-.5 && b.top < a.bottom-.5;
      const boxes = selectors.map(s => rect(document.querySelector(s)));
      for (const [i,box] of boxes.entries()) {
        if (box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom > innerHeight + 1) {
          errors.push(selectors[i] + " outside " + Math.round(box.bottom - innerHeight));
        }
        for (let n=0; n<i; n++) if (overlap(boxes[n], box)) errors.push(selectors[n]+" overlaps "+selectors[i]);
      }
      if (Math.abs(boxes[3].width-boxes[3].height)>1) errors.push("Board isn't square");
      for (const el of document.querySelectorAll(".strategy-tools,.strategy-rail,.duel-player,.arcade-stats,.sudoku-keys,.steer-pad")) {
        if (el.scrollWidth > el.clientWidth + 1 || el.matches(".strategy-tools") && rect(el).height > 51) errors.push(el.className);
      }
      return errors;
    });
    if (problems.length) issues.push([width,height,...problems]);
  }
  assert.deepEqual(issues, [], name + " " + JSON.stringify(issues));
  await p.setViewportSize({width:390,height:844});
}
async function library() {
  const p=await open(true);
  await home(p);
  const cards=p.locator(".game-card");
  for(let n=0;n<await cards.count();n++) {
    const game=await cards.nth(n).locator("strong").innerText();
    await cards.nth(n).tap();
    const choices=await p.locator(".mode strong").allTextContents();
    assert.equal(choices.length,3);
    assert.match(choices[0],/solo/i);
    assert.match(choices[1],/Same device|Two players/);
    assert.equal(choices[2],"Play online");
    for (const [width,height] of [[320,568],[568,320],[844,390],[1280,800],[390,844]]) {
      await p.setViewportSize({width,height});
      const visible=await p.locator(".dialog").evaluate(dialog=>{
        const box=dialog.getBoundingClientRect();
        return [...dialog.querySelectorAll(".mode,.small-line button")].every(button=>{
          const item=button.getBoundingClientRect();
          return item.top>=box.top && item.bottom<=box.bottom && item.right<=box.right && item.left>=box.left;
        });
      });
      assert.ok(visible,game+" mode choices at "+width+"×"+height);
      if (game==="Sudoku" && width===568) await shot(p,"sudoku-landscape-choices");
    }
    await btn(p,"Close").tap();
  }
  await p.close();
  console.log("All twenty games offer solo, shared-device and online play in five responsive layouts.");
}

async function layout() {
  for (const phone of process.env.WEBKIT ? [false,true] : [false]) {
    const p = await open(phone);
    for (const game of ["Snake", "Sudoku"]) {
      for (const mode of ["solo","local","online"]) {
        await home(p);
        await begin(p,game,mode,game === "Snake" ? "classic" : "medium");
        let guest;
        if (mode === "online") {
          guest = await open();
          await join(guest,p.url());
          await p.locator(".strategy-stage").waitFor();
        }
        await checkLayout(p,game+" "+mode);
        if (guest) { await leaveRoom(p,guest); await guest.close(); }
      }
    }
    await p.close();
    console.log("Both games in all three modes fit at",screens.length,phone?"WebKit sizes.":"Chrome sizes.");
  }
}

async function snakeSolo() {
  const p = await open(false,true);
  await home(p);
  await shot(p,"twenty-games");
  await begin(p,"Snake","solo","chill");
  await shot(p,"snake-ready");
  await p.keyboard.press("ArrowLeft");
  await p.waitForTimeout(300);
  assert.equal(await ticks(p),0,"cannot turn back through the neck");
  await p.keyboard.press("Space");
  await p.locator('.snake-frame[data-ticks="1"]').waitFor();
  await p.keyboard.press("w");
  await p.keyboard.press("ArrowDown");
  await p.locator('.snake-frame[data-dir="0"]').waitFor();
  await p.keyboard.press("Space");
  await btn(p,"Resume").waitFor();
  const paused = await ticks(p);
  await p.waitForTimeout(500);
  assert.equal(await ticks(p),paused);
  await reload(p,".snake-frame");
  assert.equal(await ticks(p),paused);
  await btn(p,"Resume").click();
  await btn(p,"How to play").click();
  const visible = await ticks(p);
  await p.waitForTimeout(370);
  assert.equal(await ticks(p),visible);
  await p.keyboard.press("Escape");
  await btn(p,"Resume").waitFor();
  await restart(p);
  assert.equal(await ticks(p),0);
  await btn(p,"Start").click();
  await btn(p,"Play again").waitFor();
  assert.equal(await ticks(p),9);
  assert.ok(Number(await snake(p).getAttribute("data-score"))>=1);
  await shot(p,"snake-end");
  const best = await p.locator(".arcade-stats b").last().innerText();
  assert.equal(best,await snake(p).getAttribute("data-score"));
  await btn(p,"Play again").click();
  await btn(p,"Start").waitFor();
  assert.equal(await p.locator(".arcade-stats b").last().innerText(),best);
  await btn(p,"All games").click();
  await begin(p,"Snake","solo","turbo");
  assert.equal(await p.locator(".arcade-stats b").last().innerText(),"0");
  await btn(p,"Up").click();
  await p.locator('.snake-frame[data-dir="0"]').waitFor();
  await p.evaluate(()=>window.dispatchEvent(new Event("blur")));
  await btn(p,"Resume").waitFor();
  await btn(p,"All games").click();
  await btn(p,"Leave").click();
  await p.close();
  console.log("Snake keyboard, reversal prevention, pause, reload, restart, collisions and speed-specific best passed.");
}

async function snakeDevice() {
  const p = await open(true);
  await home(p);
  await begin(p,"Snake","local","classic");
  await snake(p).tap();
  await wait(p,".strategy-notice","Player 2 is up");
  await shot(p,"snake-pass");
  const [first,second] = await duel(p);
  assert.ok(first>=1 && second===0);
  await p.waitForTimeout(300);
  assert.equal(await ticks(p),0);
  await reload(p,".snake-frame");
  await wait(p,".strategy-notice","Player 2 is up");
  const box = await snake(p).boundingBox();
  const x=box.x+box.width/2, y=box.y+box.height/2;
  await p.mouse.move(x,y);
  await p.mouse.down();
  await p.mouse.move(x,y-60,{steps:5});
  await p.mouse.up();
  await p.locator('.snake-frame[data-dir="0"]').waitFor();
  await wait(p,".strategy-notice","Player 1 wins");
  assert.deepEqual(await duel(p),[first,0]);
  await btn(p,"Play again").tap();
  await wait(p,".strategy-notice","Player 2’s run");
  await wait(p,".duel-player","1 win");
  await btn(p,"Right").tap();
  await wait(p,".strategy-notice","Player 1 is up");
  await btn(p,"Start").tap();
  await wait(p,".strategy-notice","tie");
  const scores = await duel(p);
  assert.equal(scores[0],scores[1]);
  await p.close();
  console.log("Snake on one device passed touch, swiping, handoff, restoration, wins, matching courses and ties.");
}

async function snakeOnline() {
  const host=await open(false,true), guest=await open(true);
  await home(host);
  await begin(host,"Snake","online","chill");
  await join(guest,host.url(),true);
  await Promise.all([host,guest].map(p => btn(p,"Start").waitFor()));
  const lost=await dropMoveResponse(host);
  await Promise.all([btn(host,"Start").click(),btn(guest,"Up").tap()]);
  await Promise.all([host,guest].map(p=>room(p,r=>r.status==="ended","snake finish")));
  await wait(host,".strategy-notice","You win");
  await wait(guest,".strategy-notice","Friend wins");
  assert.equal(lost(),true);
  const end=rooms.get(host);
  assert.deepEqual(end.position,rooms.get(guest).position);
  assert.deepEqual(end.scores,[1,0,0]);
  assert.deepEqual(end.position.runs.map(r=>r.ticks),[9,9]);
  await shot(guest,"snake-online-guest");
  await rematch([host,guest],2);
  await guest.reload();
  await btn(guest,"Start").waitFor();
  await btn(host,"Start").click();
  await wait(host,".strategy-notice","Run complete");
  await btn(guest,"Start").tap();
  await wait(host,".strategy-notice","Watching");
  await wait(host,".strategy-notice","tie");
  await wait(guest,".strategy-notice","tie");
  assert.deepEqual(rooms.get(host).scores,[1,0,1]);
  await rematch([host,guest],3);
  await leaveRoom(host,guest);
  await Promise.all([host.close(),guest.close()]);
  console.log("Snake online room code, simultaneous runs, lost reply, spectator view, scores and two rematches passed.");
}


// Use only the visible clues, without reading storage or the app's solver.
const units = i => {
  const ids = Array.from({length:9},(_,i)=>i);
  return [ids.map(n=>9*Math.floor(i/9)+n), ids.map(n=>i%9+9*n),
    ids.map(n=>Math.floor(i/27)*27+Math.floor(i%9/3)*3+9*Math.floor(n/3)+n%3)];
};
function solve(clues) {
  const grid=clues.slice();
  const peers=grid.map((_,i)=>units(i).flat());
  const search=()=>{
    let slot=-1, choices;
    for(let i=0; i<grid.length; i++) {
      if (grid[i]) continue;
      const possible=[1,2,3,4,5,6,7,8,9].filter(d=>!peers[i].some(n=>grid[n]===d));
      if (!possible.length) return false;
      if (!choices || possible.length<choices.length) { slot=i; choices=possible; }
    }
    if (slot<0) return true;
    for (const digit of choices) {
      grid[slot]=digit;
      if (search()) return true;
    }
    grid[slot]=0;
    return false;
  };
  assert.equal(grid.length,81);
  assert.ok(search());
  return grid;
}
const wrongDigit=(grid,correct)=>[1,2,3,4,5,6,7,8,9].find(n=>n!==correct && grid.filter(v=>v===n).length<9);
async function fill(p,i,n,touch=false) {
  const action=touch?"tap":"click";
  await cell(p,i)[action]();
  await btn(p,String(n))[action]();
  await p.locator('[data-cell="'+i+'"][data-value="'+n+'"]').waitFor();
}
async function sudokuSolo() {
  const p=await open(false,true);
  await home(p);
  await begin(p,"Sudoku","solo","hard");
  const puzzle=await board(p);
  const solution=solve(puzzle);
  assert.ok(puzzle.filter(Boolean).length<=30);
  await shot(p,"sudoku-hard");
  const i=puzzle.indexOf(0);
  assert.equal(Number(await selected(p).getAttribute("data-cell")),i);
  await p.keyboard.press("ArrowRight");
  assert.equal(Number(await selected(p).getAttribute("data-cell")),i+1);
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("n");
  await p.keyboard.press(String(solution[i]));
  assert.equal(await cell(p,i).innerText(),String(solution[i]));
  assert.deepEqual(await board(p),puzzle);
  await p.keyboard.press("Backspace");
  assert.equal(await cell(p,i).textContent(),"");
  await btn(p,String(solution[i])).click();
  await reload(p,".sudoku-frame");
  await cell(p,i).locator(".pencil-marks").waitFor();
  await btn(p,"All games").click();
  await btn(p,"Keep playing").click();
  await btn(p,"Erase").click();
  assert.equal(await cell(p,i).textContent(),"");
  await btn(p,"Pause").click();
  assert.equal(await p.locator(".sudoku-grid").isVisible(),false);
  const clock=p.locator(".sudoku-stats b").first();
  const time=await clock.innerText();
  await p.keyboard.press(String(solution[i]));
  await p.waitForTimeout(1300);
  assert.equal(await clock.innerText(),time);
  await reload(p,".sudoku-frame");
  await btn(p,"Resume").click();
  assert.deepEqual(await board(p),puzzle);
  await btn(p,String(wrongDigit(puzzle,solution[i]))).click();
  await wait(p,".puzzle-status","Try another");
  assert.equal(await p.locator(".sudoku-stats b").nth(1).innerText(),"1");
  await btn(p,"Hint").click();
  const hinted=Number(await selected(p).getAttribute("data-cell"));
  assert.equal(await p.locator(".hint-digit").textContent(),String(solution[hinted]));
  assert.ok((await p.locator(".puzzle-status").innerText()).includes(String(solution[hinted])));
  await shot(p,"sudoku-hint");
  await p.keyboard.press(String(solution[hinted]));
  await btn(p,"How to play").click();
  await btn(p,"Got it").click();
  await reload(p,".sudoku-frame");
  const current=await board(p);
  assert.equal(current[hinted],solution[hinted]);
  assert.equal(await p.locator(".sudoku-stats b").nth(1).innerText(),"1");
  for (const [idx,value] of current.entries()) if (!value) await fill(p,idx,solution[idx]);
  await wait(p,".strategy-notice","Puzzle solved!");
  await shot(p,"sudoku-result");
  const finished=await clock.innerText();
  assert.notEqual(finished,"00:00");
  assert.equal(await p.locator(".sudoku-stats b").last().innerText(),finished);
  await btn(p,"Play again").click();
  assert.notDeepEqual(await board(p),puzzle);
  assert.equal(await p.locator(".sudoku-stats b").last().innerText(),finished);
  const second=await board(p);
  await btn(p,"New puzzle").click();
  await btn(p,"Keep playing").click();
  assert.deepEqual(await board(p),second);
  await btn(p,"New puzzle").click();
  await btn(p.getByRole("dialog"),"New puzzle").click();
  assert.notDeepEqual(await board(p),second);
  await p.close();
  console.log("Sudoku hard solo passed keyboard, notes, reload, pause, mistakes, hints, complete solution, best time and fresh puzzles.");
}

async function sudokuDevice() {
  const p=await open(true);
  await home(p);
  await begin(p,"Sudoku","local","medium");
  const puzzle=await board(p);
  const solution=solve(puzzle);
  assert.equal(await btn(p,"Hint").count(),0);
  const i=puzzle.indexOf(0);
  await btn(p,"Notes").tap();
  await btn(p,String(solution[i])).tap();
  await cell(p,i).locator(".pencil-marks").waitFor();
  await btn(p,"Notes").tap();
  await btn(p,String(wrongDigit(puzzle,solution[i]))).tap();
  await wait(p,".strategy-notice","Player 2’s turn");
  assert.equal(await cell(p,i).textContent(),"","Player 2 cannot see Player 1's notes");
  assert.deepEqual(await duel(p),[0,0]);
  await reload(p,".sudoku-frame");
  await wait(p,".strategy-notice","Player 2’s turn");
  await btn(p,String(wrongDigit(puzzle,solution[i]))).tap();
  await wait(p,".strategy-notice","Player 1’s turn");
  await cell(p,i).locator(".pencil-marks").waitFor();
  const totals=[0,0];
  const grid=puzzle.slice();
  let turn=0;
  let seenBonus=false;
  for (let i=0; i<81; i++) if (!grid[i]) {
    await fill(p,i,solution[i],true);
    grid[i]=solution[i];
    const bonus=units(i).filter(group=>group.every(id=>grid[id])).length;
    totals[turn]+=1+bonus;
    turn=1-turn;
    assert.deepEqual(await duel(p),totals);
    if (bonus && !seenBonus) {
      await wait(p,".strategy-notice","bonus");
      await shot(p,"sudoku-bonus");
      seenBonus=true;
    }
  }
  assert.ok(seenBonus);
  assert.equal(totals[0]+totals[1],puzzle.filter(n=>!n).length+27);
  await btn(p,"Play again").tap();
  await wait(p,".strategy-notice","Player 2’s turn");
  await wait(p,".strategy-title","Round 2");
  assert.deepEqual(await duel(p),[0,0]);
  await p.close();
  console.log("Two-player Sudoku passed private notes on handoff, mistakes, rejoin, touch, all 27 bonuses and rotated rematch.");
}

async function sudokuOnline() {
  const host=await open(), guest=await open(true);
  await home(host);
  await begin(host,"Sudoku","online");
  await join(guest,host.url());
  await host.locator(".sudoku-frame").waitFor();
  const puzzle=await board(host);
  assert.deepEqual(await board(guest),puzzle);
  const solution=solve(puzzle);
  const grid=puzzle.slice();
  const players=[host,guest];
  const totals=[0,0];
  const first=puzzle.indexOf(0);
  const missed=await dropMoveResponse(host);
  await cell(guest,first).tap();
  assert.ok(await btn(guest,String(solution[first])).isDisabled());
  await guest.keyboard.press(String(solution[first]));
  assert.deepEqual(await board(guest),puzzle);
  await btn(host,String(wrongDigit(puzzle,solution[first]))).click();
  await Promise.all(players.map(p=>room(p,r=>r.position.attempts===1,"missed turn")));
  assert.ok(missed());
  assert.deepEqual(rooms.get(guest).position.mistakes,[1,0]);
  await wait(guest,".strategy-notice","Your turn");
  await btn(guest,"Notes").tap();
  await btn(guest,String(solution[first])).tap();
  await reload(guest,".sudoku-frame");
  await cell(guest,first).locator(".pencil-marks").waitFor();
  assert.equal(await cell(host,first).textContent(),"");
  const link=host.url();
  const code=new URL(link).searchParams.get("room");
  let turn=1, attempts=1;
  for (let i=0; i<81; i++) if (!puzzle[i]) {
    const current=players[turn];
    await wait(current,".strategy-notice","Your turn");
    await fill(current,i,solution[i],turn===1);
    grid[i]=solution[i];
    totals[turn]+=1+units(i).filter(group=>group.every(id=>grid[id])).length;
    attempts++;
    await Promise.all(players.map(p=>room(p,r=>r.code===code && r.position.attempts===attempts,"both clients")));
    assert.deepEqual(rooms.get(host).position,rooms.get(guest).position);
    assert.deepEqual(rooms.get(guest).position.points,totals);
    if (attempts===10) {
      await reload(host,".sudoku-frame");
      assert.deepEqual(await board(host),grid);
      await shot(guest,"sudoku-online");
    }
    turn=1-turn;
  }
  for (const p of players) {
    await btn(p,"Play again").waitFor();
    assert.deepEqual(await board(p),solution);
    assert.deepEqual(await duel(p),totals);
    assert.equal(rooms.get(p).status,"ended");
    assert.equal(rooms.get(p).position.bonus,3);
  }
  await rematch(players,2);
  await wait(guest,".strategy-notice","Your turn");
  assert.deepEqual(await board(host),await board(guest));
  assert.notDeepEqual(await board(host),puzzle);
  await leaveRoom(guest,host);
  await Promise.all(players.map(p=>p.close()));
  console.log("Online Sudoku passed link invitations, turn enforcement, dropped reply, private notes, reload, all moves and rematch.");
}

async function snakeRecovery() {
  const host=await open(), guest=await open(true);
  await home(host);
  await begin(host,"Snake","online","chill");
  await join(guest,host.url());
  await btn(host,"Start").waitFor();
  await host.keyboard.press("ArrowUp");
  await host.locator('.snake-frame[data-ticks="1"]').waitFor();
  await host.keyboard.press("ArrowLeft");
  await host.locator('.snake-frame[data-dir="3"]').waitFor();
  // Refresh before the usual four-turn packet was sent to the server.
  await reload(host,".snake-frame");
  await btn(host,"Resume").waitFor();
  const restored = await ticks(host);
  assert.ok(restored>=2 && restored<4);
  assert.equal(await snake(host).getAttribute("data-dir"),"3");
  await room(guest,r=>r.position.runs[0].ticks===restored,"unacknowledged moves restored after reload");
  await btn(host,"Resume").click();
  await host.locator('[data-ticks="'+(restored+1)+'"]').waitFor();
  await host.context().setOffline(true);
  await wait(host,".strategy-notice","Reconnecting");
  const paused=await ticks(host);
  await host.waitForTimeout(480);
  assert.equal(await ticks(host),paused);
  await host.context().setOffline(false);
  await btn(host,"Resume").click();
  await wait(host,".strategy-notice","Run complete");
  // Simulate an unusually slow first upload. The second snake should
  // continue to respond to controls and finish before the reply arrives.
  let release;
  const block=new Promise(resolve=>{release=resolve});
  let held=false;
  await guest.route("**/api/rooms",async route=>{
    if (!held && route.request().postDataJSON()?.action==="move") {
      held=true;
      await block;
    }
    await route.continue();
  });
  await btn(guest,"Start").tap();
  try {
    await guest.locator('.snake-frame[data-ticks="9"]').waitFor();
    assert.equal(held,true);
    assert.equal(rooms.get(guest).position.runs[1].ticks,0);
  } finally { release(); }
  await Promise.all([host,guest].map(p=>room(p,r=>r.status==="ended","recovered run")));
  const pos=rooms.get(guest).position;
  assert.equal(pos.runs[0].ticks,10);
  assert.equal(pos.runs[0].recent,"0"+"3".repeat(9));
  assert.equal(pos.runs[1].ticks,9);
  assert.equal(pos.winner,2);
  await leaveRoom(host,guest);
  await Promise.all([host.close(),guest.close()]);
  console.log("Snake recovered unsent turns across reload, paused offline, rejoined, and played through a slow upload.");
}

await run({library,layout,snakeSolo,snakeDevice,snakeOnline,snakeRecovery,sudokuSolo,sudokuDevice,sudokuOnline});
