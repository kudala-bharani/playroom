// Wild Lines. The three shared cards are drawn on demand. There is no
// hidden hand or future deck, and a device can pass between turns directly.
/**
 * @typedef {1 | 2} LinesSeat
 * @typedef {{
 *   game:'lines', starter:LinesSeat, turn:LinesSeat, winner:0|LinesSeat,
 *   draw:boolean, tiles:number[], cards:number[], owners:number[], moves:number[],
 *   wild:boolean[], line:number[], last:number
 * }} LinesPublic
 * @typedef {LinesPublic & {deal:number[], draws:number[]}} LinesState
 * @typedef {Readonly<LinesState>} LinesPosition
 * @typedef {Readonly<LinesPublic>} LinesView
 */

export const LINE_CARDS = Object.freeze(['Sun', 'Moon', 'Cloud', 'Leaf', 'Cherries', 'Flower']);
export const LINE_SIDE = 6;
export const WILD_OFFSET = LINE_SIDE * LINE_SIDE;
const SUITS = [0, 1, 2, 3, 4, 5];

// Every straight run of four is indexed by its member tiles, so wrapping
// across a row boundary cannot complete a line, even on a diagonal.
function buildRuns() {
  /** @type {number[][][]} */
  const runs = Array.from({ length: WILD_OFFSET }, () => []);
  for (const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]) {
    for (let row = 0; row < LINE_SIDE; row++) {
      for (let col = 0; col < LINE_SIDE; col++) {
        if (row+dy*3 >= LINE_SIDE || col+dx*3 < 0 || col+dx*3 >= LINE_SIDE) continue;
        const line = Array.from({length:4}, (_,i) => (row+i*dy)*LINE_SIDE + col+i*dx);
        for (const cell of line) runs[cell].push(line);
      }
    }
  }
  return runs;
}
const RUNS = buildRuns();

/** @param {number} count @param {() => number} random */
function index(count, random) {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Invalid random sample');
  return Math.floor(count * value);
}

/** @param {() => number} random */
function shuffled(random) {
  const values = SUITS.slice();
  for (let i = values.length - 1; i > 0; i--) {
    const j = index(i+1,random);
    [values[i],values[j]] = [values[j],values[i]];
  }
  return values;
}

/** @param {LinesSeat} starter @param {number[]} tiles @param {number[]} deal @returns {LinesState} */
function initial(starter, tiles, deal) {
  return {
    game:'lines', starter, turn:starter, winner:0, draw:false, tiles, deal, draws:[],
    cards:deal.slice(), owners:Array(WILD_OFFSET).fill(0), moves:[], wild:[true,true], line:[], last:-1,
  };
}

/** @param {LinesPublic} fields */
function freezePublic(fields) {
  for (const array of [fields.cards,fields.moves,fields.line,fields.owners,fields.tiles,fields.wild]) {
    Object.freeze(array);
  }
}

/** @param {LinesState} state @returns {LinesPosition} */
function freeze(state) {
  freezePublic(state);
  Object.freeze(state.deal);
  Object.freeze(state.draws);
  return Object.freeze(state);
}

/**
 * Shuffle rows, columns and suit names of a Latin square. Every row and
 * column offers exactly one tile of each type. A rematch is always fresh.
 * @param {LinesSeat} [starter] @param {LinesView|null} [previous]
 * @param {() => number} [random] @returns {LinesPosition}
 */
export function createLines(starter = 1, previous = null, random = Math.random) {
  if (starter !== 1 && starter !== 2) throw new RangeError('Invalid starting player');
  const rows = shuffled(random), cols = shuffled(random), suits = shuffled(random);
  const tiles = rows.flatMap(row => cols.map(col => suits[(row+col)%LINE_SIDE]));
  if (previous && tiles.every((tile,i) => tile === previous.tiles[i])) {
    tiles.push(...tiles.splice(0,LINE_SIDE));
  }
  return freeze(initial(starter, tiles, shuffled(random).slice(0,3)));
}

/** @param {LinesPosition} position @returns {LinesPublic} */
function fields(position) {
  const { game, starter, turn, winner, draw, tiles, cards, owners, moves, wild, line, last } = position;
  return { game, starter, turn, winner, draw, last, tiles:tiles.slice(), cards:cards.slice(),
    owners:owners.slice(), moves:moves.slice(), wild:wild.slice(), line:line.slice() };
}

/** @param {LinesPosition} position @returns {LinesView} */
export function linesView(position) {
  const view = fields(position);
  freezePublic(view);
  return Object.freeze(view);
}

// Ordinary moves are row-major tile IDs. A second range explicitly spends
// the Wild. Never silently use up a Wild on an accidental off-card tap.
/** @param {LinesView} view @param {number} cell @param {boolean} [wild] @returns {number|null} */
export function linesMove(view, cell, wild = false) {
  if (view.winner || view.draw || !Number.isInteger(cell) ||
      cell < 0 || cell >= WILD_OFFSET || view.owners[cell]) return null;
  const covered = view.cards.includes(view.tiles[cell]);
  if (wild) return !covered && view.wild[view.turn-1] ? WILD_OFFSET+cell : null;
  return covered ? cell : null;
}

/** @param {LinesView} view @returns {number[]} */
export function legalLines(view) {
  const moves = [];
  for (let cell = 0; cell < WILD_OFFSET; cell++) {
    const move = linesMove(view,cell) ?? linesMove(view,cell,true);
    if (move !== null) moves.push(move);
  }
  return moves;
}

/**
 * Replace only the selected card. Prefer a new suit. If the only open
 * suits are already on the table, keep that card or retire its empty slot.
 * @param {LinesView} state @param {number} move
 */
function replacements(state, move) {
  if (move >= WILD_OFFSET) return [-1];
  const open = new Set();
  for (let i = 0; i < WILD_OFFSET; i++) {
    if (i !== move && !state.owners[i]) open.add(state.tiles[i]);
  }
  const choices = SUITS.filter(id => open.has(id) && !state.cards.includes(id));
  if (choices.length) return choices;
  return [open.has(state.tiles[move]) ? state.tiles[move] : -1];
}

/** @param {LinesView} state @param {number} move */
function validMove(state, move) {
  return Number.isInteger(move) && move >= 0 && move < 2*WILD_OFFSET &&
    linesMove(state,move%WILD_OFFSET,move >= WILD_OFFSET) === move;
}

/** @param {LinesPublic} state @param {number} move @param {number} next */
function apply(state, move, next) {
  const cell = move % WILD_OFFSET;
  const { turn, owners, cards } = state;
  if (move >= WILD_OFFSET) state.wild[turn-1] = false;
  else {
    const slot = cards.indexOf(state.tiles[cell]);
    if (next === -1) cards.splice(slot,1);
    else cards[slot] = next;
  }
  state.moves.push(move);
  state.last = cell;
  owners[cell] = turn;
  const win = RUNS[cell].find(line => line.every(index => owners[index] === turn));
  if (win) {
    state.line = win.slice();
    state.winner = turn;
  } else if (state.moves.length === WILD_OFFSET) state.draw = true;
  else state.turn = turn === 1 ? 2 : 1;
}

/**
 * @param {LinesPosition} position @param {number} move
 * @param {() => number} [random] @returns {LinesPosition|null}
 */
export function stepLines(position, move, random = Math.random) {
  if (!position || position.game !== 'lines' || !validMove(position,move)) return null;
  const options = replacements(position,move);
  const draw = options.length > 1 ? options[index(options.length,random)] : options[0];
  const state = { ...fields(position), deal:position.deal.slice(), draws:[...position.draws,draw] };
  apply(state,move,draw);
  return freeze(state);
}

/** @param {number[]} tiles */
function validTiles(tiles) {
  if (!Array.isArray(tiles) || tiles.length !== WILD_OFFSET) return false;
  for (const i of SUITS) {
    const row = new Set(), col = new Set();
    for (const j of SUITS) {
      const a = tiles[i*LINE_SIDE+j], b = tiles[j*LINE_SIDE+i];
      if (!SUITS.includes(a) || row.has(a) || col.has(b)) return false;
      row.add(a);
      col.add(b);
    }
  }
  return true;
}

/**
 * Rebuild the public board from the initial layout, moves and prior draws.
 * A saved draw must have actually been possible at that point in the game.
 * @param {unknown} raw @returns {LinesPosition|null}
 */
export function restoreLines(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const saved = /** @type {LinesPosition} */ (raw);
  const { starter, deal, draws, moves, tiles } = saved;
  if (saved.game !== 'lines' || (starter !== 1 && starter !== 2) || !validTiles(tiles) ||
      !Array.isArray(deal) || deal.length !== 3 || new Set(deal).size !== 3 ||
      ![...deal].every(id => SUITS.includes(id)) ||
      !Array.isArray(moves) || moves.length > WILD_OFFSET ||
      !Array.isArray(draws) || draws.length !== moves.length) return null;
  const state = initial(starter,tiles.slice(),deal.slice());
  for (const [i,move] of moves.entries()) {
    const replacement = draws[i];
    if (!validMove(state,move) || !replacements(state,move).includes(replacement)) return null;
    apply(state,move,replacement);
    state.draws.push(replacement);
  }
  if (saved.winner !== state.winner || saved.draw !== state.draw ||
      saved.last !== state.last || saved.turn !== state.turn) return null;
  for (const key of /** @type {const} */ (['owners','cards','line','wild'])) {
    const array = saved[key];
    if (!Array.isArray(array) || array.length !== state[key].length ||
        state[key].some((item,i) => item !== array[i])) return null;
  }
  return freeze(state);
}

/**
 * Value open lines through a cell and discount spending the one Wild. A
 * completed line always takes priority, then blocking an immediate defeat.
 * @param {LinesView} state @param {number} move
 */
function strength(state, move) {
  let score = move >= WILD_OFFSET ? -34 : 0;
  for (const run of RUNS[move%WILD_OFFSET]) {
    let own = 0, foe = 0;
    for (const cell of run) {
      if (state.owners[cell] === state.turn) own++;
      else if (state.owners[cell]) foe++;
    }
    if (own === 3) return 1000000;
    if (!foe) score += [2,8,42][own];
    if (!own && foe) score += [0,7,35,1200][foe];
  }
  return score;
}

/**
 * Hard considers the opponent's strongest reply separately for every
 * possible replacement. Forks benefit even if the opponent blocks one end.
 * @param {LinesView} view @param {number} move
 */
function counterplay(view, move) {
  const draws = replacements(view,move);
  let total = 0;
  for (const draw of draws) {
    const child = { ...view, cards:view.cards.slice(), moves:view.moves.slice(),
      owners:view.owners.slice(), wild:view.wild.slice() };
    apply(child,move,draw);
    let worst = 0;
    const attacks = new Set();
    for (const reply of legalLines(child)) {
      const value = strength(child,reply);
      if (value >= 1000000) { worst = 50000; break; }
      if (value > 800) attacks.add(reply%WILD_OFFSET);
      worst = Math.max(worst, value > 800 ? value-1200 : value);
    }
    total += (attacks.size >= 2 ? 1400 : attacks.size === 1 ? 90 : 0) - worst;
  }
  return total / draws.length;
}

/**
 * @param {LinesView} position @param {'easy'|'medium'|'hard'} [difficulty]
 * @param {() => number} [random] @returns {number|null}
 */
export function chooseLines(position, difficulty = 'medium', random = Math.random) {
  const moves = legalLines(position);
  if (!moves.length) return null;
  if (difficulty === 'easy' && random() < .7) return moves[index(moves.length,random)];
  let best = -Infinity;
  const choices = [];
  for (const move of moves) {
    let score = strength(position,move);
    // Medium tries different openings but never randomizes away an
    // immediate win or block. Hard also values the likely reply.
    if (difficulty === 'medium' && score < 1100) score += random()*46;
    if (difficulty === 'hard' && score < 1000000) score += counterplay(position,move)*.18;
    if (score > best) {
      choices.length = 0;
      best = score;
    }
    if (score === best) choices.push(move);
  }
  return choices[index(choices.length,random)];
}
