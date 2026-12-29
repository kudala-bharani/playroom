// Muted, isolated browser contexts. No account, database or external network needed.
import assert from "node:assert/strict";
import { btn, home, join, open, room, run, shot, wait } from "./board-browser.mjs";

const stage = (page, value) => room(page, r=>r.night?.stage===value,"Stage "+value);
async function create(host,name) {
  await home(host);
  await btn(host,"Game night").click();
  await host.locator(".night-input").fill(name);
  await shot(host,"night-create");
  await btn(host,"Create room").click();
  const opened=await stage(host,1);
  await host.locator(".night-picker").waitFor();
  return opened;
}
async function watch(page, link) {
  await page.goto(link);
  await btn(page,"Watch instead").click();
  const watching=await room(page,r=>r.night && !r.seat,"Watch");
  assert.equal(watching.night.members.find(m=>m.id===watching.night.me).watch,true);
}
async function choose(host,name) {
  await btn(host,"Choose "+name).click();
  await host.locator(".night-lineup").waitFor();
}
async function openRoom(p) {
  await btn(p,"Room and scores").click();
  await p.locator("dialog .night-roster").waitFor();
}
async function checkBounds(p,selectors) {
  const issues=await p.evaluate(selectors=>Array.from(document.querySelectorAll(selectors)).filter(el=>{
    const r=el.getBoundingClientRect();
    if (!r.width) return false;
    return r.left<-1 || r.right>innerWidth+1 || el.scrollWidth>el.clientWidth+2;
  }).map(el=>[el.className,innerWidth,el.clientWidth,el.scrollWidth]),selectors);
  assert.deepEqual(issues,[]);
}

async function night(phone=false) {
  const [a,b,c,d]=await Promise.all([open(phone),open(!phone),open(true),open(false)]);
  const start=await create(a,"Milo");
  const link=a.url();
  await shot(a,phone?"night-small-lobby":"night-lobby");
  await btn(a,"Show QR code").click();
  await a.getByRole("img",{name:"Scan this QR code to join the room"}).waitFor();
  await btn(a,"Hide QR code").click();
  await a.goBack();
  await btn(a,"Rejoin room "+start.code).click();
  await a.locator(".night-picker").waitFor();
  assert.equal(a.url(),link);
  await join(b,link);
  await join(c,link,true);
  await watch(d,link);
  await room(a,r=>r.night?.members.length===4,"Roster");
  await a.locator(".night-roster li").nth(3).waitFor();
  await shot(a,phone?"night-small-roster":"night-roster");
  await btn(b,"Rename").click();
  await b.locator(".night-rename input").fill("Cleo");
  await btn(b,"Save").click();
  await wait(a,".night-roster","Cleo");
  await checkBounds(a,".night-hub, .night-invite, .night-pick, .topbar, .night-roster, .night-heading");
  await btn(a,"All").click();
  await choose(a,"Tic-Tac-Toe");
  await btn(a,"30s").click();
  await btn(a,"1").click();
  await shot(a,phone?"night-small-setup":"night-setup");
  await btn(a,"Start game").click();
  const pages=[a,b,c,d];
  const boards=await Promise.all(pages.map(p=>stage(p,2)));
  assert.deepEqual(boards.map(r=>r.seat),[1,2,0,0]);
  assert.equal(boards[0].rules.limit,1);
  assert.equal(boards[0].rules.clock,30);
  for(const p of pages) await p.locator(".match-tic").waitFor();
  await shot(c,"night-watcher");
  assert.equal(await c.locator(".pr-target[aria-disabled=false]").count(),0);
  await b.reload();
  await b.locator(".match-tic").waitFor();
  await wait(b,".turn","Milo");
  for (const [i,cell] of [0,3,1,4,2].entries()) {
    const p=i%2===0?a:b;
    await wait(p,".turn","Your turn");
    await p.locator('[data-move="'+cell+'"]').click();
  }
  await Promise.all(pages.map(p=>room(p,r=>r.status==="ended","Winner")));
  await wait(d,".turn","Milo wins!");
  await shot(b,"night-finish");
  await btn(d,"Room and scores").click();
  await btn(d,"Play next").click();
  await btn(d,"Sit out next").waitFor();
  await btn(d,"Close").click();
  await room(a,r=>r.night.members.every(m=>!m.watch),"Watch rotation");
  await btn(a,"Scores & next game").click();
  await a.locator("summary").click();
  await wait(a,".night-history","Milo");
  await shot(a,"night-scores");
  await btn(a,"Change game").click();
  await choose(a,"Trivia Pop");
  await btn(a,"Off").click();
  await a.getByRole("button",{name:/^easy$/i}).click();
  await btn(a,"Start game").click();
  const quiz=await Promise.all(pages.map(p=>stage(p,3)));
  assert.deepEqual(quiz.map(r=>r.seat),[1,2,3,4]);
  assert.equal(quiz[3].night.members[0].wins,1);
  assert.equal(quiz[3].position.seconds,0);
  assert.equal(quiz[3].position.level,"easy");
  await a.locator(".trivia-choice").first().waitFor();
  await shot(a,"night-trivia");
  for(let i=1;i<=5;i++) {
    await Promise.all(pages.map(async(p,n)=>{
      await room(p,r=>r.position.stage===i && r.position.phase==="answer","Answer");
      await p.locator(".trivia-choice").nth(n).click();
      await room(p,r=>r.position.stage===i && r.position.phase==="reveal","Reveal");
    }));
    if(i===1) await shot(c,"night-reveal");
    if (i<5) await btn(b,"Next round").click();
  }
  await Promise.all(pages.map(p=>room(p,r=>r.night.completed===2,"Scored")));
  await openRoom(a);
  await btn(a,"Back to room lobby").click();
  const back=await Promise.all(pages.map(p=>stage(p,4)));
  assert.ok(back.every(r=>r.code===start.code && r.night.completed===2 && r.game==="lobby"));
  await a.reload();
  await a.locator(".night-picker").waitFor();
  await shot(a,"night-return");
  await btn(a,"Leave room").click();
  await btn(a,"Leave").click();
  await btn(a,"Play Chess").waitFor();
  await btn(a,"Game night").waitFor();
  assert.equal(await btn(a,"Rejoin room "+start.code).count(),0);
  const promoted=await room(b,r=>r.night.host!==1,"Host changed");
  assert.equal(promoted.night.members.length,3);
  await pages[promoted.night.host-1].locator(".night-picker").waitFor();
  await Promise.all(pages.map(p=>p.close()));
  console.log("One link, four members, spectator rotation, custom rules, cross-game scores, rematches, host migration",phone?"on mobile":"on desktop");
}

async function layout() {
  const a=await open(true);
  await create(a,"Apple");
  for(const [width,height] of [[320,568],[340,660],[375,670],[390,844],[500,700],[550,700],[720,1080],[768,1080],[790,820],[791,820],[900,980],[1000,700],[1440,900],[568,320]]) {
    await a.setViewportSize({width,height});
    await checkBounds(a,".night-hub, .night-invite, .night-pick, .topbar, .night-roster, .night-heading, .night-filter");
    if ([320,390,791,1440].includes(width)) await shot(a,"room-"+width);
  }
  await a.close();
  console.log("Room picker, roster and share controls fit portrait, landscape, tablet and desktop");
}

async function guests() {
  const [a,b]=await Promise.all([open(true),open()]);
  await a.setViewportSize({width:320,height:568});
  await create(a,"Team Captain");
  const link=a.url();
  const endpoint=new URL("/api/rooms",link).href;
  const code=new URL(link).searchParams.get("room");
  async function send(data) {
    const response=await a.request.post(endpoint,{data:{code,...data}});
    assert.equal(response.status(),200);
    return response.json();
  }
  await b.goto(link);
  await b.getByLabel("Your name").fill("Saffron");
  await shot(b,"name-on-join");
  await b.locator(".join-form button").click();
  await btn(b,"Pick Trivia Pop").click();
  await btn(a,"Set up Trivia Pop").waitFor();
  await wait(a,".night-roster","Saffron");
  await shot(b,"guest-pick");
  await btn(b,"Withdraw Trivia Pop").click();
  await btn(a,"Set up Trivia Pop").waitFor({state:"hidden"});
  await btn(b,"Pick Trivia Pop").click();
  const guests=[];
  for(const name of ["Apple","Ren","Willow","Bean","Basil","Lilac"]) {
    guests.push(await send({action:"join",name}));
  }
  await a.locator(".night-roster li").nth(7).waitFor();
  for (const [width,height] of [[320,568],[390,844],[768,1024],[1440,900]]) {
    await a.setViewportSize({width,height});
    await checkBounds(a,".night-hub, .night-roster, .night-share, .night-invite, .night-pick, .night-filter");
    if(width===1440) await shot(a,"full-lobby");
  }
  await a.setViewportSize({width:390,height:844});
  await btn(a,"Pick a game").click();
  await btn(a,"Set up Trivia Pop").click();
  await btn(a,"Off").click();
  assert.equal(await a.locator(".night-seats [aria-pressed=true]").count(),8);
  await shot(a,"eight-seat-setup");
  await btn(a,"Start game").click();
  const board=await stage(a,2);
  await stage(b,2);
  assert.equal(board.game,"trivia");
  assert.equal(board.count,8);
  assert.equal(board.night.members.filter(m=>m.suggestion).length,0);
  await a.locator(".trivia-choice").first().tap();
  await wait(a,".social-wait","Answer locked");
  await shot(a,"eight-answers");
  const play=(who,index)=>send({
    action:"move",token:who.token,version:board.version,round:board.round,
    stage:board.night.stage,move:{kind:"answer",choice:index%4,stage:1,phase:"answer"},
  });
  await Promise.all([b.locator(".trivia-choice").nth(1).click(),...guests.map((g,i)=>play(g,i+2))]);
  const reveal=await room(a,r=>r.position.phase==="reveal","Eight picks");
  assert.deepEqual(reveal.position.answers,[0,1,2,3,0,1,2,3]);
  assert.equal(await a.locator(".party-scores div").count(),8);
  await shot(a,"eight-reveal");
  await openRoom(a);
  await btn(a,"Change game").click();
  await btn(a,"All").click();
  await choose(a,"Tic-Tac-Toe");
  await btn(a,"Switch game").click();
  const duel=await stage(a,3);
  assert.deepEqual(duel.night.seats,[1,2]);
  assert.equal(duel.night.members.length,8);
  await Promise.all(guests.map(async g=>{
    const watch=await send({action:"sync",token:g.token});
    assert.equal(watch.seat,0);
    assert.equal(watch.game,"tic");
  }));
  await Promise.all([a.close(),b.close()]);
  console.log("Suggestions, 8 shared answers and 6 simultaneous watchers passed.");
}

async function quick() {
  const [a,b,c]=await Promise.all([open(true),open(),open()]);
  await home(a);
  await btn(a,"Play Tic-Tac-Toe").click();
  await a.locator(".mode").nth(2).click();
  await a.locator(".waiting-rules summary").click();
  await btn(a,"30s").click();
  await room(a,r=>r.rules?.clock===30,"Quick timer");
  await btn(a,"1").click();
  await room(a,r=>r.rules?.limit===1,"Quick length");
  const link=a.url();
  await shot(a,"quick-rules");
  await watch(b,link);
  await room(a,r=>r.night.members.length===2,"Watcher present");
  await btn(a,"Close room").click();
  await btn(a,"Keep playing").click();
  await btn(b,"Join game").click();
  await b.locator(".match-tic").waitFor();
  await watch(c,link);
  const started=await room(a,r=>r.status==="playing","Quick match");
  assert.equal(started.rules.limit,1);
  assert.ok(started.deadline);
  await b.context().setOffline(true);
  await b.locator(".nav-button").click();
  await btn(b,"Leave").click();
  await btn(b,"Play Chess").waitFor();
  await b.context().setOffline(false);
  await b.goto(link);
  await b.locator(".match-tic").waitFor();
  const restored=await room(b,r=>r.seat===2 && r.status==="playing","Saved offline seat");
  assert.equal(restored.code,started.code);
  await openRoom(a);
  await btn(a,"Back to room lobby").click();
  await btn(a,"Return to lobby").click();
  await Promise.all([a,b,c].map(p=>stage(p,2)));
  await btn(a,"Choose Chess").click();
  await btn(a,"Start game").click();
  const chess=await stage(a,3);
  assert.equal(chess.game,"chess");
  assert.equal(chess.night.keep,true);
  await Promise.all([a.close(),b.close(),c.close()]);
  console.log("Quick rules, offline leave recovery and promoting a quick match to a game night passed.");
}

async function timedReplay() {
  const [a,b]=await Promise.all([open(true),open()]);
  await create(a,"Milo");
  await join(b,a.url());
  await wait(a,".night-roster","Player 2");
  await btn(a,"All").click();
  await choose(a,"Tic-Tac-Toe");
  await btn(a,"30s").click();
  await btn(a,"Start game").click();
  for (const [i,cell] of [0,3,1,4,2].entries()) {
    const p=i%2===0?a:b;
    await wait(p,".turn","Your turn");
    await p.locator('[data-move="'+cell+'"]').click();
  }
  await btn(a,"Rematch").click();
  await btn(b,"Accept rematch").waitFor();
  await openRoom(a);
  await btn(a,"Sit out next").click();
  await btn(a,"Play next").waitFor();
  await btn(b,"Game night scores").waitFor();
  await btn(a,"Play next").click();
  await btn(a,"Close").click();
  await btn(a,"Rematch").click();
  await btn(b,"Accept rematch").waitFor();
  await openRoom(a);
  await btn(b,"Accept rematch").click();
  await room(a,r=>r.round===2 && r.deadline,"Timed rematch");
  await a.locator("dialog").waitFor({state:"hidden"});
  await a.getByRole("timer").waitFor();
  await Promise.all([a.close(),b.close()]);
  console.log("Sitting out cancels a vote and timed rematches uncover the new board.");
}

await run({layout,guests,quick,timedReplay,desktop:()=>night(),mobile:()=>night(true)});
