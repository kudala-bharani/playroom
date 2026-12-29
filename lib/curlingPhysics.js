// Coordinates are always left to right, even on a portrait screen. A shot
// names the point where the stone would come to rest on an empty sheet.
/** @typedef {{x:number,y:number}} Point */
/** @typedef {Point & {bend:number}} Aim */
/** @typedef {Point & {seat:number,id:number}} Stone */

export const RINK = { width:760, height:360, start:64, house:584, middle:180, radius:21, release:132 };
export const RINGS = [124,84,44];
const { start, house, middle, width, height, radius, release } = RINK;
const diameter = 2*radius;
const edge = radius+4;
const drag = .08;
const precision = 100;

/** @param {number} x @param {number} y @param {number} bend @returns {Aim} */
export function aimAt(x,y,bend) {
  return {
    x:Math.max(release,Math.min(width-edge,Math.round(x))),
    y:Math.max(edge,Math.min(height-edge,Math.round(y))),
    bend,
  };
}

/** @param {Point} point */
export function inPlay({x,y}) {
  return Number.isFinite(x) && Number.isFinite(y) &&
    x>=release && x<=width-edge && y>=edge && y<=height-edge;
}

/** @param {Aim} aim @param {number} t @returns {Point} */
export function guide(aim,t) {
  // Curl around other stones without changing the intended stopping point.
  const dx = aim.x-start;
  return { x:start+t*dx, y:middle+t*(aim.y-middle)+aim.bend*.56*dx*t*(1-t) };
}

function snap(n) { return Math.round(n*precision)/precision; }
function still(stone) { return {id:stone.id,seat:stone.seat,x:snap(stone.x),y:snap(stone.y)}; }

function bump(a,b) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const distance2=dx*dx+dy*dy;
  if (distance2>=diameter*diameter) return false;
  const distance=Math.sqrt(distance2);
  const nx=distance?dx/distance:1, ny=distance?dy/distance:0;
  const correction=(diameter-distance)*.5;
  a.x-=nx*correction;
  a.y-=ny*correction;
  b.x+=nx*correction;
  b.y+=ny*correction;

  // Equal masses. Transfer the component along the collision normal and
  // leave tangential motion alone. The restitution coefficient is 0.9.
  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
  if (closing<=0) return false;
  const impulse=closing*.95;
  a.vx-=impulse*nx;
  a.vy-=impulse*ny;
  b.vx+=impulse*nx;
  b.vy+=impulse*ny;
  return true;
}

/**
 * Fixed steps make collisions independent of display frame rate. Only the
 * client needs intermediate frames. Room storage contains settled positions
 * and the current launch parameters, never a trail of rendered frames.
 * @param {Stone[]} stones @param {number} seat @param {number} id
 * @param {Aim} aim @param {boolean} [animate]
 */
export function simulate(stones,seat,id,aim,animate=false) {
  const shot={seat,id,x:start,y:middle,vx:0,vy:0};
  let bodies=[...stones.map(item=>({...item,vx:0,vy:0})),shot];
  /** @type {Stone[][]} */
  const frames=[];
  const steps=Math.ceil(Math.sqrt(2*Math.hypot(aim.x-start,aim.y-middle)/drag));
  let free=true;
  let hit=-1;
  if (animate) frames.push(bodies.map(still));
  // At most sixteen stones, each moving much less than a radius per step.
  for (let frame=1;frame<=240;frame++) {
    for (const body of bodies) {
      if (body===shot && free) {
        const point=guide(aim,1-(1-Math.min(frame/steps,1))**2);
        body.vx=point.x-body.x;
        body.vy=point.y-body.y;
        body.x=point.x;
        body.y=point.y;
      } else {
        const speed=Math.hypot(body.vx,body.vy);
        if (!speed) continue;
        const slow=Math.max(0,1-drag/speed);
        body.vx*=slow;
        body.vy*=slow;
        body.x+=body.vx;
        body.y+=body.vy;
      }
    }
    // A second pass distributes contact pressure through tightly packed stones.
    for (let pass=0;pass<2;pass++) {
      for (let i=1;i<bodies.length;i++) for (let j=0;j<i;j++) {
        if (bump(bodies[i],bodies[j]) && (bodies[i]===shot || bodies[j]===shot)) {
          free=false;
          if (hit<0) hit=frame;
        }
      }
    }
    bodies=bodies.filter(body=>body.x>=edge && body.x<=width-edge && body.y>=edge && body.y<=height-edge);
    if (animate) frames.push(bodies.map(still));
    if (!bodies.some(body=>body.vx || body.vy)) break;
  }
  return { stones:bodies.filter(inPlay).map(still), frames, hit };
}

/** @param {Point} point */
export function distanceToHouse(point) {
  return Math.hypot(point.x-house,point.y-middle);
}

/** @param {number} count @param {Stone[]} stones */
export function endPoints(count,stones) {
  const gains=Array(count).fill(0);
  let nearest=Infinity;
  let closest=0;
  for (const stone of stones) {
    const distance=distanceToHouse(stone);
    const value=RINGS.filter(r=>distance<=r).length;
    if (!value) continue;
    gains[stone.seat-1]+=value;
    if (distance<nearest) {
      closest=stone.seat;
      nearest=distance;
    } else if (distance===nearest && closest!==stone.seat) {
      // Two different players equally close have no sole closest stone.
      closest=0;
    }
  }
  if (closest) gains[closest-1]++;
  return {gains,closest};
}
