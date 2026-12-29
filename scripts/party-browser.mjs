import assert from "node:assert/strict";
import { btn, home, select, shot } from "./board-browser.mjs";
import { sizes } from "./mobile-layout.mjs";

export async function start(page,title,mode,choices={}) {
  await home(page);
  await select(page,title,mode);
  for (const [name,choice] of Object.entries(choices)) {
    await btn(page.getByRole("group",{name,exact:true}),String(choice)).click();
  }
  await btn(page,mode==="online"?"Create room":"Start game").click();
  await page.locator(mode==="online"?".room-code":".social-panel").waitFor();
}

// Include the widths at which party tables swap a two-column layout for a stack.
export async function inspect(page, name) {
  const view=page.viewportSize();
  await page.evaluate(()=>document.fonts.ready);
  const errors=[];
  for (const [width,height] of [...sizes,[612,650],[701,720],[708,495],[1024,768],[1280,820]]) {
    await page.setViewportSize({width,height});
    const issues=await page.locator(".social-panel").evaluate(panel=>{
      const problems=[];
      const edge=panel.getBoundingClientRect();
      if (document.documentElement.scrollWidth>innerWidth+1 || panel.scrollWidth>panel.clientWidth+1)
        problems.push("page overflow");
      for (const el of panel.querySelectorAll("button, h2, ol, li, span, p, strong, .echo-grid, .echo-sequence, .lot-owned")) {
        const r=el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.x<edge.left-1 || r.right>edge.right+1 || r.bottom>edge.bottom+1 ||
          (el.matches("button,h2") && el.scrollWidth>el.clientWidth+2)) {
          problems.push(el.className || el.nodeName);
        }
        if(el.matches("button:enabled") && r.bottom<innerHeight && r.top>=0 &&
          !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) problems.push("covered button");
      }
      return problems;
    });
    if (issues.length) errors.push({width,height,issues});
    if (issues.length || [320,390,568,1280].includes(width) && height!==740 && height!==500) {
      await shot(page,name+"-"+width+"x"+height);
    }
  }
  await page.setViewportSize(view);
  assert.deepEqual(errors,[],name+" "+JSON.stringify(errors));
}

export async function watch(page,host) {
  await page.goto(host.url());
  await btn(page,"Watch instead").click();
  await page.locator(".social-panel").waitFor();
  assert.equal(await page.locator(".social-panel button:enabled").count(),0);
}
