import { PAPER_WIDTH, PAPER_HEIGHT, readInk } from "./sketchPad.js";

/** @typedef {import("./sketchPad.js").Point} Point */

/** @param {...number} coords @returns {Point[]} */
function line(...coords) {
  return Array.from({length:coords.length/2}, (_,i) => [coords[2*i],coords[2*i+1]]);
}

/** @param {number} x @param {number} y @param {number} r @param {number} [ry]
 * @param {number} [start] @param {number} [end] @returns {Point[]} */
function arc(x,y,r,ry=r,start=0,end=360) {
  const steps = Math.ceil(Math.abs(end-start)/8);
  return Array.from({length:steps+1}, (_,i)=>{
    const a = (start+(end-start)*i/steps)*Math.PI/180;
    return [Math.round(x+r*Math.cos(a)),Math.round(y+ry*Math.sin(a))];
  });
}

/** @param {number} x @param {number} y @param {number} u @param {number} v
 * @param {number} a @param {number} b @returns {Point[]} */
function curve(x,y,u,v,a,b) {
  return Array.from({length:17}, (_,i)=>{
    const t=i/16, s=1-t;
    return [Math.round(x*s*s+2*u*t*s+a*t*t),Math.round(y*s*s+2*v*t*s+b*t*t)];
  });
}

// The scoring engine and the dashed guide consume the very same paths.
// Each outline leaves a margin for thumbs close to the edge of a phone.
export const sketches = [
  { name:"Mushroom", guide:[
    [...arc(320,199,159,143,180,360),...curve(479,199,320,237,161,199)],
    [...curve(273,209,194,353,320,349),...curve(320,349,446,353,367,209)],
    arc(239,150,22),arc(318,106,26),arc(395,159,19),arc(320,273,29,20,0,180),
  ] },
  { name:"Sailboat", guide:[
    line(109,250,531,250,465,325,179,325,109,250),line(309,49,309,221,162,221,309,49),
    line(343,92,343,221,466,221,343,92),arc(261,287,13),arc(320,287,13),arc(379,287,13),
  ] },
  { name:"Paper plane", guide:[
    line(78,137,558,54,355,348,305,253,201,306,201,201,78,137),line(201,201,558,54,258,218,201,306),line(258,218,305,253),
  ] },
  { name:"Space cat", guide:[
    [...line(153,189,160,49,257,117),...curve(257,117,320,99,383,117),...line(383,117,480,49,487,189),
      ...arc(320,189,167,148,0,180)],
    arc(247,203,17),arc(393,203,17),line(295,242,345,242,320,264,295,242),
    line(194,233,101,218),line(199,267,107,286),line(446,233,539,218),line(441,267,533,286),
  ] },
  { name:"Strawberry", guide:[
    [...curve(320,142,484,79,439,224),...curve(439,224,402,321,320,354),
      ...curve(320,354,238,321,201,224),...curve(201,224,156,79,320,142)],
    line(320,142,244,56,305,82,341,44,348,94,398,82,320,142),
    line(249,186,259,210),line(391,186,381,210),line(320,179,320,201),line(284,245,294,266),line(356,245,346,266),
  ] },
  { name:"Planet", guide:[
    arc(320,200,138),[...curve(189,161,100,204,82,266),...curve(82,266,142,329,398,219),
      ...curve(398,219,575,152,548,110),...curve(548,110,531,76,411,97)],
    arc(275,129,27),arc(371,276,20),
  ] },
  { name:"Scooter", guide:[
    arc(174,283,55),arc(465,283,55),line(174,283,359,283,434,168),line(465,283,406,70,336,70),
    arc(175,283,81,80,175,351),
  ] },
  { name:"Toad", guide:[
    [...arc(238,138,70,72,180,355),...curve(308,132,320,127,332,132),...arc(402,138,70,72,185,360),
      ...curve(472,138,605,327,320,326),...curve(320,326,35,327,168,138)],
    arc(239,136,26),arc(401,136,26),curve(204,224,320,323,436,224),
  ] },
  { name:"Twinkle", guide:[
    line(320,39,372,145,490,159,402,238,425,352,320,296,215,352,238,238,150,159,268,145,320,39),
    line(279,192,279,212),line(361,192,361,212),arc(320,221,27,18,0,180),
  ] },
  { name:"Rocket", guide:[
    [...curve(244,270,189,146,320,46),...curve(320,46,451,146,396,270),...line(396,270,244,270)],
    arc(320,164,43),line(228,199,181,248,173,315,244,270),line(412,199,459,248,467,315,396,270),
    line(277,290,320,356,363,290),
  ] },
  { name:"Crown", guide:[
    line(131,119,234,198,320,69,406,198,509,119,460,312,180,312,131,119),line(169,268,471,268),
    arc(126,100,19),arc(514,100,19),arc(320,53,17),line(320,147,354,192,320,237,286,192,320,147),
  ] },
  { name:"Tulip", guide:[
    [...line(200,55,269,116,320,51,371,116,440,55),...arc(320,55,120,164,0,180)],
    line(320,219,320,352),[...curve(320,352,266,355,183,242),...curve(183,242,285,243,320,352)],
    [...curve(320,352,374,355,457,242),...curve(457,242,355,243,320,352)],
  ] },
  { name:"Campfire", guide:[
    [...curve(254,292,161,241,243,133),...line(243,133,259,198,332,47,383,172,413,125),
      ...curve(413,125,457,267,374,292),...curve(374,292,320,314,254,292)],
    [...curve(291,301,262,259,322,193),...curve(322,193,379,259,349,301)],
    line(173,336,468,336),
  ] },
  { name:"Snow cone", guide:[
    line(219,202,421,202,320,351,219,202),arc(320,197,123,102,180,360),
    arc(320,68,27),line(254,203,342,316),line(386,203,298,316),
    line(252,157,271,141),line(312,128,328,154),line(384,130,361,148),
  ] },
  { name:"Lantern", guide:[
    [...arc(320,103,64,58,180,360),...line(384,103,420,127,220,127,256,103)],
    line(241,127,204,294,436,294,399,127),line(220,294,202,333,438,333,420,294),
    [...curve(320,171,218,271,320,271),...curve(320,271,403,271,320,171)],
  ] },
  { name:"Island", guide:[
    arc(320,331,203,57,180,360),curve(317,274,293,181,251,134),curve(365,274,322,164,251,134),
    [...curve(251,134,175,95,91,173),...curve(91,173,126,57,251,134),...curve(251,134,232,53,165,49)],
    [...curve(251,134,307,45,400,74),...curve(400,74,305,109,251,134),...curve(251,134,400,97,399,200),
      ...curve(399,200,332,123,251,134)],arc(471,185,49),
  ] },
];

// Score visible centerlines rather than ink coverage. A thick brush cannot earn
// free points, and a page full of scribbles earns very little precision.
const grid = 4;
const cols = PAPER_WIDTH/grid, rows = PAPER_HEIGHT/grid;

/** @param {Point[]} path @param {(x:number,y:number)=>void} put */
function raster(path,put) {
  let [x,y] = path[0];
  put(Math.floor(x/grid), Math.floor(y/grid));
  for (let i=1;i<path.length;i++) {
    const [u,v] = path[i];
    const n = Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))/grid);
    for (let j=1;j<=n;j++) {
      put(Math.floor((x+(u-x)*j/n)/grid),Math.floor((y+(v-y)*j/n)/grid));
    }
    x=u; y=v;
  }
}

/** @param {Uint8Array} marks @param {Uint8Array} target @param {number} radius */
function fractionNear(marks,target,radius) {
  let hits = 0, total = 0;
  for (let i=0;i<marks.length;i++) {
    if (!marks[i]) continue;
    total++;
    const col = i%cols;
    search: for (let y=-radius;y<=radius;y++) {
      for (let x=Math.max(-col,-radius); x<=Math.min(cols-col-1,radius);x++) {
        if (x*x+y*y <= radius*radius && target[i+y*cols+x]) {
          hits++;
          break search;
        }
      }
    }
  }
  return total ? hits/total : 0;
}

/** @param {number} figure @param {string} ink @param {string} level */
export function traceScore(figure,ink,level) {
  const target = new Uint8Array(cols*rows), sheet = new Uint8Array(cols*rows);
  for (const path of sketches[figure].guide) raster(path,(x,y)=>{target[y*cols+x]=1;});
  for (const stroke of readInk(ink)) {
    if (stroke.erase) {
      raster(stroke.path,(x,y)=>{
        for (let j=-3;j<=3;j++) for (let k=-3;k<=3;k++) {
          if (j*j+k*k <= 14 && x+k>=0 && x+k<cols) sheet[(y+j)*cols+x+k]=0;
        }
      });
    } else raster(stroke.path,(x,y)=>{sheet[y*cols+x]=1;});
  }
  const radius = level === "hard" ? 2 : level === "medium" ? 4 : 6;
  const precision = fractionNear(sheet,target,radius);
  const coverage = fractionNear(target,sheet,radius);
  const score = precision+coverage ? Math.round(200*precision*coverage/(precision+coverage)) : 0;
  return {score, precision:Math.round(100*precision), coverage:Math.round(100*coverage)};
}
