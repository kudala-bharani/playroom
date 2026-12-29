import { validParty } from "./gameOptions.js";
import { patchInk, validInk } from "./sketchPad.js";
import { sketches, traceScore } from "./sketchTrace.js";

export const TRIES = 3;
export const GOAL = 70;

// Only the first spelling appears on the artist's card. Other spellings and
// common regional names are accepted without disclosing the answer bank.
const words = {
  easy: {
    Animals:"cat|kitten,dog|puppy,fish,rabbit|bunny,snake,snail,pig,mouse,bird,spider,duck,elephant,bee|bumblebee,crab,whale,frog,horse,cow,sheep,lion",
    Food:"pizza,apple,banana,carrot,egg,ice cream|ice cream cone,cake,pear,lemon,cheese,bread,grapes|grape,orange,cookie|biscuit,donut|doughnut",
    Outside:"sun,moon,tree,rainbow,cloud,flower,star,mountain,leaf,cactus,volcano,snow|snowfall,river,grass,bridge,sunflower",
    Things:"house,car,boat|ship,key,clock,balloon,book,pencil,heart,hat,kite,shoe,umbrella,crown,ladder,chair,bed,bell,door,train,plane|airplane|aeroplane",
  },
  medium: {
    Animals:"penguin,flamingo,giraffe,kangaroo,octopus,peacock,owl,bat,dolphin,shark,camel,scorpion,turtle|tortoise,crocodile|alligator,squirrel,rhinoceros|rhino,zebra",
    Food:"pineapple,mushroom,watermelon,hamburger|burger|cheeseburger,popcorn,broccoli,strawberry,cupcake,pancakes|pancake,hot dog,sandwich,pumpkin,cherries|cherry,pretzel",
    Outside:"waterfall,campfire|bonfire,beach,lightning|lightning bolt,island,snowflake,lighthouse,castle,tent,snowman,tree house,igloo,fountain,water slide",
    Things:"toothbrush,scissors,bicycle|bike,guitar,backpack|rucksack|schoolbag,basketball,rocket|rocket ship,skateboard,headphones,sunglasses,helicopter,camera,microphone,skipping rope|jump rope,alarm clock,vacuum cleaner|vacuum",
    People:"astronaut,mermaid,pirate,robot,wizard,clown,chef,firefighter|fireman,ninja,doctor|physician,magician",
  },
  hard: {
    Objects:"hourglass|sand timer,fire extinguisher,roller skates|roller skate,typewriter,compass,binoculars,sewing machine,parachute,anchor,trumpet,roller coaster,traffic light|traffic lights,hot air balloon,windmill,submarine,treasure chest,webcam,metal detector,record player|turntable,shopping cart|shopping trolley,pocket watch,drawbridge,periscope",
    Creatures:"chameleon,jellyfish,sea horse,dragonfly,unicorn,hedgehog,platypus,ostrich,walrus,armadillo,woodpecker,centipede,swordfish,anglerfish,manta ray|stingray,anteater,pufferfish|blowfish",
    Activities:"ice skating,skydiving,fishing,scuba diving,surfing,tightrope walking|tightrope,juggling,archery,skiing,rock climbing,mountain biking,skateboarding,snorkeling|snorkelling,ice fishing,horse riding|horseback riding,water skiing,tug of war",
    Nature:"shooting star,solar eclipse|eclipse,black hole,northern lights|aurora|aurora borealis,tornado,thunderstorm,quicksand,coral reef,cave,glacier,meteor shower,sandstorm,water spout,sinkhole,solar system",
  },
};

const decks = Object.fromEntries(Object.entries(words).map(([level,categories])=>[
  level,Object.entries(categories).flatMap(([category,items])=>items.split(",").map(item=>({
    category, words:item.split("|"),
  }))),
]));

/**
 * @typedef {import("./partyTypes").PartySettings} Settings
 * @typedef {import("./partyTypes").PartyState & {
 *   game:"sketch", page:number, total:number, artist:number, phase:"ready"|"draw"|"pass"|"guess"|"reveal",
 *   attempts:number[], ink:string, rev:number, deadline:number, solvedBy:number, swapped:boolean
 * }} SketchSheet
 * @typedef {SketchSheet & { deck:number[] }} SketchState
 * @typedef {SketchSheet & { prompt:string, hint:string, category:string, figure:number }} SketchView
 */

/** @param {Settings} settings @param {number} now @returns {SketchState} */
export function createSketch(settings, now) {
  if (!validParty("sketch",settings)) throw new RangeError("Invalid Sketch Relay settings");
  const total = settings.count*settings.rounds;
  const length = settings.mode === "solo" ? sketches.length : decks[settings.level].length;
  if (length < total*2) throw new RangeError("Not enough sketches for this match");
  const deck = Array.from({length},(_,i)=>i);
  // Deal a spare for each artist's optional redraw. Never send the deck.
  for (let i=0;i<total*2;i++) {
    const j=i+Math.floor(Math.random()*(deck.length-i));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  return { ...settings, game:"sketch", turn:settings.starter, winner:0, draw:false,
    points:Array(settings.count).fill(0), page:1, total, artist:settings.starter, phase:"ready",
    deck:deck.slice(0,total*2), attempts:Array(settings.count).fill(0),
    ink:"", rev:0, deadline:0, solvedBy:0, swapped:false };
}

/** @param {SketchState} p */
function card(p) {
  return p.deck[(p.page-1)*2 + Number(p.swapped)];
}

/** @param {SketchState} p @param {number} seat @returns {SketchView} */
export function sketchView(p,seat) {
  const { game,count,mode,starter,botSeats,seconds,rounds,level,turn,winner,draw,points,
    page,total,artist,phase,attempts,ink,rev,deadline,solvedBy,swapped }=p;
  // A malformed local save must be rejected before its paths reach the canvas.
  // Room ink has already passed validation when the server applied its patch.
  if (mode!=="online" && (!validInk(ink) || p.deck.length!==2*total || total!==rounds*count ||
      p.deck.some(i=>!Number.isInteger(i) || !(mode==="solo" ? sketches : decks[level])[i]) ||
      attempts.length!==count || !["ready","draw","pass","guess","reveal"].includes(phase)))
    throw new RangeError("Invalid sketch");
  const drawing = phase==="draw", showing = phase==="reveal";
  const allowed = showing || drawing && seat===artist;
  const index = card(p);
  const entry = mode==="solo" ? null : decks[level][index];
  const answer = entry ? entry.words[0] : sketches[index].name;
  return { game,count,mode,starter,botSeats:[...botSeats],seconds,rounds,level,turn,winner,draw,points:[...points],
    page,total,artist,phase,attempts:[...attempts],ink,rev,deadline,solvedBy,swapped,
    prompt:allowed ? answer : "", figure:mode==="solo" && allowed ? index : -1,
    category:entry && phase!=="ready" && level!=="hard" ? entry.category : "",
    hint:entry && phase!=="ready" ? answer.split(" ").map(word=>
      (level==="easy" ? word[0] : "")+"_".repeat(word.length-Number(level==="easy"))).join(" ") : "",
  };
}

/** @param {SketchState} p @param {number} now */
function clock(p,now) { return p.seconds ? now + p.seconds*1000 : 0; }

/** @param {SketchState} p @param {number} [solvedBy] @returns {SketchState} */
function reveal(p,solvedBy=0) {
  const points = [...p.points];
  if (p.mode==="solo") points[0] += traceScore(card(p),p.ink,p.level).score;
  else if (solvedBy) {
    points[p.artist-1] += 2;
    points[solvedBy-1] += p.attempts[solvedBy-1] === 1 ? 3 : 2;
  }
  let winner = 0, draw = false;
  if (p.page===p.total) {
    const best = Math.max(...points);
    const top = points.indexOf(best);
    if (p.mode==="solo" ? best>=p.total*GOAL : top===points.lastIndexOf(best)) winner = top+1;
    else draw = true;
  }
  return { ...p, points, solvedBy, phase:"reveal", deadline:0, winner, draw,
    turn:p.page===p.total ? 0 : p.artist%p.count+1 };
}

/** @param {SketchState} p @returns {SketchState} */
function finishDrawing(p) {
  if (p.mode==="local" && p.ink)
    return { ...p, phase:"pass", turn:p.artist%p.count+1, deadline:0 };
  return reveal(p);
}

/** @param {string} text */
function clean(text) { return text.toLowerCase().replace(/[^a-z]/g,""); }

/** @param {SketchState} p @param {number} seat @param {string} word @param {number} now @returns {SketchState} */
function guess(p,seat,word,now) {
  const attempts = [...p.attempts];
  attempts[seat-1]++;
  const value = clean(word);
  const correct = deckMatches(p.level,card(p),value);
  const next = { ...p, attempts };
  if (correct) return reveal(next,seat);
  for (let i=0;i<p.count;i++) {
    const other = (seat+i)%p.count+1;
    if (other!==p.artist && attempts[other-1]<TRIES) {
      if (p.mode==="online") return next;
      // Only ask players to pass a device if another person will use it.
      if (other===seat) return { ...next, deadline:clock(p,now) };
      return { ...next, phase:"pass", deadline:0, turn:other };
    }
  }
  return reveal(next);
}

/** @param {string} level @param {number} index @param {string} value */
function deckMatches(level,index,value) {
  return decks[level][index].words.some(/** @param {string} entry */ entry=>{
    const target = clean(entry);
    if (value===target) return true;
    if (target==="mouse") return value==="mice";
    if (target==="leaf") return value==="leaves";
    if (target==="snowman") return value==="snowmen";
    if (/[^aeiou]y$/.test(target)) return value===target.slice(0,-1)+"ies";
    return value===target+(/(s|x|ch|sh)$/.test(target)?"es":"s");
  });
}

/** @param {SketchState} p @param {number} now @returns {SketchState|null} */
export function tickSketch(p,now) {
  if (!p.deadline || now < p.deadline || p.draw || p.winner) return null;
  if (p.phase==="draw") return finishDrawing(p);
  if (p.phase==="guess") return guess(p,p.turn,"",now);
  return null;
}

// Room versions can advance on a guess while ink is in flight. Each artist
// patch addresses one sheet and one revision. Guesses have per-seat counters.
// Both survive concurrent updates and reject replays of a lost response.
/** @param {SketchState} p @param {number} seat @param {unknown} move
 * @param {number} now @returns {SketchState|null} */
export function stepSketch(p,seat,move,now) {
  if (p.game!=="sketch" || p.winner || p.draw || !Number.isInteger(seat) || seat<1 || seat>p.count ||
      !move || typeof move!=="object" || Array.isArray(move) || !Number.isFinite(now) ||
      (p.deadline && now>=p.deadline)) return null;
  const m = /** @type {Record<string,any>} */ (move);
  if (m.page!==p.page) return null;
  if (p.phase==="ready") {
    if (m.kind!=="start" || seat!==p.artist) return null;
    return { ...p, phase:"draw", deadline:clock(p,now) };
  }
  if (p.phase==="reveal") {
    if (m.kind!=="next" || seat!==p.turn) return null;
    return { ...p, phase:"ready", page:p.page+1, artist:p.turn, attempts:Array(p.count).fill(0),
      ink:"", rev:0, solvedBy:0, swapped:false };
  }
  if (p.phase==="pass") {
    if (m.kind!=="ready" || seat!==p.turn || m.attempt!==p.attempts[seat-1]) return null;
    return { ...p, phase:"guess", deadline:clock(p,now) };
  }
  if (p.phase==="draw" && seat===p.artist) {
    if (m.rev!==p.rev) return null;
    if (m.kind==="swap" && !p.swapped && !p.rev && p.mode!=="solo") {
      return { ...p, swapped:true, rev:p.rev+1 };
    }
    if (m.kind==="done") return finishDrawing(p);
    if (m.kind!=="ink") return null;
    const ink = patchInk(p.ink,m.from,m.data);
    return ink===null ? null : { ...p, ink, rev:p.rev+1 };
  }
  if (seat===p.artist || !p.ink || p.mode==="solo" || p.attempts[seat-1]>=TRIES ||
      (p.mode==="local" && (p.phase!=="guess" || p.turn!==seat)) ||
      m.attempt!==p.attempts[seat-1]) return null;
  if (m.kind==="skip" && p.mode==="local") return guess(p,seat,"",now);
  if (m.kind!=="guess" || typeof m.word!=="string" ||
      !/^[A-Za-z '-]{1,36}$/.test(m.word) || !clean(m.word)) return null;
  return guess(p,seat,m.word,now);
}
