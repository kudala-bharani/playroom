/**
 * @typedef {1|2} ChessSeat
 * @typedef {''|'mate'|'stalemate'|'material'|'repetition'|'fifty'} ChessReason
 * @typedef {Readonly<{
 *   game:'chess', starter:ChessSeat, turn:ChessSeat, winner:0|ChessSeat,
 *   draw:boolean, reason:ChessReason, check:boolean, board:string,
 *   moves:string[], san:string[], captured:string, castling:string, ep:number,
 *   halfmove:number, history:string[]
 * }>} ChessPosition
 */

const START = 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR';
const SYMBOLS = 'kqrbnp.PNBRQK';
const FILES = 'abcdefgh';
const RIGHTS = 'KQkq';
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
const KNIGHT_STEPS = [-33, -31, -18, -14, 14, 18, 31, 33];
const STRAIGHT = [-16, -1, 1, 16];
const DIAGONAL = [-17, -15, 15, 17];
const RAYS = STRAIGHT.concat(DIAGONAL);
const EP = 1 << 17;

// The public board is a8..h1. Internally use 16 slots per row, so a
// single bit test (square & 0x88) catches off-board moves in any direction.
/** @param {number} index */
function expand(index) { return index + (index & 56); }
/** @param {number} square */
function compact(square) { return (square >> 4) * 8 + (square & 7); }
/** @param {number} square */
function label(square) { return FILES[square & 7] + (8 - (square >> 4)); }

// A move packs two 7-bit squares, an optional promotion and the en passant
// flag. The search worker shares this representation with the rules engine.
/** @param {number} move */
export function chessFrom(move) { return move & 127; }
/** @param {number} move */
export function chessTo(move) { return (move >> 7) & 127; }
/** @param {number} move */
export function chessPromotion(move) { return (move >> 14) & 7; }
/** @param {number} move */
export function chessUci(move) {
  const promotion = chessPromotion(move);
  return label(chessFrom(move)) + label(chessTo(move)) + (promotion ? SYMBOLS[6 - promotion] : '');
}

// Bits K=1, Q=2, k=4, q=8. Moving a king or moving/capturing a rook on
// its original square permanently removes the corresponding rights.
const KEEP = new Uint8Array(128).fill(15);
KEEP[116] = 12;
KEEP[119] = 14;
KEEP[112] = 13;
KEEP[4] = 3;
KEEP[7] = 11;
KEEP[0] = 7;
const CASTLING = Array.from({ length: 16 }, (_, bits) =>
  [...RIGHTS].filter((_, index) => bits & (1 << index)).join(''));

/** @param {number[]} moves @param {number} from @param {number} to */
function pawnMove(moves, from, to) {
  const move = from | (to << 7);
  if (to < 8 || to >= 112) {
    for (let piece = QUEEN; piece >= KNIGHT; piece--) moves.push(move | (piece << 14));
  } else {
    moves.push(move);
  }
}

/** @param {string} text @param {number} side @param {string} rights @param {number} ep */
function positionKey(text, side, rights, ep) {
  return text + (side > 0 ? 'w' : 'b') + rights + ':' + ep;
}

/** @typedef {{move:number, piece:number, captured:number, rights:number, ep:number, clock:number}} Undo */

// Mutable scratch board. Only the public snapshot functions below cross the
// storage/network boundary. Positive pieces are white, negative pieces black.
export class ChessBoard {
  /** @param {ChessPosition} position */
  constructor(position) {
    this.cells = new Int8Array(128);
    this.side = position.turn === position.starter ? 1 : -1;
    this.ep = position.ep < 0 ? -1 : expand(position.ep);
    this.rights = CASTLING.indexOf(position.castling);
    this.clock = position.halfmove;
    this.whiteKing = -1;
    this.blackKing = -1;
    /** @type {Undo[]} */
    this.stack = [];
    for (let i = 0; i < 64; i++) {
      const square = expand(i);
      const piece = SYMBOLS.indexOf(position.board[i]) - 6;
      this.cells[square] = piece;
      if (piece === KING) this.whiteKing = square;
      if (piece === -KING) this.blackKing = square;
    }
  }

  text() {
    let text = '';
    for (let row = 0; row < 128; row += 16) {
      for (let col = 0; col < 8; col++) text += SYMBOLS[6 + this.cells[row + col]];
    }
    return text;
  }

  /** @param {number} side */
  king(side) { return side > 0 ? this.whiteKing : this.blackKing; }
  inCheck() { return this.attacked(this.king(this.side), -this.side); }
  /** @param {number} move */
  captured(move) { return move & EP ? PAWN : Math.abs(this.cells[chessTo(move)]); }

  /** @param {number} target @param {number} side */
  attacked(target, side) {
    const cells = this.cells;
    const row = target + 16 * side;
    if (cells[row - 1] === side * PAWN || cells[row + 1] === side * PAWN) return true;
    for (const step of KNIGHT_STEPS) {
      if (cells[target + step] === side * KNIGHT) return true;
    }
    for (let direction = 0; direction < 8; direction++) {
      const step = RAYS[direction];
      let square = target + step;
      if (cells[square] === side * KING) return true;
      while (!(square & 0x88)) {
        const piece = cells[square];
        if (piece) {
          if (piece === side * QUEEN || piece === side * (direction < 4 ? ROOK : BISHOP)) return true;
          break;
        }
        square += step;
      }
    }
    return false;
  }

  /** @param {number[]} moves @param {number} from */
  castles(moves, from) {
    const { side, cells, rights } = this;
    const mask = side > 0 ? 1 : 4;
    if (!(rights & (3 * mask)) || from !== (side > 0 ? 116 : 4) || this.inCheck()) return;
    // Check the transit square here. push() checks the final position with
    // both pieces on their destination squares.
    if ((rights & mask) && cells[from + 3] === side * ROOK &&
        !cells[from + 1] && !cells[from + 2] && !this.attacked(from + 1, -side)) {
      moves.push(from | ((from + 2) << 7));
    }
    if ((rights & (2 * mask)) && cells[from - 4] === side * ROOK &&
        !cells[from - 1] && !cells[from - 2] && !cells[from - 3] && !this.attacked(from - 1, -side)) {
      moves.push(from | ((from - 2) << 7));
    }
  }

  // Candidates become legal only after push checks the moving king.
  // Tactical generation keeps every promotion, including quiet ones.
  pseudo(tactical = false) {
    const { cells, side } = this;
    /** @type {number[]} */
    const moves = [];
    for (let from = 0; from < 120; from++) {
      if (from & 8) { from += 7; continue; }
      const piece = cells[from] * side;
      if (piece <= 0) continue;
      if (piece === PAWN) {
        const forward = from - 16 * side;
        if (!(forward & 0x88) && !cells[forward]) {
          if (!tactical || forward < 8 || forward >= 112) pawnMove(moves, from, forward);
          const double = forward - 16 * side;
          if (!tactical && (from >> 4) === (side > 0 ? 6 : 1) && !cells[double]) {
            moves.push(from | (double << 7));
          }
        }
        for (let to = forward - 1; to <= forward + 1; to += 2) {
          if (to & 0x88) continue;
          if (cells[to] * side < 0 && cells[to] !== -side * KING) pawnMove(moves, from, to);
          else if (to === this.ep && !cells[to] && cells[to + side * 16] === -side * PAWN) {
            moves.push(from | (to << 7) | EP);
          }
        }
        continue;
      }
      const steps = piece === KNIGHT ? KNIGHT_STEPS : piece === BISHOP ? DIAGONAL :
        piece === ROOK ? STRAIGHT : RAYS;
      const slides = piece !== KING && piece !== KNIGHT;
      for (const step of steps) {
        for (let to = from + step; !(to & 0x88); to += step) {
          const target = cells[to] * side;
          if (target > 0 || target === -KING) break;
          if (!tactical || target) moves.push(from | (to << 7));
          if (target || !slides) break;
        }
      }
      if (!tactical && piece === KING) this.castles(moves, from);
    }
    return moves;
  }

  /** Apply a generated candidate, undoing it on self-check. @param {number} move */
  push(move) {
    const from = chessFrom(move), to = chessTo(move);
    const { cells, side, rights, ep, clock } = this;
    const piece = cells[from], captured = cells[to];
    this.stack.push({ move, piece, captured, rights, ep, clock });
    cells[from] = 0;
    cells[to] = chessPromotion(move) * side || piece;
    if (move & EP) cells[to + side * 16] = 0;
    if (piece === side * KING) {
      if (side > 0) this.whiteKing = to;
      else this.blackKing = to;
      if (Math.abs(to - from) === 2) {
        cells[to > from ? from + 3 : from - 4] = 0;
        cells[(from + to) / 2] = side * ROOK;
      }
    }
    this.rights &= KEEP[from] & KEEP[to];
    this.ep = piece === side * PAWN && Math.abs(to - from) === 32 ? (from + to) / 2 : -1;
    this.clock = piece === side * PAWN || captured ? 0 : clock + 1;
    this.side = -side;
    if (this.attacked(this.king(side), -side)) {
      this.pop();
      return false;
    }
    return true;
  }

  pop() {
    const previous = this.stack.pop();
    if (!previous) throw new Error('No move to undo');
    const { move, piece, captured, rights, ep, clock } = previous;
    const from = chessFrom(move), to = chessTo(move);
    const side = -this.side;
    this.side = side;
    this.rights = rights;
    this.ep = ep;
    this.clock = clock;
    this.cells[from] = piece;
    this.cells[to] = captured;
    if (move & EP) this.cells[to + side * 16] = -side * PAWN;
    if (piece === side * KING) {
      if (side > 0) this.whiteKing = from;
      else this.blackKing = from;
      if (Math.abs(to - from) === 2) {
        this.cells[to > from ? from + 3 : from - 4] = side * ROOK;
        this.cells[(from + to) / 2] = 0;
      }
    }
  }

  legal() {
    const result = [];
    for (const move of this.pseudo()) {
      if (!this.push(move)) continue;
      this.pop();
      result.push(move);
    }
    return result;
  }

  // Only an en passant square that changes the legal move set distinguishes
  // repetitions. A pawn pinned to its king cannot exercise this right.
  effectiveEp() {
    if (this.ep < 0) return -1;
    const base = this.ep + 16 * this.side;
    for (let from = base - 1; from <= base + 1; from += 2) {
      if (this.cells[from] === this.side * PAWN && this.push(from | (this.ep << 7) | EP)) {
        this.pop();
        return compact(this.ep);
      }
    }
    return -1;
  }

  key() { return positionKey(this.text(), this.side, CASTLING[this.rights], this.effectiveEp()); }

  insufficient() {
    let knights = 0, bishopColor = -1;
    for (let square = 0; square < 120; square++) {
      const piece = Math.abs(this.cells[square]);
      if (!piece || piece === KING) continue;
      if (piece === KNIGHT) {
        if (++knights > 1 || bishopColor !== -1) return false;
      } else if (piece === BISHOP) {
        const color = (square ^ (square >> 4)) & 1;
        if (knights || (bishopColor !== -1 && bishopColor !== color)) return false;
        bishopColor = color;
      } else return false;
    }
    return true;
  }
}

/**
 * Disambiguate identical pieces using only legal alternatives. A pinned
 * piece that cannot move to the same square does not affect notation.
 * @param {ChessBoard} board @param {number[]} legal @param {number} move
 */
function notation(board, legal, move) {
  const from = chessFrom(move), to = chessTo(move);
  const piece = Math.abs(board.cells[from]);
  const capture = board.captured(move);
  if (piece === KING && Math.abs(to - from) === 2) return to > from ? 'O-O' : 'O-O-O';
  let text = '';
  if (piece === PAWN) {
    if (capture) text += FILES[from & 7];
  } else {
    text += SYMBOLS[6 + piece];
    let conflict = false, sameFile = false, sameRank = false;
    for (const candidate of legal) {
      const other = chessFrom(candidate);
      if (other === from || chessTo(candidate) !== to || board.cells[other] !== board.cells[from]) continue;
      conflict = true;
      if ((from & 7) === (other & 7)) sameFile = true;
      if ((from >> 4) === (other >> 4)) sameRank = true;
    }
    if (conflict) text += !sameFile ? FILES[from & 7] : !sameRank ? 8 - (from >> 4) : label(from);
  }
  if (capture) text += 'x';
  text += label(to);
  if (chessPromotion(move)) text += '=' + SYMBOLS[6 + chessPromotion(move)];
  return text;
}

/** @param {ChessPosition} position */
function freezePosition(position) {
  Object.freeze(position.moves);
  Object.freeze(position.san);
  Object.freeze(position.history);
  return Object.freeze(position);
}

/** @param {ChessSeat} [starter] @returns {ChessPosition} */
export function createChess(starter = 1) {
  if (starter !== 1 && starter !== 2) throw new RangeError('Invalid starting seat');
  return freezePosition({
    game: 'chess', starter, turn: starter, winner: 0, draw: false, reason: '', check: false,
    board: START, moves: [], san: [], captured: '', castling: RIGHTS, ep: -1, halfmove: 0,
    history: [positionKey(START, 1, RIGHTS, -1)],
  });
}

/** @param {ChessPosition} position @returns {string[]} */
export function legalChess(position) {
  if (position.winner || position.draw) return [];
  return new ChessBoard(position).legal().map(chessUci);
}

/** @param {ChessPosition} position @param {string} move @returns {ChessPosition|null} */
export function stepChess(position, move) {
  if (position.winner || position.draw || typeof move !== 'string' ||
      !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) return null;
  const board = new ChessBoard(position);
  const legal = board.legal();
  const selected = legal.find(candidate => chessUci(candidate) === move);
  if (selected === undefined) return null;
  // Record the actual piece, including promoted pieces. En passant takes
  // a pawn beside the destination instead of a piece on the target square.
  const taken = selected & EP ? (board.side > 0 ? 'p' : 'P') : position.board[compact(chessTo(selected))];
  let san = notation(board, legal, selected);
  board.push(selected);
  const check = board.inCheck();
  const replies = board.legal();
  if (check) san += replies.length ? '+' : '#';
  const text = board.text();
  const castling = CASTLING[board.rights];
  const ep = replies.some(reply => reply & EP) ? compact(board.ep) : -1;
  const key = positionKey(text, board.side, castling, ep);
  const history = board.clock ? position.history.concat(key) : [key];
  /** @type {ChessReason} */
  let reason = '';
  if (!replies.length) reason = check ? 'mate' : 'stalemate';
  else if (board.insufficient()) reason = 'material';
  else if (history.filter(item => item === key).length >= 3) reason = 'repetition';
  else if (board.clock >= 100) reason = 'fifty';
  return freezePosition({
    game: 'chess', starter: position.starter, turn: position.turn === 1 ? 2 : 1,
    winner: reason === 'mate' ? position.turn : 0,
    draw: reason !== '' && reason !== 'mate', reason, check, board: text,
    moves: position.moves.concat(move), san: position.san.concat(san),
    captured: taken === '.' ? position.captured : position.captured + taken,
    castling, ep, halfmove: board.clock, history,
  });
}

/** @param {ChessPosition} position */
export function chessFen(position) {
  const ranks = [];
  for (let i = 0; i < 64; i += 8) {
    ranks.push(position.board.slice(i, i + 8).replace(/\.+/g, empties => String(empties.length)));
  }
  return [
    ranks.join('/'), position.turn === position.starter ? 'w' : 'b', position.castling || '-',
    position.ep < 0 ? '-' : label(expand(position.ep)), position.halfmove,
    1 + Math.floor(position.moves.length / 2),
  ].join(' ');
}

/**
 * Rebuild from the legal move sequence. Saved board text, clocks, and
 * outcomes are never authoritative. Accept compact move-only saves too.
 * @param {unknown} value @returns {ChessPosition|null}
 */
export function restoreChess(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const saved = /** @type {ChessPosition} */ (value);
  if (saved.game !== 'chess' || (saved.starter !== 1 && saved.starter !== 2) ||
      !Array.isArray(saved.moves)) return null;
  let state = createChess(saved.starter);
  for (const move of saved.moves) {
    const next = stepChess(state, move);
    if (!next) return null;
    state = next;
  }
  for (const key of /** @type {Array<keyof ChessPosition>} */ (Object.keys(state))) {
    if (!(key in saved)) continue;
    const actual = state[key];
    const input = saved[key];
    if (Array.isArray(actual)) {
      if (!Array.isArray(input) || input.length !== actual.length ||
          actual.some((item, index) => input[index] !== item)) return null;
    } else if (actual !== input) return null;
  }
  return state;
}
