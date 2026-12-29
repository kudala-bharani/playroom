import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ChessBoard, chessFen, chessUci, createChess, legalChess, restoreChess, stepChess,
} from '../lib/chess.js';
import { chooseChess } from '../lib/chessBot.js';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// Positions for isolated rule and search tests. Normal saved games always
// start from the standard board and are reconstructed by restoreChess.
function fixture(fen, starter = 1) {
  const [placement, side, rights, target = '-', clock = '0'] = fen.split(' ');
  const board = placement.replaceAll('/', '').replace(/[1-8]/g, n => '.'.repeat(Number(n)));
  assert.equal(board.length, 64);
  const position = {
    ...createChess(starter), board, turn: side === 'w' ? starter : 3 - starter,
    castling: rights === '-' ? '' : rights, halfmove: Number(clock),
    ep: target === '-' ? -1 : (8 - Number(target[1])) * 8 + 'abcdefgh'.indexOf(target[0]),
  };
  const engine = new ChessBoard(position);
  return { ...position, check: engine.inCheck(), history: [engine.key()] };
}

function play(moves, state = createChess()) {
  for (const move of moves.split(' ')) {
    state = stepChess(state, move);
    assert.ok(state, 'Illegal move ' + move + ' in ' + moves);
  }
  return state;
}

function finished(state, reason) {
  assert.equal(state.reason, reason);
  assert.equal(state.draw, reason !== 'mate');
  assert.equal(state.winner, reason === 'mate' ? 3 - state.turn : 0);
  assert.deepEqual(legalChess(state), []);
  assert.equal(stepChess(state, 'e2e4'), null);
  assert.equal(chooseChess(state, 'hard'), null);
}

test('initial positions, UCI validation, seat rotation and immutable snapshots', () => {
  for (const bad of [0, 3, 1.5, '1', null]) assert.throws(() => createChess(bad), RangeError);
  for (const starter of [1, 2]) {
    const start = createChess(starter);
    assert.equal(chessFen(start), INITIAL);
    assert.equal(start.turn, starter);
    assert.equal(start.check, false);
    assert.equal(start.winner, 0);
    assert.equal(start.reason, '');
    assert.equal(start.history.length, 1);
    const expected = [...'abcdefgh'].flatMap(f => [f + '2' + f + '3', f + '2' + f + '4']);
    expected.push('b1a3', 'b1c3', 'g1f3', 'g1h3');
    assert.deepEqual(legalChess(start).sort(), expected.sort());
    for (const bad of [null, undefined, [], {}, 1, '', 'e4', 'E2E4', 'e2 e4', 'e2e4 ', 'a0a1',
      'e2e4q', 'e2e2', 'e2e5', 'e7e5', 'e1g1', 'a1a3', 'g1g3', 'b1d2', 'O-O']) {
      assert.equal(stepChess(start, bad), null);
    }
    const next = stepChess(start, 'e2e4');
    assert.equal(next.turn, 3 - starter);
    assert.equal(chessFen(next), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    assert.equal(next.ep, -1);
    assert.deepEqual(next.san, ['e4']);
    assert.deepEqual(next.moves, ['e2e4']);
    assert.equal(start.board[52], 'P');
    assert.equal(next.board[52], '.');
    assert.equal(next.board[36], 'P');
    assert.throws(() => { next.board = ''; }, TypeError);
    for (const list of [next.moves, next.san, next.history]) assert.throws(() => list.pop(), TypeError);
  }
});

// Standard move-generation reference positions. Count legal nodes at every
// ply, without stopping for optional draws, and verify exact undo behavior.
const PERFT = [
  [INITIAL, [20, 400, 8902, 197281, 4865609]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    [48, 2039, 97862, 4085603]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
    [6, 264, 9467, 422333]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',
    [44, 1486, 62379, 2103487]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
    [46, 2079, 89890, 3894594]],
];

test('perft matches six reference positions through depth four or five', () => {
  for (const [fen, expected] of PERFT) {
    const state = fixture(fen);
    const engine = new ChessBoard(state);
    const counts = expected.map(() => 0);
    function visit(depth) {
      for (const move of engine.pseudo()) {
        if (!engine.push(move)) continue;
        counts[depth]++;
        if (depth + 1 < counts.length) visit(depth + 1);
        engine.pop();
      }
    }
    visit(0);
    assert.deepEqual(counts, expected, fen);
    assert.deepEqual(engine, new ChessBoard(state));
    assert.deepEqual(engine.legal().map(chessUci), legalChess(state));
    assert.throws(() => engine.pop());
  }
});

test('both colors can deliver mate with either starting seat', () => {
  for (const starter of [1, 2]) {
    const black = play('f2f3 e7e5 g2g4 d8h4', createChess(starter));
    finished(black, 'mate');
    assert.equal(black.check, true);
    assert.equal(black.winner, 3 - starter);
    assert.deepEqual(black.san, ['f3', 'e5', 'g4', 'Qh4#']);
    const white = play('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7', createChess(starter));
    finished(white, 'mate');
    assert.equal(white.winner, starter);
    assert.equal(white.san.at(-1), 'Qxf7#');
    assert.deepEqual(restoreChess(JSON.parse(JSON.stringify(white))), white);
  }
});

test('castling moves both pieces, updates rights for moves and captures, and checks transit', () => {
  const open = fixture('r3k2r/8/8/8/8/8/8/R3K2R w KQkq');
  const right = play('e1g1 e8c8', open);
  assert.deepEqual(right.san, ['O-O', 'O-O-O']);
  assert.equal(chessFen(right), '2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2');
  const left = play('e1c1 e8g8', open);
  assert.deepEqual(left.san, ['O-O-O', 'O-O']);
  assert.equal(chessFen(left), 'r4rk1/8/8/8/8/8/8/2KR3R w - - 2 2');
  assert.equal(play('a1a8', open).castling, 'Kk');
  assert.equal(play('h1h8', open).castling, 'Qq');
  assert.equal(play('h1h2 h8h7 h2h1 h7h8', open).castling, 'Qq');
  assert.equal(play('e1e2 e8e7 e2e1 e7e8', open).castling, '');
  for (const row of ['4r2k', '4kr2', '4k1r1']) {
    assert.equal(stepChess(fixture(row + '/8/8/8/8/8/8/4K2R w K'), 'e1g1'), null);
  }
  assert.equal(stepChess(fixture('4k3/8/8/8/8/8/8/4K3 w K'), 'e1g1'), null);
  assert.equal(stepChess(fixture('4k3/8/8/8/8/8/8/RN2K3 w Q'), 'e1c1'), null);
  assert.ok(stepChess(fixture('1r2k3/8/8/8/8/8/8/R3K3 w Q'), 'e1c1'));
  const checking = play('e1g1', fixture('5k2/8/8/8/8/8/8/4K2R w K'));
  assert.deepEqual(checking.san, ['O-O+']);
});

test('en passant is available for one move and respects discovered checks and pins', () => {
  const white = play('e2e4 a7a6 e4e5 d7d5');
  assert.equal(white.ep, 19);
  assert.match(chessFen(white), / w KQkq d6 0 3$/);
  const taken = play('e5d6', white);
  assert.equal(taken.san.at(-1), 'exd6');
  assert.equal(taken.board[19], 'P');
  assert.equal(taken.board[27], '.');
  assert.equal(taken.ep, -1);
  assert.equal(stepChess(play('g1f3 a6a5', white), 'e5d6'), null);
  const black = play('a2a3 e7e5 a3a4 e5e4 d2d4');
  assert.equal(black.ep, 43);
  assert.equal(play('e4d3', black).san.at(-1), 'exd3');
  const pinned = play('g7g5', fixture('k7/6p1/8/4KP1r/8/8/8/8 b -'));
  assert.equal(pinned.ep, -1);
  assert.equal(stepChess(pinned, 'f5g6'), null);
  const check = play('d7d5', fixture('k7/3p4/8/4P3/4K3/8/8/8 b -'));
  assert.equal(check.check, true);
  assert.equal(play('e5d6', check).check, false);
  const discovered = play('f5g6', fixture('8/8/8/R4Ppk/8/8/8/K7 w - g6'));
  assert.equal(discovered.san[0], 'fxg6+');
  assert.equal(discovered.captured, 'p');
});

test('all four promotions, capture-promotions and a required knight underpromotion', () => {
  const state = fixture('7k/P7/8/8/8/8/8/4K3 w -');
  assert.deepEqual(legalChess(state).filter(move => move.startsWith('a7')).sort(),
    ['a7a8b', 'a7a8n', 'a7a8q', 'a7a8r']);
  for (const invalid of ['a7a8', 'a7a8k', 'a7a8Q', 'a7a8p']) assert.equal(stepChess(state, invalid), null);
  for (const suffix of ['q', 'r', 'b', 'n']) {
    const next = play('a7a8' + suffix, state);
    assert.equal(next.board[0], suffix.toUpperCase());
    assert.equal(next.san[0], 'a8=' + suffix.toUpperCase() + ('qr'.includes(suffix) ? '+' : ''));
    assert.equal(next.halfmove, 0);
    if ('bn'.includes(suffix)) finished(next, 'material');
  }
  const capture = play('a7b8q', fixture('1r5k/P7/8/8/8/8/8/4K3 w -'));
  assert.equal(capture.san[0], 'axb8=Q+');
  assert.equal(capture.captured, 'r');
  const black = play('h2h1n', fixture('4k3/8/8/8/8/8/7p/K7 b -'));
  assert.equal(black.board[63], 'n');
  assert.equal(black.san[0], 'h1=N');
  const mate = play('h7h8n', fixture('8/7P/4KBk1/8/7R/8/8/8 w -'));
  finished(mate, 'mate');
  assert.equal(mate.san[0], 'h8=N#');
});

test('SAN disambiguates by file, rank or both and excludes pinned alternatives', () => {
  const knights = fixture('4k3/8/8/8/8/8/8/1N2KN2 w -');
  assert.equal(play('b1d2', knights).san[0], 'Nbd2');
  assert.equal(play('f1d2', knights).san[0], 'Nfd2');
  const rooks = fixture('4k3/8/8/8/8/R7/8/R3K3 w -');
  assert.equal(play('a1a2', rooks).san[0], 'R1a2');
  assert.equal(play('a3a2', rooks).san[0], 'R3a2');
  const three = fixture('4k3/8/8/8/8/1N6/3p4/1N2KN2 w -');
  assert.equal(play('b1d2', three).san[0], 'Nb1xd2');
  assert.equal(play('b3d2', three).san[0], 'N3xd2');
  const pinned = fixture('4r2k/8/8/8/8/8/2N1N3/4K3 w -');
  assert.equal(stepChess(pinned, 'e2d4'), null);
  assert.equal(play('c2d4', pinned).san[0], 'Nd4');
  const doubled = fixture('4r2k/8/8/8/1b6/8/8/R3K3 w Q');
  assert.ok(legalChess(doubled).every(move => move.startsWith('e1')));
});

test('stalemate and fifty-move draws respect mate priority and clock resets', () => {
  const queen = fixture('7k/5K2/8/6Q1/8/8/8/8 w - - 99 50');
  const stale = play('g5g6', queen);
  finished(stale, 'stalemate');
  assert.equal(stale.check, false);
  finished(play('g5h6', queen), 'mate');
  const fifty = play('a1a2', fixture('4k3/8/8/8/8/8/8/R3K3 w - - 99 50'));
  finished(fifty, 'fifty');
  assert.equal(fifty.halfmove, 100);
  const reset = fixture('4k3/8/8/8/8/8/rP6/R3K3 w - - 99 50');
  for (const move of ['a1a2', 'b2b3']) {
    const state = play(move, reset);
    assert.equal(state.halfmove, 0);
    assert.equal(state.history.length, 1);
    assert.equal(state.draw, false);
  }
});

test('material draws distinguish bishop square colors and possible cooperative mates', () => {
  for (const [row8, row1] of [['7k', 'K7'], ['7k', 'K1N5'], ['7k', 'K1B5'], ['5b1k', 'K1B5']]) {
    finished(play('a1b2', fixture(row8 + '/8/8/8/8/8/1r6/' + row1 + ' w -')), 'material');
  }
  for (const [row8, row1] of [['7k', 'K1NN4'], ['5n1k', 'K1N5'], ['6bk', 'K1B5'], ['7k', 'K1BN4']]) {
    assert.equal(play('a1b2', fixture(row8 + '/8/8/8/8/8/1r6/' + row1 + ' w -')).draw, false);
  }
});

test('repetition compares turn, castling rights, and usable en passant rights', () => {
  const cycle = 'g1f3 g8f6 f3g1 f6g8';
  const twice = play(cycle);
  assert.equal(twice.draw, false);
  finished(play(cycle, twice), 'repetition');
  const afterDouble = play('e2e4');
  const blackCycle = 'g8f6 g1f3 f6g8 f3g1';
  finished(play(blackCycle, play(blackCycle, afterDouble)), 'repetition');
  const ep = play('e2e4 a7a6 e4e5 d7d5');
  const expired = play(cycle, play(cycle, ep));
  assert.equal(expired.draw, false);
  finished(play('g1f3', expired), 'repetition');
  const castle = fixture('r3k2r/8/8/8/8/8/8/R3K2R w KQkq');
  const rookCycle = 'h1h2 h8h7 h2h1 h7h8';
  const rightsLost = play(rookCycle, play(rookCycle, castle));
  assert.equal(rightsLost.draw, false);
  finished(play('h1h2 h8h7', rightsLost), 'repetition');
});

test('save restoration replays moves and rejects fabricated boards, results and notation', () => {
  const state = play('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1', createChess(2));
  assert.deepEqual(restoreChess({ game: 'chess', starter: 2, moves: state.moves }), state);
  assert.deepEqual(restoreChess({ ...state, unknown: true }), state);
  for (const bad of [null, 'chess', [], {}, { ...state, starter: 0 }, { ...state, game: 'tic' },
    { ...state, moves: null }, { ...state, moves: ['e7e5'] }, { ...state, san: ['a4'] },
    { ...state, board: createChess().board }, { ...state, winner: 1 }, { ...state, check: true },
    { ...state, history: [] }, { ...state, halfmove: 99 }, { ...state, castling: 'KQkq' }]) {
    assert.equal(restoreChess(bad), null);
  }
  const mate = play('f2f3 e7e5 g2g4 d8h4');
  assert.equal(restoreChess({ ...mate, moves: mate.moves.concat('a2a4') }), null);
});

test('seeded legal playouts preserve board identities, check state and serialization', () => {
  let seed = 291071;
  for (let round = 0; round < 16; round++) {
    let state = createChess(1 + round % 2);
    while (!state.winner && !state.draw && state.moves.length < 100) {
      const legal = legalChess(state);
      assert.equal(legal.length, new Set(legal).size);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const move = legal[seed % legal.length];
      const before = state;
      state = stepChess(state, move);
      assert.equal(state.turn, 3 - before.turn);
      assert.equal(state.moves.at(-1), move);
      assert.equal(state.moves.length, state.san.length);
      assert.equal(state.board.length, 64);
      const engine = new ChessBoard(state);
      assert.equal(engine.key(), state.history.at(-1));
      assert.equal(engine.inCheck(), state.check);
      assert.equal(engine.attacked(engine.king(-engine.side), engine.side), false);
      assert.equal(/[+#]$/.test(state.san.at(-1)), state.check);
    }
    assert.deepEqual(restoreChess(JSON.parse(JSON.stringify(state))), state);
  }
});

test('all bot levels open legally, take forced moves, and see mating underpromotions', () => {
  const knight = fixture('8/7P/4KBk1/8/7R/8/8/8 w -');
  const only = fixture('7k/5K2/8/6Q1/8/8/8/8 b -');
  const blackMate = play('f2f3 e7e5 g2g4', createChess(2));
  const queen = fixture('4k3/8/8/3q4/8/8/8/3RK3 w -');
  assert.deepEqual(legalChess(only), ['h8h7']);
  for (const level of ['easy', 'medium', 'hard']) {
    for (const starter of [1, 2]) {
      const opening = createChess(starter);
      for (const sample of [0, 0.25, 0.75, 0.9999]) {
        const move = chooseChess(opening, level, () => sample);
        assert.ok(['e2e4', 'd2d4', 'c2c4', 'g1f3'].includes(move));
        const next = play(move, opening);
        const reply = chooseChess(next, level, () => sample);
        assert.ok(legalChess(next).includes(reply));
      }
    }
    assert.equal(chooseChess(only, level), 'h8h7');
    assert.equal(chooseChess(knight, level), 'h7h8n');
    assert.equal(chooseChess(blackMate, level), 'd8h4');
    assert.equal(chooseChess(queen, level, () => 0.5), 'd1d5');
  }
});

test('the search finds a quiet forced mate in two and defends an immediate mate threat', () => {
  const puzzle = fixture('2k5/5Q2/8/2K5/8/8/8/8 w -');
  const danger = play('e2e4 e7e5 d1h5 b8c6 f1c4');
  const promotion = fixture('8/k1P5/2K5/8/8/8/8/8 w -');
  finished(play('c7c8q', promotion), 'stalemate');
  for (const level of ['medium', 'hard']) {
    const first = chooseChess(puzzle, level);
    assert.equal(first, 'c5c6');
    const reply = play(first, puzzle);
    for (const move of legalChess(reply)) {
      const final = play(move, reply);
      finished(play(chooseChess(final, level), final), 'mate');
    }
    assert.equal(chooseChess(promotion, level), 'c7c8r');
    const safe = play(chooseChess(danger, level), danger);
    for (const move of legalChess(safe)) assert.notEqual(play(move, safe).reason, 'mate');
  }
});

test('bots can force repetition when losing and win exactly on the draw clock boundary', () => {
  const losing = fixture('7k/8/7q/8/8/8/8/K7 b -');
  const repeat = play('h8g8 a1a2 g8h8 a2a1 h8g8 a1a2 g8h8', losing);
  const deadline = fixture('2k5/5Q2/8/2K5/8/8/8/8 w - - 97 50');
  for (const level of ['medium', 'hard']) {
    const save = chooseChess(repeat, level);
    assert.equal(save, 'a2a1');
    finished(play(save, repeat), 'repetition');
    assert.equal(chooseChess(deadline, level), 'c5c6');
  }
  assert.equal(chooseChess(fixture('7k/8/8/8/8/8/8/K7 w -')), null);
});

test('a search deadline discards incomplete iterations and leaves source state untouched', t => {
  const state = play('d2d4 g8f6 c2c4 e7e6 b1c3 f8b4');
  const copy = JSON.parse(JSON.stringify(state));
  let time = 0;
  const timer = t.mock.method(performance, 'now', () => (time += 1000));
  const move = chooseChess(state, 'hard');
  assert.ok(timer.mock.callCount() >= 2);
  assert.ok(legalChess(state).includes(move));
  assert.deepEqual(state, copy);
});
