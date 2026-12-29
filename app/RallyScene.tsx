import { RALLY_ROWS, RALLY_STEPS, rallyRow, type RallyRun } from "../lib/rally.js";

// Everything is drawn in the same 640-unit camera space. Paint the detailed
// sprites just once, then project them with the road at the display frame rate.
type Pen = CanvasRenderingContext2D;
const ink = "#201f2f";
const cream = "#fff9df";
const horizon = 169;

function buffer(w: number, h: number, paint: (pen: Pen) => void) {
  const sprite = document.createElement("canvas");
  sprite.width = 2 * w;
  sprite.height = 2 * h;
  const pen = sprite.getContext("2d")!;
  pen.scale(2, 2);
  pen.lineJoin = "round";
  pen.lineCap = "round";
  paint(pen);
  return sprite;
}

function shape(c: Pen, path: string, fill: string, weight = 3.5, edge = ink) {
  const p = new Path2D(path);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (weight) { c.lineWidth = weight; c.strokeStyle = edge; c.stroke(p); }
}

function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string) {
  c.beginPath();
  c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  c.fillStyle = color;
  c.fill();
}

function background(c: Pen, late = false) {
  const sky = c.createLinearGradient(0,0,0,205);
  sky.addColorStop(0,late ? "#393686" : "#8ac4ff");
  sky.addColorStop(.48,late ? "#9567cf" : "#ffb5ba");
  sky.addColorStop(1,late ? "#ffa7a0" : "#ffe9b0");
  c.fillStyle = sky;
  c.fillRect(0,0,640,212);
  if (late) {
    oval(c,335,75,62,62,"#fffad02a");
    oval(c,335,75,47,47,"#fffad03f");
    oval(c,335,75,36,36,"#fff5c6");
    oval(c,351,59,7,7,"#f0dea2");
    oval(c,340,51,3.6,3.6,"#f0dea2");
    oval(c,315,80,5,5,"#f0dea2");
    for (let i=0;i<60;i++) {
      const x=(39+i*179)%640, y=(17+i*i*7)%115;
      if (Math.hypot(x-335,y-75) < 45) continue;
      oval(c,x,y,1+i%2*.5,1+i%2*.5,cream);
      if (i%9===3) {
        c.fillStyle = cream;
        c.fillRect(x-.9,y-4.5,1.8,9);
        c.fillRect(x-4.5,y-.9,9,1.8);
      }
    }
  } else {
    oval(c,331,148,94,94,"#ffedaf4d");
    oval(c,331,148,77,77,"#fff6c15e");
    oval(c,331,148,61,61,"#fff89b");
    shape(c,"M273 133H389M270 143H392M270 155H392", "", 4, "#ffc081");
  }
  // Puffy cloud banks, migrating birds and a distant coastal ridgeline.
  shape(c,"M-5 89Q11 78 26 88C33 62 70 62 78 84C88 75 109 77 115 92Q135 86 145 100H-5Z M412 91C417 82 430 78 437 82C443 71 470 74 471 87Q480 82 487 91Z M507 109Q515 98 534 104C539 77 569 78 579 93C580 85 597 76 608 90Q624 73 650 83V110Z",late ? "#e7c0ed" : cream,0);
  shape(c,"M91 112H178M29 120H81M437 99H482M368 71H406M179 85H207","",3,"#fff5db");
  shape(c,"M221 104Q227 103 231 109Q236 102 241 102M242 92Q249 92 252 96Q257 90 262 91M197 113Q201 112 204 116Q208 111 212 112","",2.8);
  shape(c,"M-15 195V145L45 116L119 154L161 118Q170 111 179 120L224 157L253 145L290 174L346 171L404 126Q414 118 425 127L449 148L481 134L519 153L589 108Q598 102 604 111L650 144V205Z","#a58ecf",2.7,"#72679b");
  shape(c,"M103 179L170 115L156 149L172 142L165 178M346 175L411 124L405 151L419 142L402 176M499 169L593 106L570 142L581 137L560 176","#c9a5e6",0);
  shape(c,"M-4 127Q40 116 85 147Q125 138 167 166Q203 159 222 179L259 190H0Z M380 180Q414 154 460 161Q484 138 525 151Q590 117 646 132V198Z","#557fa9",2.7,"#384e78");
  c.fillStyle = "#5ed6d2";
  c.fillRect(0,184,640,150);
  shape(c,"M0 185H640","",3,"#384e78");
  shape(c,"M36 212H128M143 212H177M113 195H186M390 194H455M498 212H529M540 212H633M168 226H208M45 245H176M413 232H481M482 248H592","",3,"#bdfff2");
  shape(c,"M0 163Q17 145 48 163Q56 148 95 169L132 191H0Z M486 192Q537 153 556 165Q571 136 626 158L651 144V192Z","#3aab92",2.8);
  // A small red and white lighthouse on the far headland.
  shape(c,"M527 171L533 127H549L555 171Z","#fff8db",3);
  shape(c,"M531 141H551L553 154H529Z","#ff655a",0);
  shape(c,"M532 127V111H550V127Z","#ffff86",2.5);
  shape(c,"M523 128H559M541 100V93","",3);
  shape(c,"M526 111L541 99L556 111Z","#ff655a",2.5);
  shape(c,"M489 192Q514 164 535 173Q553 163 569 174Q610 137 654 175V196Z","#84d46a",2.7);
  shape(c,"M-8 250Q96 254 196 227L276 220L310 272L370 226Q431 217 540 239L656 246V644H-5Z","#ffda8c",2.5);
  shape(c,"M-4 279Q38 246 95 271Q157 259 190 281L287 259L431 260Q498 245 570 280Q585 253 653 265L644 648H-8Z","#8ed586",3.4);
  shape(c,"M0 382L266 251L108 401L214 453L0 602Z M641 350L464 266L580 415L539 489L641 524Z","#6cbf7d",0);
  shape(c,"M-4 535L219 368L193 453L-4 643Z M640 562L469 426L559 463L650 490Z","#ace277",0);
}

function palm(c: Pen) {
  shape(c,"M109 265Q146 159 118 92L130 85Q168 169 137 268Z","#d79658",4);
  shape(c,"M120 243L143 248M126 215L149 218M131 188L151 187M131 162L149 159M128 134L142 129","",4,"#935337");
  for (const dir of [-1,1]) {
    c.save();
    c.translate(124,90);
    c.scale(dir,1);
    shape(c,"M0 4C1-46 40-79 93-58Q62-53 53-34L49-44L42-24L32-28L22-7Z","#9be664",4);
    shape(c,"M-3 6C28-31 90-26 114 29Q79 6 65 12L59 2L56 13L38 8L39 17Z","#55cb80",4);
    shape(c,"M-4 3Q57-2 55 72L39 48L33 52L28 35L20 37L4 15Z","#25a77b",4);
    shape(c,"M22-5Q51-13 80 4M17-26Q30-48 61-55","",4,"#328960");
    c.restore();
  }
  oval(c,112,107,12,11,ink); oval(c,112,107,8,7,"#a65f39");
  oval(c,132,102,12,12,ink); oval(c,132,102,8,8,"#c07b39");
}

function car(c: Pen, body: string, shade: string, racer: boolean) {
  c.translate(90,150);
  oval(c,0,-10,85,14,"#33294172");
  for (const sign of [-1,1]) {
    c.save();
    c.scale(sign,1);
    shape(c,"M38-41H72V-11Q72-5 67-5H42Q38-5 38-12Z",ink,3);
    shape(c,"M56-75L78-80Q84-80 84-74V-70L61-65Z",body,4);
    c.restore();
  }
  if (racer) {
    // Rally coupe, seen from behind. Double cream stripes wrap around
    // the roof and rear hatch; the black lower bumper sits between tires.
    shape(c,"M-75-34L-73-58Q-72-68-58-77L-42-110Q-36-121-21-121H21Q36-121 42-110L58-77Q72-68 73-58L75-34Q75-18 59-18H-59Q-75-18-75-34Z",body,5);
    shape(c,"M-73-52Q-56-43 0-45Q50-43 73-52V-30L59-21H-59L-71-25Z",shade,0);
    shape(c,"M-17-118H-5V-100H-17Z M5-118H17V-100H5Z M-17-77H-5V-21H-17Z M5-77H17V-21H5Z",cream,0);
    shape(c,"M-49-76L-35-102Q-33-106-25-106H25Q33-106 35-102L49-76Z","#553f70",4);
    shape(c,"M-43-79L-32-100Q-30-104-24-104H23L34-98Z","#9de7f2",0);
    shape(c,"M-26-79L-12-104H-1L-15-79Z M2-79L16-104H22L8-79Z","#f9feff",0);
    shape(c,"M-64-66Q0-61 64-66L67-59Q0-51-67-59Z",shade,4);
    shape(c,"M-59-67L59-67","",3.5,"#ffb19a");
    shape(c,"M-76-29H76V-21Q76-13 66-13H-66Q-76-13-76-21Z","#4b4967",4);
    shape(c,"M-21-37H21V-18H-21Z",cream,3.5);
    shape(c,"M-15-28H-7M-2-28H15","",3,ink);
    for (const sign of [-1,1]) {
      c.save(); c.scale(sign,1);
      shape(c,"M27-49H65L62-35H32Z","#ffbb35",4);
      shape(c,"M32-46H46L44-38H34Z","#fffacf",0);
      shape(c,"M46-47V-36","",3);
      oval(c,43,-15,10,6,ink); oval(c,43,-15,6.5,3.2,"#9995aa");
      shape(c,"M45-84L39-98M65-52L65-54M57-89L47-108","",3,"#ffad94");
      c.restore();
    }
  } else {
    shape(c,"M-70-24L-72-59Q-72-67-63-73L-52-112Q-51-120-39-122H39Q51-120 52-112L63-73Q72-67 72-59L70-24L60-18H-60Z",body,5.5);
    shape(c,"M-53-78L-43-108H43L53-78Z","#36426c",4.8);
    shape(c,"M-49-80L-41-105H30L-29-80Z","#97e2f3",0);
    shape(c,"M-26-81L-6-105H4L-14-81Z","#effaff",0);
    shape(c,"M-69-58H69V-25H-69Z",shade,0);
    shape(c,"M-71-30H71V-16H-71Z",cream,4);
    shape(c,"M-21-54H21L14-38H-14Z",ink,4);
    for (const sign of [-1,1]) {
      c.save(); c.scale(sign,1);
      shape(c,"M30-55H62L60-39H35Z","#fffab7",4);
      shape(c,"M25-68L39-61M42-116L27-116","",3.7,cream);
      c.restore();
    }
  }
}

function star(c: Pen) {
  c.translate(62,64);
  oval(c,0,0,60,60,"#fff4a83f");
  oval(c,0,0,51,51,"#fff4a85f");
  const starPath = "M0-49L15-18L48-13L24 10L31 42L0 26L-31 42L-24 10L-48-13L-15-18Z";
  c.translate(0,5); shape(c,starPath,"#ff8b29",5);
  c.translate(0,-5); shape(c,starPath,"#ffdc42",4);
  shape(c,"M0-37L9-10L34-9L15-2L0-6L-24 0L-32-9L-9-10Z","#fff9ac",0);
  oval(c,-10,3,3.5,6,ink); oval(c,10,3,3.5,6,ink);
}

function roadSign(c: Pen) {
  shape(c,"M39 48H47V119H39Z",cream,4);
  shape(c,"M43 4L82 43L43 82L4 43Z","#ffda53",4);
  shape(c,"M34 23L54 43L34 63","",8);
}

export function makeRallyScene(seed: number) {
  const land = buffer(640,640,background);
  const dusk = buffer(640,194,c=>background(c,true));
  const player = buffer(180,155,c=>car(c,"#ff5547","#cf3841",true));
  const traffic = [buffer(180,155,c=>car(c,"#60c3ff","#3b74ca",false)),
    buffer(180,155,c=>car(c,"#bf96ff","#8251cf",false))];
  const pickup = buffer(124,132,star);
  const tree = buffer(250,275,palm);
  const sign = buffer(86,122,roadSign);
  const course = Array.from({ length:RALLY_ROWS }, (_,row)=>rallyRow(seed,row));
  const place = (c: Pen, image: HTMLCanvasElement, x: number, y: number, scale: number) => {
    const w = image.width * scale / 2, h = image.height * scale / 2;
    c.drawImage(image,x-w/2,y-h,w,h);
  };
  return function draw(c: Pen, run: RallyRun, ahead: number, lane: number, lean: number, reduce: boolean) {
    const time = (run.ticks+ahead)/RALLY_STEPS;
    const progress = reduce ? 0 : time;
    const bend = Math.sin(progress*.46) * 45 + Math.sin(progress*.79) * 29;
    const center = (p: number) => 320 + bend * (1-p)**2;
    const y = (p: number) => horizon + 398*p;
    const x = (p: number, off: number) => center(p)+p*off;
    const depth = (z: number) => .757/(1+z*.97);
    const band = (p: number, q: number, left: number, right: number, color: string) => {
      c.fillStyle = color;
      c.beginPath(); c.moveTo(x(p,left),y(p)); c.lineTo(x(p,right),y(p));
      c.lineTo(x(q,right),y(q)); c.lineTo(x(q,left),y(q)); c.closePath(); c.fill();
    };
    c.imageSmoothingQuality = "high";
    c.drawImage(land,0,0,640,640);
    const twilight = Math.max(0,Math.min(1,(time-8)/23));
    if(twilight) {
      c.save();
      c.globalAlpha = twilight;
      c.drawImage(dusk,0,0,640,194);
      c.fillStyle = "#402c7854";
      c.fillRect(0,174,640,466);
      c.fillStyle = "#fff8b340";
      c.beginPath();
      c.moveTo(537,118);
      const sweep = Math.sin(progress*.72) * 52;
      c.lineTo(357,100+sweep);
      c.lineTo(357,147+sweep);
      c.closePath();
      c.fill();
      oval(c,540,118,12,12,"#fff9bb48");
      c.restore();
    }
    // Taper the far end into a causeway across the inlet.
    band(.024,.119,-280,280,ink);
    band(.024,.119,-265,265,cream);
    band(.024,.119,-248,248,"#757198");
    // The same perspective transform places lane markers, roadside props,
    // opponents and pickups. It keeps all three lanes aligned on curves.
    const phase = (progress * 4) % 1;
    for (let i=25; i>=-3; i--) {
      const p = depth((i+1-phase)/4), q = depth((i-phase)/4);
      if(q<=p || p>1.23) continue;
      const stripe = (i+Math.floor(progress*4)) & 1;
      band(p,i===-3 ? 1.3 : q+.002,-280,280,ink);
      band(p,q+.002,-274,274,stripe ? cream : "#ff685c");
      band(p,q+.002,-251,251,ink);
      band(p,q+.002,-246,246,stripe ? "#666284" : "#605d7e");
      for(const sign of [-1,1]){
        band(p,q+.002,sign*234-2.8,sign*234+2.8,cream);
        if(stripe)band(p,q,sign*79-4.5,sign*79+4.5,cream);
      }
    }
    for(let i=6;i>=0;i--) {
      const distance = i-progress%1;
      if(distance<-.37)continue;
      const p = depth(distance);
      if (p<.18) continue;
      for(const side of [-1,1]){
        const index=(i+Math.floor(progress)+(side>0?1:0))%4;
        c.save();
        c.globalAlpha = Math.min(1,(p-.18)*17);
        c.translate(x(p,side*(index===2 ? 310:351)),y(p));c.scale(-side,1);
        if(index!==3)place(c,index===2?sign:tree,0,0,p*(index===2?1.05:1.21));
        c.restore();
      }
    }

    // Checkered finish stripe appears where the final set of cars crosses.
    const finish = RALLY_ROWS - time;
    if(finish < 4) {
      const p=depth(finish+.09);
      for(const edge of [-1,1]) {
        c.save();
        c.translate(x(p,260*edge),y(p));
        c.scale(p*edge,p);
        c.strokeStyle = ink;
        c.lineWidth = 4;
        c.fillStyle=cream;
        c.fillRect(-4,-222,8,222); c.strokeRect(-4,-222,8,222);
        oval(c,0,-222,9,9,ink);
        oval(c,0,-222,5,5,"#ffda65");
        for (let i=0; i<6; i++) for(let j=0;j<4;j++) {
          c.fillStyle = (i+j)%2 ? ink : cream;
          c.fillRect(4+i*15,-212+j*15,15.5,15.5);
        }
        c.strokeRect(4,-212,90,60);
        c.restore();
      }
      for(let row=0;row<2;row++)for(let i=0;i<18;i++){
        band(p*(1+row*.061),p*(1.064+row*.061),-234+i*26,-208+i*26,(i+row)%2?cream:ink);
      }
    }
    const passed = Math.floor(run.ticks/RALLY_STEPS);
    const since = time - passed;
    const last = passed && course[passed-1];
    const lastLane = Number(run.recent.at(-(run.ticks % RALLY_STEPS)-1));
    const crash = !!last && last.traffic.includes(lastLane);
    for(let row=Math.min(RALLY_ROWS-1,Math.floor(time)+3);row>=Math.max(0,passed-1);row--){
      const z=row+1-time;
      if(z < -.45 || z > 3.9) continue;
      const p=depth(z), line=course[row];
      for(const slot of line.traffic) {
        if(row<passed && slot===lastLane)continue;
        place(c,traffic[(row+slot)%2],x(p,158*(slot-1)),y(p),p*.89);
      }
      if(row>=passed || line.star!==lastLane) {
        const sx=x(p,158*(line.star-1)),sy=y(p);
        oval(c,sx,sy-2*p,36*p,9*p,"#28204375");
        place(c,pickup,sx,sy-13*p,p*(.94+Math.sin(progress*6)*.04));
      }
    }
    const carX=x(1,(lane-1)*158);
    c.save();
    c.translate(carX,y(1)+6+(reduce ? 0 : 1.7*Math.sin(progress*25)));
    c.rotate(reduce ? 0 : lean*.115);
    place(c,player,0,0,.91);
    c.restore();
    if(last && since<.56 && (crash || run.streak)) {
      const k=reduce?0:since/.56;
      c.save();
      c.globalAlpha = reduce || run.over ? 1 : Math.min(1, (1-k)*2.25);
      c.translate(x(1,(lastLane-1)*158),y(.679)-k*50);
      const label=crash ? "−1" : "+" + (run.streak*10+5);
      c.lineWidth=7; c.lineJoin="round"; c.strokeStyle=ink;
      c.textAlign="center"; c.font="650 39px Fredoka, sans-serif";
      c.strokeText(label,0,0); c.fillStyle=crash ? "#ff8073" : "#ffdc51"; c.fillText(label,0,0);
      for (let i=0;i<6;i++) {
        const a=Math.PI*i/3;
        const dx=Math.cos(a)*(48+28*k),dy=Math.sin(a)*(23+17*k)-14;
        oval(c,dx,dy,5,5,ink); oval(c,dx,dy,3.2,3.2,crash?"#ff8073":"#ffe070");
      }
      c.restore();
    }
    if(run.won) {
      c.fillStyle="#fff6bb2f";c.fillRect(0,0,640,640);
    }
  };
}
