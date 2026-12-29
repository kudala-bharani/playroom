// Edges are horizontal first, then vertical. Both runs and all cells are in
// row-major order. Zero marks an unclaimed edge or box. Seats start at one.
/**
 * @typedef {Readonly<{
 *   game: 'boxes', count: number, size: number, starter: number, turn: number,
 *   winner: number, draw: boolean, points: number[], edges: number[],
 *   cells: number[], moves: number[], last: number
 * }>} BoxesPosition
 * @typedef {'easy' | 'medium' | 'hard'} BoxesLevel
 */

/** @param {number} size */
function layout(size) {
  const vertical = size * (size + 1);
  /** @type {number[][]} */
  const neighbors = Array.from({ length: 2 * vertical }, () => []);
  const sides = Array.from({ length: size * size }, (_, cell) => {
    const left = vertical + cell + Math.floor(cell / size);
    const edges = [cell, cell + size, left, left + 1];
    for (const edge of edges) neighbors[edge].push(cell);
    return edges;
  });
  return { neighbors, sides };
}

const boards = [layout(3), layout(4), layout(5)];

/** @param {number} count @param {number} starter @param {number} size */
function validBoard(count, starter, size) {
  return Number.isInteger(count) && count >= 2 && count <= 4 &&
    Number.isInteger(starter) && starter >= 1 && starter <= count &&
    Number.isInteger(size) && size >= 3 && size <= 5;
}

/** @param {BoxesPosition} position */
function freeze(position) {
  Object.freeze(position.points);
  Object.freeze(position.edges);
  Object.freeze(position.cells);
  Object.freeze(position.moves);
  return Object.freeze(position);
}

/**
 * @param {number} count
 * @param {number} [starter]
 * @param {number} [size] Boxes on each side of the board.
 * @returns {BoxesPosition}
 */
export function createBoxes(count, starter = 1, size = 4) {
  if (!validBoard(count, starter, size)) throw new RangeError('Invalid board size, player count or starter');
  return freeze({
    game: 'boxes', count, size, starter, turn: starter, winner: 0, draw: false,
    points: Array(count).fill(0), edges: Array(2 * size * (size + 1)).fill(0),
    cells: Array(size * size).fill(0), moves: [], last: -1,
  });
}

/**
 * @param {BoxesPosition} position
 * @param {number} edge
 * @returns {BoxesPosition | null}
 */
export function stepBoxes(position, edge) {
  if (!position || position.game !== 'boxes' || position.winner || position.draw ||
      !Number.isInteger(edge) || edge < 0 || edge >= position.edges.length ||
      position.edges[edge] !== 0) return null;
  const { size, count, starter, turn } = position;
  const { neighbors, sides } = boards[size - 3];
  const edges = position.edges.slice();
  const cells = position.cells.slice();
  const points = position.points.slice();
  const moves = [...position.moves, edge];
  edges[edge] = turn;
  let captured = 0;
  for (const cell of neighbors[edge]) {
    if (sides[cell].every(side => edges[side])) {
      cells[cell] = turn;
      captured++;
    }
  }
  points[turn - 1] += captured;
  let winner = 0;
  let draw = false;
  if (moves.length === edges.length) {
    const most = Math.max(...points);
    draw = points.indexOf(most) !== points.lastIndexOf(most);
    if (!draw) winner = points.indexOf(most) + 1;
  }
  return freeze({
    game: 'boxes', count, size, starter, turn: captured ? turn : turn % count + 1,
    winner, draw, points, edges, cells, moves, last: edge,
  });
}

/**
 * Replay the bounded history and verify every claim against the reconstructed
 * state. Unknown metadata never flows from a saved game into a live position.
 * @param {unknown} value
 * @returns {BoxesPosition | null}
 */
export function restoreBoxes(value) {
  if (!value || typeof value !== 'object') return null;
  const saved = /** @type {BoxesPosition} */ (value);
  if (saved.game !== 'boxes' || !validBoard(saved.count, saved.starter, saved.size) ||
      !Array.isArray(saved.moves) || saved.moves.length > 2 * saved.size * (saved.size + 1)) return null;
  let position = createBoxes(saved.count, saved.starter, saved.size);
  for (const edge of saved.moves) {
    const next = stepBoxes(position, edge);
    if (!next) return null;
    position = next;
  }
  if (saved.turn !== position.turn || saved.last !== position.last ||
      saved.winner !== position.winner || saved.draw !== position.draw) return null;
  for (const key of /** @type {const} */ (['edges', 'cells', 'points'])) {
    const array = saved[key];
    if (!Array.isArray(array) || array.length !== position[key].length ||
        position[key].some((owner, i) => owner !== array[i])) return null;
  }
  return position;
}

/** @param {number[]} list @param {() => number} random */
function pick(list, random) {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

/**
 * @param {BoxesPosition} position
 * @param {BoxesLevel} [level]
 * @param {() => number} [random]
 * @returns {number | null}
 */
export function chooseBoxes(position, level = 'hard', random = Math.random) {
  if (position.winner || position.draw) return null;
  const { neighbors, sides } = boards[position.size - 3];
  const open = position.edges.flatMap((owner, i) => owner ? [] : [i]);
  if (!open.length) return null;
  if (open.length === 1) return open[0];
  if (level === 'easy' && random() < 0.65) return pick(open, random);

  const free = sides.map(edges => edges.filter(edge => !position.edges[edge]).length);
  /** @type {number[]} */
  const safe = [];
  /** @type {number[]} */
  const captures = [];
  let best = 0;
  for (const edge of open) {
    const cells = neighbors[edge];
    const gain = cells.filter(cell => free[cell] === 1).length;
    if (gain > best) { best = gain; captures.length = 0; }
    if (gain && gain === best) captures.push(edge);
    if (cells.every(cell => free[cell] > 2)) safe.push(edge);
  }

  if (level === 'hard') {
    const late = position.count === 2 ? EXACT_EDGES : 8;
    if (open.length <= late || (position.count === 2 && open.length <= 30 &&
        safe.length <= 7 && (!best || !safe.length))) {
      const choice = endgame(position, open, random);
      if (choice !== null) return choice;
    }
    if (!best) {
      if (safe.length === 1) return safe[0];
      return forecast(position, open, safe, free, random);
    }
  }
  if (best) return pick(captures, random);
  return pick(level !== 'easy' && safe.length ? safe : open, random);
}

// Search the remaining edges on a compact board. At most 25 boxes fit in a
// five-bit score. Packing the players' future gains from the current seat's
// perspective lets a single cache entry serve all ways to reach that board.
// A non-scoring move rotates the vector. A capture adds to the low five bits.
const EXACT_EDGES = 14;
const SEARCH_STATES = 6000;

/**
 * @param {BoxesPosition} position
 * @param {number[]} open
 * @param {() => number} random
 * @returns {number | null}
 */
function endgame(position, open, random) {
  const { count, turn, points, size } = position;
  const { neighbors } = boards[size - 3];
  const n = open.length;
  const full = (1 << n) - 1;
  const shift = 5 * (count - 1);
  const keep = (1 << shift) - 1;
  const exact = n <= EXACT_EDGES;
  const boxes = new Int32Array(size * size);
  for (let i = 0; i < n; i++) {
    for (const cell of neighbors[open[i]]) boxes[cell] |= 1 << i;
  }
  const a = new Int32Array(n);
  const b = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const cells = neighbors[open[i]];
    a[i] = boxes[cells[0]];
    b[i] = cells.length === 2 ? boxes[cells[1]] : 0;
  }

  // Before the exact search fits, follow captures, consider tactical
  // handouts and avoid opening a chain while a safe edge remains.
  /** @param {number} mask */
  function candidates(mask) {
    let scores = 0;
    let safe = 0;
    for (let edges = mask; edges; edges &= edges - 1) {
      const bit = edges & -edges;
      const i = 31 - Math.clz32(bit);
      const rest = mask ^ bit;
      const one = a[i] & rest;
      const two = b[i] & rest;
      if (one && (!b[i] || two)) {
        if ((one & (one - 1)) && (!b[i] || (two & (two - 1)))) safe |= bit;
        continue;
      }
      const other = one | two;
      // A free point, a double, or a capture into a junction.
      if (!other || (other & (other - 1))) return bit;
      const j = 31 - Math.clz32(other);
      const beyond = (a[j] | b[j]) & rest & ~other;
      if (!beyond && b[j]) return bit; // Three boxes, both ends already open.
      if (beyond && !(beyond & (beyond - 1))) {
        const k = 31 - Math.clz32(beyond);
        if ((a[k] & mask) !== beyond && (b[k] & mask) !== beyond) return bit;
      }
      // Two boxes at the end of a chain or four at the end of a loop:
      // taking the middle edge instead can force the opponent to open next.
      scores |= bit | other;
    }
    return scores || safe || mask;
  }

  // In two-player play, maximizing boxes is minimax. With more seats, each
  // opponent seeks the most boxes for itself, then limits the leading rival.
  /** @param {number} gains @param {boolean} root */
  function utility(gains, root) {
    const ours = gains & 31;
    if (count === 2) return ours;
    let rival = 0;
    for (let i = 1; i < count; i++) {
      const score = (gains >>> (5 * i)) & 31;
      rival = Math.max(rival, score + (root ? points[(turn - 1 + i) % count] : 0));
    }
    return root ? (ours + points[turn - 1] - rival) * 32 + ours : ours * 32 - rival;
  }

  const table = exact ? new Uint32Array(1 << n) : null;
  /** @type {Map<number, number>} */
  const cache = new Map();
  /** @type {number[]} */
  const choices = [];
  let stopped = false;

  /** @param {number} mask @returns {number} */
  function solve(mask) {
    if (!mask) return 0;
    const known = table ? table[mask] : cache.get(mask);
    if (known) return known;
    if (!table && cache.size >= SEARCH_STATES) {
      stopped = true;
      return 0;
    }
    const root = mask === full;
    let best = -Infinity;
    let vector = 0;
    for (let edges = exact ? mask : candidates(mask); edges; edges &= edges - 1) {
      const bit = edges & -edges;
      const i = 31 - Math.clz32(bit);
      const gain = Number((a[i] & mask) === bit) + Number((b[i] & mask) === bit);
      const child = solve(mask ^ bit);
      if (stopped) return 0;
      const value = gain ? child + gain : ((child & keep) << 5) | (child >>> shift);
      const safe = root && !gain && neighbors[open[i]].every(cell => {
        const left = boxes[cell] & (mask ^ bit);
        return left & (left - 1);
      });
      const score = utility(value, root) * 8 + gain * 2 + Number(safe);
      if (score > best) {
        best = score;
        vector = value;
        if (root) choices.length = 0;
      }
      if (root && score === best) choices.push(open[i]);
    }
    if (table) table[mask] = vector;
    else cache.set(mask, vector);
    return vector;
  }

  solve(full);
  return stopped ? null : pick(choices, random);
}

// A safe edge can make other choices unsafe, but never the reverse. Try
// every candidate against the same shuffled continuations, exhausting safe
// choices before estimating the chains left over. Limit work on large boards.
/**
 * @param {BoxesPosition} position
 * @param {number[]} open
 * @param {number[]} safe
 * @param {number[]} free
 * @param {() => number} random
 */
function forecast(position, open, safe, free, random) {
  const { count, turn, points, size, edges } = position;
  const { neighbors, sides } = boards[size - 3];
  const options = safe.length ? safe : open;
  const initial = Uint8Array.from(edges, owner => Number(!owner));
  const available = initial.slice();
  const left = new Uint8Array(free.length);
  const visited = new Uint8Array(free.length);
  const stack = new Uint8Array(edges.length);
  const totals = new Uint8Array(count);
  /** @type {number[]} */
  const chains = [];

  // XOR all unplayed edges at each box. When only one remains, its ID is
  // available immediately, so an entire run of captures costs one pass.
  const originalLinks = new Uint8Array(free.length);
  for (const edge of open) for (const cell of neighbors[edge]) originalLinks[cell] ^= edge;
  const links = originalLinks.slice();

  /** @param {number} edge */
  function take(edge) {
    available[edge] = 0;
    for (const cell of neighbors[edge]) {
      left[cell]--;
      links[cell] ^= edge;
    }
  }

  /** @param {number} first */
  function collect(first) {
    let top = 1;
    stack[0] = first;
    let gain = 0;
    while (top) {
      const edge = stack[--top];
      if (!available[edge]) continue;
      take(edge);
      for (const cell of neighbors[edge]) {
        if (left[cell] === 1) stack[top++] = links[cell];
        else if (!left[cell]) gain++;
      }
    }
    return gain;
  }

  // Find runs of boxes with two unplayed sides. Junctions can join two runs
  // later, so this is only a forecast. A closed loop has no exposed ends.
  /** @param {number} plies */
  function chainMargin(plies) {
    chains.length = 0;
    visited.fill(0);
    for (let i = 0; i < left.length; i++) {
      if (left[i] !== 2 || visited[i]) continue;
      let loop = true;
      let length = 0;
      let top = 1;
      stack[0] = i;
      visited[i] = 1;
      while (top) {
        const cell = stack[--top];
        length++;
        for (const edge of sides[cell]) {
          if (!available[edge]) continue;
          const pair = neighbors[edge];
          const other = pair[0] === cell ? pair[1] : pair[0];
          if (other === undefined || left[other] !== 2) loop = false;
          else if (!visited[other]) {
            visited[other] = 1;
            stack[top++] = other;
          }
        }
      }
      chains.push(loop ? -length : length);
    }
    chains.sort((a, b) => Math.abs(a) - Math.abs(b));
    // Short chains are usually opened first. Work backwards: the receiver
    // can take a whole run, or leave two (four in a loop) to keep control.
    let margin = 0;
    for (let i = chains.length - 1; i >= 0; i--) {
      const n = Math.abs(chains[i]);
      const all = -n - margin;
      margin = n < 3 ? all : Math.min(all, -n + (chains[i] < 0 ? 8 : 4) + margin);
    }
    return plies % 2 ? -margin : margin;
  }

  const order = count === 2 ? safe.slice() : open.slice();
  /** @param {number} first */
  function simulate(first) {
    available.set(initial);
    left.set(free);
    links.set(originalLinks);
    let plies = 0;
    if (safe.length) {
      take(first);
      plies++;
      for (const edge of order) {
        if (edge === first) continue;
        const pair = neighbors[edge];
        if (left[pair[0]] < 3 || (pair.length === 2 && left[pair[1]] < 3)) continue;
        take(edge);
        plies++;
      }
    }
    if (count === 2) return safe.length ? chainMargin(plies) : -collect(first);

    // Several rivals can open different chains. Play each sampled board
    // through to completion, tracking who gets every run of forced captures.
    totals.set(points);
    let seat = (turn - 1 + plies) % count;
    for (let i = safe.length ? 0 : -1; i < order.length; i++) {
      const edge = i === -1 ? first : order[i];
      if (!available[edge]) continue;
      seat = (seat + 1) % count;
      totals[seat] += collect(edge);
    }
    let rival = 0;
    for (let i = 0; i < count; i++) if (i !== turn - 1) rival = Math.max(rival, totals[i]);
    return 2 * totals[turn - 1] - rival;
  }

  const scores = new Int32Array(edges.length);
  const trials = count > 2 ? Math.max(8, Math.min(96, Math.floor(520 / options.length)))
    : safe.length ? Math.max(6, Math.min(32, Math.floor(240 / options.length))) : 1;
  for (let trial = 0; trial < trials; trial++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(random() * (i + 1)));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const first of options) scores[first] += simulate(first);
  }
  const best = Math.max(...options.map(edge => scores[edge]));
  return pick(options.filter(edge => scores[edge] === best), random);
}
