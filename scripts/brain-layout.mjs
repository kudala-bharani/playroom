import {screens} from "./screen-sizes.mjs";
import {shot} from "./board-browser.mjs";

export async function fit(p,label) {
  await p.evaluate(()=>document.fonts.ready);
  const problems=[];
  for (const [width,height] of screens) {
    await p.setViewportSize({width,height});
    const issues=await p.evaluate(()=>{
      const errors=[];
      const box=sel=>document.querySelector(sel).getBoundingClientRect();
      const overlap=(a,b)=>a.left<b.right-.5 && b.left<a.right-.5 && a.top<b.bottom-.5 && b.top<a.bottom-.5;
      const areas=[".brand","nav",".strategy-title",".strategy-stage",".strategy-rail"];
      for (const [i,area] of areas.entries()) {
        const rect=box(area);
        if (rect.top<-.5 || rect.left<-.5 || rect.bottom>innerHeight+1 || rect.right>innerWidth+1)
          errors.push(area+" offscreen "+Math.round(rect.bottom-innerHeight));
        for (const other of areas.slice(0,i)) if (overlap(rect,box(other))) errors.push(area+" overlaps "+other);
      }
      const stage=box(".strategy-stage"), frame=box(".brain-frame");
      if (Math.abs(frame.height-stage.height)>1 || Math.abs(frame.width-stage.width)>1 ||
          Math.abs(frame.width-frame.height)>1) errors.push("distorted board");
      const detail=".strategy-rail,.strategy-tools,.duel-player,.hang-word,.word-players,.word-players > div,.word-entry,.word-ready,.angle-keys,.quiz-choices,.quiz-sheet,.quiz-heading,.brain-key";
      for (const el of document.querySelectorAll(detail)) {
        if (el.scrollWidth>el.clientWidth+1) errors.push(el.className+" overflows");
        if (el.scrollHeight>el.clientHeight+2 && el.classList.contains("quiz-sheet")) errors.push("quiz sheet too tall");
      }
      return [...new Set(errors)];
    });
    if (issues.length) problems.push([width,height,issues]);
    if (process.env.ALL_SHOTS && [[320,568],[390,844],[1280,896],[568,320],[844,390]].some(([w,h])=>width===w&&height===h))
      await shot(p,label+"-"+width);
  }
  if (problems.length) console.error(label,JSON.stringify(problems));
  await p.setViewportSize({width:390,height:844});
  return problems;
}
