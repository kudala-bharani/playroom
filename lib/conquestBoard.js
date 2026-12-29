// Pointy-top hexagons in axial coordinates. The map is shared by the rules,
// the SVG board and the bots. Persist only the cells, in reading order.
const shapes = new Map();
const directions = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
export const gemCount = { easy:4, medium:5, hard:6 };
export const mapRadius = count => count <= 3 ? 3 : count <= 6 ? 4 : 5;

export function conquestMap(radius) {
  if (shapes.has(radius)) return shapes.get(radius);
  if (![3,4,5].includes(radius)) throw new RangeError("Invalid map size");
  const cells = [], indices = new Map();
  for (let r = -radius; r <= radius; r++) {
    for (let q = -radius; q <= radius; q++) {
      const ring = Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
      if (ring > radius) continue;
      const index = cells.length;
      indices.set([q,r].join(),index);
      cells.push({ index, q, r, ring, x:q+r/2, y:r*Math.sqrt(3)/2 });
    }
  }
  const map = cells.map(cell => ({
    ...cell,
    neighbors: directions.map(([q,r])=>indices.get([cell.q+q,cell.r+r].join()) ?? -1),
  }));
  shapes.set(radius,map);
  return map;
}

// Each neutral patch can be reached from several border cells. A single
// traversal finds all legal moves and never counts the same gem twice.
function patches(map, owners, gems, colors, seat) {
  const groups = Array.from({length:colors},()=>[]);
  const seen = new Set();
  for (const cell of map) {
    const i = cell.index;
    if (owners[i] || !cell.neighbors.some(j=>owners[j]===seat)) continue;
    const stack = [i], color = gems[i];
    while (stack.length) {
      const n = stack.pop();
      if (seen.has(n)) continue;
      seen.add(n);
      groups[color].push(n);
      for (const j of map[n].neighbors) {
        if (owners[j]===0 && gems[j]===color && !seen.has(j)) stack.push(j);
      }
    }
  }
  return groups;
}

// Once a pocket touches only one territory its owner can never change.
// Award it now, including pockets captured by a player other than the mover.
function settle(map, owners) {
  const seen = new Set();
  for (const {index} of map) {
    if (owners[index] || seen.has(index)) continue;
    const pocket = [], adjacent = new Set(), stack = [index];
    while (stack.length) {
      const n = stack.pop();
      if (seen.has(n)) continue;
      seen.add(n);
      pocket.push(n);
      for (const j of map[n].neighbors) {
        if (j<0) continue;
        if (owners[j]) adjacent.add(owners[j]);
        else if (!seen.has(j)) stack.push(j);
      }
    }
    if (adjacent.size===1) {
      const [owner] = adjacent;
      for (const i of pocket) owners[i] = owner;
    }
  }
}

export function conquestChoices(board, seat=board.turn) {
  const {radius, owners, gems, count, level} = board;
  const map = conquestMap(radius);
  return patches(map, owners, gems, gemCount[level], seat).map((tiles, color) => {
    if (!tiles.length) return null;
    const after = owners.slice();
    for (const i of tiles) after[i] = seat;
    settle(map,after);
    const gains = Array(count).fill(0), claimed = [];
    for (let i=0; i<after.length; i++) {
      if (after[i] && !owners[i]) {
        gains[after[i]-1]++;
        if (after[i]===seat) claimed.push(i);
      }
    }
    return { color, tiles, claimed, gains, after, gain:gains[seat-1] };
  });
}

// Snake order gives the last player a second turn before the opener can
// claim another border. Rotate both ends of the order between boards.
export function nextFrontier(state, owners) {
  const {radius,count,starter,board,turn}=state;
  const first=(starter+board-2)%count;
  let direction=state.direction;
  let slot=(turn-1-first+count)%count;
  const available = new Set();
  for (const cell of conquestMap(radius)) {
    if (owners[cell.index]) continue;
    for (const i of cell.neighbors) if (owners[i]) available.add(owners[i]);
  }
  for (let n=0;n<count*2;n++) {
    if (slot+direction<0 || slot+direction>=count) direction=-direction;
    else slot+=direction;
    const next=(first+slot)%count+1;
    if (available.has(next)) return {turn:next,direction};
  }
  return null;
}

// Color a shuffled map while limiting large streaks. An early turn should
// offer a decision instead of letting one lucky start swallow half a board.
function paint(map, owners, colors) {
  const gems = Array(map.length).fill(-1);
  const todo = map.filter(c=>!owners[c.index]);
  while (todo.length) {
    const k = Math.floor(Math.random()*todo.length);
    const cell = todo[k];
    todo[k] = todo.at(-1);
    todo.pop();
    const start = Math.floor(Math.random()*colors);
    let bestColor = start, fewest=Infinity;
    for (let offset=0;offset<colors;offset++) {
      const candidate=(start+offset)%colors;
      const stack=[cell.index], seen=new Set();
      while (stack.length) {
        const n=stack.pop();
        if (seen.has(n)) continue;
        seen.add(n);
        for (const i of map[n].neighbors) if (gems[i]===candidate && !seen.has(i)) stack.push(i);
      }
      if (seen.size<fewest) {
        fewest=seen.size;
        bestColor=candidate;
      }
      if (fewest<=4) break;
    }
    gems[cell.index]=bestColor;
  }
  return gems;
}

export function dealConquest({count,level}) {
  const radius=mapRadius(count), map=conquestMap(radius);
  // Start one space in from the edge so everyone has six neighbors.
  const ring=map.filter(cell=>cell.ring===radius-1)
    .sort((a,b)=>Math.atan2(a.x,-a.y)-Math.atan2(b.x,-b.y));
  const offset=Math.floor(Math.random()*ring.length);
  const homes=Array.from({length:count},(_,i)=>ring[(offset+Math.round(i*ring.length/count))%ring.length].index);
  const owners=Array(map.length).fill(0);
  homes.forEach((cell,i)=>{owners[cell]=i+1;});
  const colors=gemCount[level];
  let gems, best=Infinity;
  // Try a small fixed number of layouts, favoring balanced opening choices.
  for (let i=0;i<16;i++) {
    const trial=paint(map,owners,colors);
    const first=homes.map((_,j)=>patches(map,owners,trial,colors,j+1).map(t=>t.length));
    const bestMove=first.map(options=>Math.max(...options));
    const cost=(Math.max(...bestMove)-Math.min(...bestMove))*4 +
      first.reduce((sum,options)=>sum+Math.max(0,3-options.filter(Boolean).length)*6,0)+
      bestMove.reduce((sum,n)=>sum+Math.abs(n-3),0);
    if (cost<best) { best=cost; gems=trial; }
    if (best===0) break;
  }
  return {radius, homes, owners, gems};
}
