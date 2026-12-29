// Square boards with a rail of player badges, actions and game controls.
import assert from "node:assert/strict";
import { screens } from "./screen-sizes.mjs";
import { shot } from "./board-browser.mjs";

export async function measureBoards(p,name) {
  await p.evaluate(()=>document.fonts.ready);
  const failures=[];
  for (const [width,height] of screens) {
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(()=>{
      const problems=[];
      const get=s=>document.querySelector(s).getBoundingClientRect();
      const overlap=(a,b)=>a.left<b.right-.5 && b.left<a.right-.5 && a.top<b.bottom-.5 && b.top<a.bottom-.5;
      const selectors=[".brand","nav",".strategy-stage",".strategy-title",".strategy-rail"];
      for (const [i,s] of selectors.entries()) {
        const rect=get(s);
        if (rect.left<-.5 || rect.top<-.5 || rect.right>innerWidth+1 || rect.bottom>innerHeight+1) {
          problems.push(s+" outside by "+Math.ceil(Math.max(-rect.left,-rect.top,rect.right-innerWidth,rect.bottom-innerHeight))+"px");
        }
        for (const prior of selectors.slice(0,i)) if (overlap(rect,get(prior))) problems.push(s+" covers "+prior);
      }
      for (const s of [".strategy-stage",".lines-grid,.disc-grid,.ladders-frame > svg"]) {
        const rect=get(s);
        if (Math.abs(rect.width-rect.height)>1) problems.push(s+" stretched");
      }
      if (get(".strategy-tools").height>50) problems.push("wrapped controls");
      for (const el of document.querySelectorAll(".lines-hand,.lines-card,.lines-player,.ladders-player,.disc-player,.strategy-tools")) {
        if (el.scrollWidth>el.clientWidth+6) problems.push(el.className+" overflow");
      }
      return problems;
    });
    if (issues.length) failures.push([width,height,issues]);
    if ([320,375,568,801,896,1280].includes(width)) await shot(p,name+"-"+width+"x"+height);
  }
  assert.deepEqual(failures,[]);
  console.log(name,"fits",screens.length,"screen sizes");
}
