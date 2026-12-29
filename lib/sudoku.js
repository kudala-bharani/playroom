// Cells are numbered 0–80 in reading order. Seats and digits start at one.
// Only sudokuView crosses the room boundary. The answer and the attempted
// digits belong to the local solo game or to the authoritative room state.
/**
 * @typedef {'easy' | 'medium' | 'hard'} SudokuLevel
 * @typedef {1 | 2} Seat
 * @typedef {{
 *   game:'sudoku', starter:Seat, turn:Seat, level:SudokuLevel, solo:boolean,
 *   givens:number[], board:number[], owners:number[], points:[number,number],
 *   mistakes:[number,number], winner:0|Seat, draw:boolean, last:number, wrong:boolean
 * }} PublicFields
 * @typedef {PublicFields & {solution:number[], moves:number[]}} SudokuState
 * @typedef {Readonly<SudokuState>} SudokuPosition
 * @typedef {Readonly<PublicFields & {attempts:number, bonus:number}>} SudokuView
 * @typedef {{index:number,digit:number,reason:string}} SudokuHint
 * @typedef {{from:number,to:number,digit:number,outside:number[],targets:number[]}} Lock
 */

const DIGITS = [1,2,3,4,5,6,7,8,9];
const CELLS = Array.from({ length: 81 }, (_, i) => i);
const ALL = 0b1111111110;

// Rows 0–8, columns 9–17, boxes 18–26.
const GROUPS = CELLS.map(i => [Math.floor(i/9), 9+i%9, 18+3*Math.floor(i/27)+Math.floor(i%9/3)]);
const UNITS = Array.from({ length: 27 }, (_, u) => CELLS.filter(i => GROUPS[i].includes(u)));
const PEERS = GROUPS.map(groups => [...new Set(groups.flatMap(u => UNITS[u]))]);
const INTERSECTIONS = UNITS.flatMap((first, from) => UNITS.flatMap((second, to) => {
  const shared = first.filter(i => second.includes(i));
  if (shared.length !== 3) return [];
  return [{ from, to, shared, outside: first.filter(i => !shared.includes(i)), targets: second.filter(i => !shared.includes(i)) }];
}));

/** @param {readonly number[]} board @param {number} index */
export function candidates(board, index) {
  if (!Array.isArray(board) || board.length !== 81 || !Number.isInteger(index) ||
      index < 0 || index >= 81 || board[index] !== 0) return [];
  let mask = ALL;
  for (const i of PEERS[index]) mask &= ~(1 << board[i]);
  return DIGITS.filter(d => mask & (1 << d));
}

/** @param {number[]} board */
function pencilMarks(board) {
  const used = Array(27).fill(0);
  for (const i of CELLS) {
    const digit = board[i];
    if (!Number.isInteger(digit) || digit < 0 || digit > 9) return null;
    if (!digit) continue;
    for (const u of GROUPS[i]) {
      if (used[u] & (1 << digit)) return null;
      used[u] |= 1 << digit;
    }
  }
  return GROUPS.map(([r,c,b], i) => board[i] ? 0 : ALL & ~(used[r] | used[c] | used[b]));
}

/** @param {number} bits */
function firstDigit(bits) {
  return 31 - Math.clz32(bits & -bits);
}

/** @param {number[]} marks @param {number[]} cells */
function union(marks, cells) {
  let bits = 0;
  for (const i of cells) bits |= marks[i];
  return bits;
}

// When every possible location for a digit in a box lies on the same line,
// remove that digit on the rest of the line. The converse works as well.
// Each successful pass removes a possibility, so the loop is finite.
/** @param {number[]} marks @returns {Lock|null} */
function eliminate(marks) {
  for (const { from, to, shared, outside, targets } of INTERSECTIONS) {
    const removed = union(marks, shared) & ~union(marks, outside) & union(marks, targets);
    if (!removed) continue;
    const digit = firstDigit(removed);
    for (const i of targets) marks[i] &= ~(1 << digit);
    return { from, to, digit, outside, targets };
  }
  return null;
}

/** @param {number[]} marks @param {Lock[]} [trace] */
function deduction(marks, trace) {
  /** @type {Lock|null} */
  let lock = null;
  do {
    // Naked single. This cell has just one candidate.
    for (const index of CELLS) {
      const bits = marks[index];
      if (bits && !(bits & (bits-1))) return { index, digit: firstDigit(bits), unit: -1, lock };
    }
    // Hidden single. A digit has just one possible cell within a unit.
    for (let unit = 0; unit < UNITS.length; unit++) {
      let seen = 0, repeated = 0;
      for (const i of UNITS[unit]) {
        repeated |= seen & marks[i];
        seen |= marks[i];
      }
      const single = seen & ~repeated;
      if (!single) continue;
      const digit = firstDigit(single);
      const index = UNITS[unit].find(i => marks[i] & (1 << digit));
      if (index !== undefined) return { index, digit, unit, lock };
    }
    lock = eliminate(marks);
    if (lock && trace) trace.push(lock);
  } while (lock);
  return null;
}

// A sequence of forced digits reaching a valid full board also establishes
// uniqueness. Stop if the puzzle requires guessing or has a contradiction.
/** @param {number[]} givens @param {SudokuLevel} level */
function solve(givens, level) {
  const marks = pencilMarks(givens);
  if (!marks || !givens.includes(0)) return null;
  const solution = givens.slice();
  /** @type {SudokuLevel} */
  let grade = 'easy';
  while (solution.includes(0)) {
    const move = deduction(marks);
    if (!move) return null;
    const { index, digit, unit, lock } = move;
    if (lock) grade = 'hard';
    else if (grade === 'easy' && unit >= 0) grade = 'medium';
    solution[index] = digit;
    marks[index] = 0;
    for (const i of PEERS[index]) marks[i] &= ~(1 << digit);
  }
  return grade === level ? solution : null;
}

/** @param {number} u */
function unitName(u) {
  return ['row', 'column', 'box'][Math.floor(u/9)] + ' ' + (1+u%9);
}

// Work backward from the decisive candidate, keeping only the eliminations
// that enabled this placement. Some hard hints depend on two linked steps.
/** @param {number[]} marks @param {Lock[]} trace
 * @param {{index:number,digit:number,unit:number}} move */
function explainLocks(marks, trace, { index, digit, unit }) {
  if (!trace.length) return '';
  const needed = Array(81).fill(0);
  if (unit < 0) needed[index] = marks[index] & ~(1 << digit);
  else for (const i of UNITS[unit]) if (i !== index) needed[i] = marks[i] & (1 << digit);
  /** @type {Lock[]} */
  const steps = [];
  for (const lock of trace.reverse()) {
    const bit = 1 << lock.digit;
    if (!lock.targets.some(i => needed[i] & bit)) continue;
    for (const i of lock.targets) needed[i] &= ~bit;
    for (const i of lock.outside) needed[i] |= marks[i] & bit;
    steps.unshift(lock);
  }
  const [a,b] = steps;
  if (steps.length === 2 && a.from === b.from && a.to === b.to) {
    return `In ${unitName(a.from)}, both ${a.digit} and ${b.digit} go in ${unitName(a.to)}. `;
  }
  return steps.map(l => `In ${unitName(l.from)}, ${l.digit} goes in ${unitName(l.to)}. `).join('');
}

/** @param {SudokuPosition} position @returns {SudokuHint|null} */
export function sudokuHint(position) {
  if (!position.solo || position.winner || position.draw) return null;
  const marks = pencilMarks(position.board);
  /** @type {Lock[]} */
  const trace = [];
  const next = marks && deduction(marks.slice(), trace);
  if (!marks || !next) return null;
  const { index, digit, unit } = next;
  const lead = explainLocks(marks, trace, next);
  const reason = unit === -1 ? `Only ${digit} fits here.` : `Only this cell can be ${digit} in ${unitName(unit)}.`;
  return { index, digit, reason: lead + reason };
}

/** @param {number} size @param {() => number} random */
function pick(size, random) {
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new RangeError('Invalid random sample');
  return Math.floor(sample * size);
}

/** @param {number[]} values @param {() => number} random */
function shuffle(values, random) {
  for (let i = values.length-1; i > 0; i--) {
    const j = pick(i+1, random);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

// Shuffle within bands or stacks, optionally swap the outer two and mirror
// the opposite side so each puzzle retains its rotational clue pattern.
/** @param {() => number} random */
function axis(random) {
  const offset = pick(2, random) * 6;
  const first = shuffle([offset, offset+1, offset+2], random);
  const middle = pick(2, random) ? [3,4,5] : [5,4,3];
  return [...first, ...middle, ...first.slice().reverse().map(i => 8-i)];
}

/** @param {SudokuLevel} level @param {Seat} starter @param {boolean} solo */
function validOptions(level, starter, solo) {
  return (level === 'easy' || level === 'medium' || level === 'hard') &&
    typeof solo === 'boolean' && (starter === 1 || (!solo && starter === 2));
}

/** @param {SudokuLevel} level @param {Seat} starter @param {boolean} solo
 * @param {number[]} givens @param {number[]} solution @returns {SudokuState} */
function initial(level, starter, solo, givens, solution) {
  return {
    game: 'sudoku', level, starter, turn: starter, solo, givens, solution,
    board: givens.slice(), owners: Array(81).fill(0), points: [0,0], mistakes: [0,0],
    winner: 0, draw: false, last: -1, wrong: false, moves: [],
  };
}

/** @param {PublicFields} state */
function freezePublic(state) {
  Object.freeze(state.givens);
  Object.freeze(state.board);
  Object.freeze(state.owners);
  Object.freeze(state.points);
  Object.freeze(state.mistakes);
}

/** @param {SudokuState} state @returns {SudokuPosition} */
function freeze(state) {
  freezePublic(state);
  Object.freeze(state.solution);
  Object.freeze(state.moves);
  return Object.freeze(state);
}

/**
 * @param {SudokuLevel} [level]
 * @param {Seat} [starter]
 * @param {boolean} [solo]
 * @param {() => number} [random]
 * @returns {SudokuPosition}
 */
export function createSudoku(level = 'easy', starter = 1, solo = true, random = Math.random) {
  if (!validOptions(level, starter, solo) || typeof random !== 'function') throw new RangeError('Invalid Sudoku options');
  const bank = PUZZLES[level];
  const template = bank[pick(bank.length, random)];
  const rows = axis(random), cols = axis(random);
  const digits = [0, ...shuffle(DIGITS.slice(), random)];
  const transpose = pick(2, random);
  const givens = CELLS.map(i => {
    const r = rows[Math.floor(i/9)], c = cols[i%9];
    return digits[Number(template[transpose ? c*9+r : r*9+c])];
  });
  const solution = solve(givens, level);
  if (!solution) throw new Error('Invalid Sudoku template');
  return freeze(initial(level, starter, solo, givens, solution));
}

/** @param {PublicFields} state */
function bonus(state) {
  if (state.solo || state.wrong || state.last < 0) return 0;
  return GROUPS[state.last].filter(u => UNITS[u].every(i => state.board[i])).length;
}

// Explicit whitelist for online players, including on retries and conflicts.
/** @param {SudokuPosition} state @returns {PublicFields} */
function publicFields(state) {
  const { level, starter, turn, solo, givens, board, owners, points, mistakes, winner, draw, last, wrong } = state;
  return {
    game: 'sudoku', level, starter, turn, solo, winner, draw, last, wrong,
    givens: givens.slice(), board: board.slice(), owners: owners.slice(),
    points: [...points], mistakes: [...mistakes],
  };
}

/** @param {SudokuPosition} state @returns {SudokuView} */
export function sudokuView(state) {
  const view = publicFields(state);
  freezePublic(view);
  return Object.freeze({ ...view, attempts: state.moves.length, bonus: bonus(view) });
}

// Only mutate an owned draft. A wrong guess leaves the square open and
// uses up the player's turn. A filled square can never be overwritten.
/** @param {SudokuState} state @param {number} move */
function apply(state, move) {
  if (state.winner || state.draw || !Number.isInteger(move) || move < 1 || move > 809) return false;
  const index = Math.floor(move / 10), digit = move % 10;
  if (digit === 0 || state.board[index] !== 0) return false;
  state.moves.push(move);
  state.last = index;
  const seat = state.turn;
  state.wrong = state.solution[index] !== digit;
  if (state.wrong) state.mistakes[seat-1]++;
  else {
    state.board[index] = digit;
    state.owners[index] = seat;
    state.points[seat-1] += 1 + bonus(state);
  }
  if (!state.solo) state.turn = seat === 1 ? 2 : 1;
  if (!state.board.includes(0)) {
    const [a,b] = state.points;
    state.draw = a === b;
    state.winner = state.draw ? 0 : a > b ? 1 : 2;
  }
  return true;
}

/**
 * Encode a move as index * 10 + digit.
 * @param {SudokuPosition} state @param {number} move @returns {SudokuPosition|null}
 */
export function stepSudoku(state, move) {
  const draft = { ...publicFields(state), solution: state.solution.slice(), moves: state.moves.slice() };
  return apply(draft, move) ? freeze(draft) : null;
}

/** @param {unknown} input @param {number[]} expected */
function matches(input, expected) {
  return Array.isArray(input) && input.length === expected.length && expected.every((v,i) => input[i] === v);
}

/**
 * Recompute the answer from the clues, then replay every attempt and compare
 * the reconstructed state. Never trust stored scores, turn or solution.
 * @param {unknown} value @returns {SudokuPosition|null}
 */
export function restoreSudoku(value) {
  if (!value || typeof value !== 'object') return null;
  const saved = /** @type {SudokuPosition} */ (value);
  const { game, level, starter, solo, givens, moves } = saved;
  if (game !== 'sudoku' || !validOptions(level, starter, solo) || !Array.isArray(givens) ||
      givens.length !== 81 || !Array.isArray(moves)) return null;
  const solution = solve(givens, level);
  if (!solution || !matches(saved.solution, solution)) return null;
  const state = initial(level, starter, solo, givens.slice(), solution);
  for (const move of moves) if (!apply(state, move)) return null;
  for (const key of /** @type {const} */ (['board','owners','points','mistakes'])) {
    if (!matches(saved[key], state[key])) return null;
  }
  for (const key of /** @type {const} */ (['winner','draw','last','wrong','turn'])) {
    if (saved[key] !== state[key]) return null;
  }
  return freeze(state);
}

// Original templates generated offline from random completed grids. Opposite
// clues were removed together, retaining only unique puzzles. Tests independently
// re-solve each template and verify the required technique at every level.
const PUZZLES = {
  easy: [
    '003800297200503048000492000760325081010000050540781063000138000130907004687004100',
    '093000040280006000746503891607010528004060900159030704912308476000200089070000230',
    '021008604608304000740609000002790348837000965954063200000106079000402106406900580',
    '243006157096031200080045096908610000300020001000078609410980060007150920829300415',
    '460092050000080001200053498735014802096205170104870935571340006300060000040520017',
    '280600370743900860106000009600150004507408902400073006800000607062001458075006023',
    '000800406430060010086930502004075083213090754850140200301056890070080041608009000',
    '740016320000725009560300078300208490090503060086104003130002086900681000058930014',
    '689047105105890607000501082060000701900736008704000060230905000501084206408610593',
    '074003500030000874851004290706091435040308020213450907028600749465000010007100650',
    '100604039006030074340120600490006710030209080068300042004093021210060300980502007',
    '100060003574109620690800000319208705005070200708906314000003096037604852800090007',
    '508001000000493007374860120950080060621709483080020091039042678800917000000600905',
    '401760500907002640003100082614900058308010906250003417740005100035200804006071205',
    '090140803168327045000006712350060000482000637000030098625900000830672159901053080',
    '800200130052046970041000520206000403038402690504000207083000740025860310079004002',
  ],
  medium: [
    '820030040060009200010405000000564910003000400051398000000906030009200070040050091',
    '004080003396000001785190000000009080870050019050200000000076138500000964600040500',
    '694320000000007602700500030108472000030000010000631804070006009906100000000059461',
    '003080092200007003008205600050360120000149000039052060006403700300800005890070200',
    '000080500060100004050040826401650032680000045520013608736020050200004060005060000',
    '060070020209060700000009810000015003951000462600940000015700000007030605090050030',
    '040072100307000800060080000750008910400715002082600047000050030005000208001260070',
    '700010080006800300900600514200903408009000700807501009378002005002005800050080003',
    '080002009005931008300060200072600080040528070060003590007080006200346700600100020',
    '150006300009003004004018020030769850002000400085342070010690500500100200006200018',
    '902040000700693000600002940000306720200000003086209000063900005000437002000060308',
    '004301095520070060007500000040100600009462500006009010000005900010090042790604100',
    '508902003000000002020003570702035000910804025000210706084300050100000000300407801',
    '007032000398700052100004000075009004010475020900100570000600008680003247000280100',
    '000000040700430090054967130476000300005106900001000657027643810010025003040000000',
    '010206030007053089300004100000000620400902008051000000005300002780620300030705040',
  ],
  hard: [
    '001900287000720001080000000000640000104000605000032000000000030200079000675004900',
    '870000400000207000604000075900480000080030020000025004310000209000503000007000013',
    '140000006030806000060003700003150020000608000090042600009200030000905060800000094',
    '405670000019040006000100040090800060006050800020006010040003000700060130000089407',
    '607020803040000000908100040500060700870000059009050008060008904000000080705090306',
    '000760500000200006081040007060000204000306000903000080500030140100007000009012000',
    '800500400009003000103400700080070003030010080900040060008002304000800500007004009',
    '020009600000500109040600520300070000710000062000080004093002010201008000006300070',
    '003020005000007038040000062079060800400070006008030270750000010230100000800050400',
    '000062000010950070000300905200010840890000056065020007902005000050073090000190000',
    '501600080900500700000090060060059000000803000000740030030020000007005006090006801',
    '010050493800900120000004000000002070900080006040300000000700000056003009483090010',
    '000500900009001078070040025000070090090604010030020000350010040810400500004005000',
    '035098070069000010000005003070080002003060900600020050500400000090000140040970820',
    '037080600600390400005000020000028700200106004006930000090000300004069008002040970',
    '087050300900000240600200000000100062000708000720006000000005003078000004004070950',
  ],
};
