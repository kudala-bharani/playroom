import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePocket, anotherPocket, botTurn, canUndoMancala, loadPocket, nextDelay,
  playPocket, startMancala, startMemory, undoMancala, validMemory,
} from '../lib/pocketLocal.ts';
import { legalMancala } from '../lib/mancala.js';

function load(match, data = JSON.stringify(match)) {
  return loadPocket(data, match.game, match.mode, match.scores.length, match.bots, match.position.size);
}

function reload(match) {
  const restored = load(match);
  assert.deepEqual(restored, match);
  return restored;
}

function reject(match, ...changes) {
  for (const change of changes) {
    const saved = JSON.parse(JSON.stringify(match));
    change(saved);
    assert.equal(load(match, JSON.stringify(saved)), null, String(change));
  }
}

function assertStopped(match) {
  assert.ok(match.position.winner || match.position.draw);
  assert.equal(nextDelay(match), 0);
  assert.equal(botTurn(match), false);
  assert.equal(advancePocket(match), match);
  assert.equal(playPocket(match, 0), match);
  assert.equal(match.scores.reduce((sum, n) => sum + n, match.ties), match.round);
  reload(match);
}

// Test helpers can see the deal, allowing scripted matches without reading
// hidden faces inside the player-facing game or changing production timers.
function pairs(match) {
  const { owners, cards } = match.position;
  const byFace = new Map();
  for (let i = 0; i < cards.length; i++) {
    if (owners[i]) continue;
    if (!byFace.has(cards[i])) byFace.set(cards[i], []);
    byFace.get(cards[i]).push(i);
  }
  return [...byFace.values()];
}

function claim(match, count = 1) {
  for (let n = 0; n < count; n++) {
    const [first, second] = pairs(match)[0];
    const seat = match.position.turn;
    const points = match.position.points[seat - 1];
    match = playPocket(playPocket(match, first), second);
    assert.equal(match.position.points[seat - 1], points + 1);
    assert.equal(match.position.owners[first], seat);
    assert.equal(match.position.owners[second], seat);
    assert.equal(match.position.turn, seat);
    assert.deepEqual(match.position.open, []);
    assert.equal(playPocket(match, first), match);
  }
  return match;
}

function miss(match) {
  const [a, b] = pairs(match);
  const pending = playPocket(playPocket(match, a[0]), b[0]);
  assert.deepEqual(pending.position.open, [a[0], b[0]]);
  assert.equal(nextDelay(pending), 1150);
  return pending;
}

test('Memory Match accepts practice, solo versus bots, or two to four people with optional bots', () => {
  const valid = new Set([
    'solo/1/0', 'solo/2/1', 'solo/3/2', 'solo/4/3',
    'local/2/0', 'local/3/0', 'local/3/1', 'local/4/0', 'local/4/1', 'local/4/2',
  ]);
  for (const mode of ['solo', 'local']) {
    for (const count of [0, 1, 2, 3, 4, 5, 2.5]) {
      for (const bots of [-1, 0, 1, 2, 3, 4, 1.5]) {
        for (const size of [6, 8, 12, 7]) {
          const allowed = size !== 7 && valid.has([mode, count, bots].join('/'));
          assert.equal(validMemory(mode, count, bots, size), allowed);
          if (!allowed) {
            assert.throws(() => startMemory(mode, count, bots, size), RangeError);
            continue;
          }
          const match = startMemory(mode, count, bots, size);
          assert.equal(match.position.count, count);
          assert.equal(match.position.cards.length, 2 * size);
          assert.equal(match.bots, bots);
          assert.equal(match.difficulty, 'medium');
          assert.equal(match.position.turn, 1);
          assert.deepEqual(match.scores, Array(count).fill(0));
          assert.equal(botTurn(match), false);
          assert.equal(nextDelay(match), 0);
          reload(match);
        }
      }
    }
  }
});

test('practice restores the exact flip, pending miss and cleared miss without a bot or seat change', () => {
  const match = startMemory('solo', 1, 0, 6, 'easy');
  assert.equal(advancePocket(match), match);
  for (const bad of [-1, 12, 0.5, '0', null, true]) assert.equal(playPocket(match, bad), match);
  const [a, b] = pairs(match);
  const one = reload(playPocket(match, a[0]));
  assert.equal(nextDelay(one), 0);
  assert.equal(playPocket(one, a[0]), one);
  assert.equal(advancePocket(one), one);
  const pending = reload(playPocket(one, b[0]));
  assert.equal(nextDelay(pending), 1150);
  assert.equal(pending.position.attempts, 1);
  assert.equal(playPocket(pending, b[1]), pending);
  const cleared = reload(advancePocket(pending));
  assert.deepEqual(cleared.position.open, []);
  assert.deepEqual(cleared.position.moves, pending.position.moves);
  assert.equal(cleared.position.turn, 1);
  assert.equal(nextDelay(cleared), 0);
  assert.equal(botTurn(cleared), false);
  const partial = reload(claim(cleared));
  assert.deepEqual(partial.position.points, [1]);
  assert.deepEqual(partial.scores, [0]);
  const won = claim(partial, 5);
  assertStopped(won);
  assert.equal(won.position.attempts, 7);
  assert.equal(won.position.winner, 1);
  assert.deepEqual(won.scores, [1]);
  const rematch = reload(anotherPocket(won));
  assert.equal(rematch.round, 2);
  assert.equal(rematch.position.turn, 1);
  assert.equal(rematch.position.attempts, 0);
  assert.equal(rematch.position.size, 6);
  assert.deepEqual(rematch.scores, [1]);
  assert.equal(rematch.ties, 0);
});

test('mixed Memory Match seats hand off to bots who remember exposed pairs and retain their turn', () => {
  const match = startMemory('local', 4, 2, 8, 'hard');
  const [a, b] = pairs(match);
  const second = advancePocket(miss(match));
  assert.equal(second.position.turn, 2);
  assert.equal(botTurn(second), false);
  const anotherMiss = playPocket(playPocket(second, a[1]), b[1]);
  const bot = reload(advancePocket(anotherMiss));
  assert.equal(bot.position.turn, 3);
  assert.equal(botTurn(bot), true);
  assert.equal(nextDelay(bot), 900);
  assert.equal(playPocket(bot, a[0]), bot);
  const one = reload(advancePocket(bot));
  assert.equal(nextDelay(one), 740);
  assert.equal(one.position.open.length, 1);
  assert.ok([...a, ...b].includes(one.position.open[0]));
  assert.equal(playPocket(one, b[1]), one);
  const firstPair = reload(advancePocket(one));
  assert.deepEqual(firstPair.position.points, [0, 0, 1, 0]);
  assert.equal(firstPair.position.turn, 3);
  assert.equal(nextDelay(firstPair), 900);
  const both = advancePocket(advancePocket(firstPair));
  assert.deepEqual(both.position.points, [0, 0, 2, 0]);
  assert.equal(both.position.attempts, 4);
  assert.deepEqual(both.scores, [0, 0, 0, 0]);
});

test('a bot miss waits for the reveal timer before passing to the next bot', t => {
  const start = startMemory('solo', 3, 2, 6, 'hard');
  const [a, , c, d] = pairs(start);
  const firstBot = advancePocket(miss(start));
  // Choose specific previously unseen cards while preserving how the bot
  // handles known pairs and prior misses.
  function flipUnseen(match, index) {
    const unseen = match.position.cards.flatMap((_, i) => match.position.moves.includes(i) ? [] : [i]);
    const sample = (unseen.indexOf(index) + 0.5) / unseen.length;
    const mock = t.mock.method(Math, 'random', () => sample);
    const next = advancePocket(match);
    mock.mock.restore();
    assert.equal(next.position.last, index);
    return next;
  }
  const one = flipUnseen(firstBot, c[0]);
  assert.equal(nextDelay(one), 740);
  const pending = reload(flipUnseen(one, d[0]));
  assert.equal(pending.position.turn, 2);
  assert.equal(nextDelay(pending), 1150);
  assert.equal(playPocket(pending, a[1]), pending);
  const secondBot = reload(advancePocket(pending));
  assert.equal(secondBot.position.turn, 3);
  assert.equal(nextDelay(secondBot), 900);
  assert.deepEqual(secondBot.position.open, []);
  const remembered = advancePocket(flipUnseen(secondBot, a[1]));
  assert.equal(remembered.position.last, a[0]);
  assert.deepEqual(remembered.position.points, [0, 0, 1]);
  assert.equal(remembered.position.turn, 3);
});

test('Memory Match counts a tie for shared leaders, then credits the winner even if another seat finishes', () => {
  const first = startMemory('local', 3, 0, 8);
  const secondSeat = advancePocket(miss(claim(first, 3)));
  const thirdSeat = advancePocket(miss(claim(secondSeat, 3)));
  const tie = claim(thirdSeat, 2);
  assertStopped(tie);
  assert.deepEqual(tie.position.points, [3, 3, 2]);
  assert.equal(tie.position.draw, true);
  assert.equal(tie.position.winner, 0);
  assert.equal(tie.ties, 1);
  assert.deepEqual(tie.scores, [0, 0, 0]);
  const rematch = reload(anotherPocket(tie));
  assert.equal(rematch.round, 2);
  assert.equal(rematch.position.starter, 2);
  const restart = reload(anotherPocket(miss(rematch)));
  assert.equal(restart.round, 2);
  assert.equal(restart.position.starter, 2);
  assert.equal(restart.position.turn, 2);
  assert.equal(restart.position.attempts, 0);
  assert.equal(restart.ties, 1);
  const seatThree = advancePocket(miss(claim(restart, 4)));
  const seatOne = advancePocket(miss(claim(seatThree, 2)));
  const won = claim(seatOne, 2);
  assertStopped(won);
  assert.equal(won.position.turn, 1);
  assert.equal(won.position.winner, 2);
  assert.deepEqual(won.scores, [0, 1, 0]);
  assert.equal(won.ties, 1);
  assert.equal(anotherPocket(won).position.starter, 3);
});

test('full Memory Match rounds rotate through humans and bots and resume mid-turn', () => {
  for (const [mode, count, bots, size] of [['solo', 4, 3, 12], ['local', 4, 2, 8], ['solo', 2, 1, 6]]) {
    let match = startMemory(mode, count, bots, size, 'hard');
    for (let round = 1; round <= count; round++) {
      assert.equal(match.position.starter, round);
      assert.equal(botTurn(match), round > count - bots);
      let actions = 0;
      while (!match.position.winner && !match.position.draw) {
        assert.ok(++actions < 300);
        const previous = match;
        if (nextDelay(match)) match = advancePocket(match);
        else {
          const pair = pairs(match)[0];
          match = playPocket(match, match.position.open.length ? pair[1] : pair[0]);
        }
        assert.notEqual(match, previous);
        match = reload(match);
      }
      assertStopped(match);
      assert.equal(match.position.points.reduce((a, b) => a + b), size);
      const next = reload(anotherPocket(match));
      assert.deepEqual(next.scores, match.scores);
      assert.equal(next.ties, match.ties);
      assert.equal(next.position.starter, round % count + 1);
      match = next;
    }
  }
});

test('solo Mancala undo removes only the last human decision plus the bot replies to it', () => {
  const start = startMancala('solo');
  assert.equal(canUndoMancala(start), false);
  assert.equal(undoMancala(start), start);
  assert.equal(advancePocket(start), start);
  for (const bad of [-1, 6, 7, 13, 0.5, '2', null]) assert.equal(playPocket(start, bad), start);
  const free = reload(playPocket(start, 2));
  assert.equal(free.position.extra, true);
  assert.deepEqual(undoMancala(free), start);
  const pending = reload(playPocket(free, 5));
  assert.equal(botTurn(pending), true);
  assert.equal(nextDelay(pending), 1120);
  assert.equal(playPocket(pending, 8), pending);
  let reply = pending;
  let responses = 0;
  while (botTurn(reply)) {
    assert.deepEqual(undoMancala(reply), free);
    reply = reload(advancePocket(reply));
    responses++;
  }
  assert.ok(responses >= 2);
  assert.equal(nextDelay(reply), 0);
  assert.deepEqual(undoMancala(reply), free);
  assert.equal(reply.position.turn, 1);
});

test('solo Mancala can start with the bot and keeps its opening through undo and restart', () => {
  const start = reload(startMancala('solo', 'medium', 2));
  assert.equal(botTurn(start), true);
  assert.equal(nextDelay(start), 650);
  assert.equal(playPocket(start, 9), start);
  let opened = start;
  while (botTurn(opened)) {
    assert.equal(canUndoMancala(opened), false);
    assert.equal(undoMancala(opened), opened);
    opened = reload(advancePocket(opened));
    if (botTurn(opened)) assert.equal(nextDelay(opened), 1120);
  }
  assert.ok(opened.position.moves.length >= 2);
  assert.equal(canUndoMancala(opened), false);
  const action = playPocket(opened, legalMancala(opened.position)[0]);
  assert.equal(canUndoMancala(action), true);
  assert.deepEqual(undoMancala(action), opened);
  assert.deepEqual(anotherPocket(action), start);
});

test('local Mancala honors either starting seat and rewinds exactly one pit', () => {
  for (const starter of [1, 2]) {
    const start = reload(startMancala('local', 'hard', starter));
    const pit = i => starter === 1 ? i : (i + 7) % 14;
    const first = playPocket(start, pit(2));
    const second = playPocket(first, pit(5));
    const third = reload(playPocket(second, pit(7)));
    assert.equal(first.position.turn, starter);
    assert.equal(second.position.turn, 3 - starter);
    assert.deepEqual(undoMancala(third), second);
    assert.deepEqual(undoMancala(second), first);
    assert.deepEqual(undoMancala(first), start);
    assert.deepEqual(anotherPocket(third), start);
  }
});

test('Mancala scores once per win or tie and rotates starters only after finished rounds', () => {
  const win = [2, 5, 9, 1, 10, 2, 8, 9, 1, 11, 2, 12];
  const draw = [5, 10, 0, 9, 1, 5, 2, 10, 0, 8, 3, 11, 0, 10, 4, 7, 5, 7, 1];
  const first = win.reduce(playPocket, startMancala('local'));
  assertStopped(first);
  assert.deepEqual(first.scores, [1, 0]);
  assert.equal(canUndoMancala(first), false);
  assert.equal(undoMancala(first), first);
  const second = reload(anotherPocket(first));
  assert.equal(second.round, 2);
  assert.equal(second.position.turn, 2);
  assert.deepEqual(anotherPocket(playPocket(second, 9)), second);
  const even = win.map(pit => (pit + 7) % 14).reduce(playPocket, second);
  assertStopped(even);
  assert.deepEqual(even.scores, [1, 1]);
  const tie = draw.reduce(playPocket, anotherPocket(even));
  assertStopped(tie);
  assert.equal(tie.position.draw, true);
  assert.equal(tie.ties, 1);
  assert.deepEqual(tie.scores, [1, 1]);
  const fourth = reload(anotherPocket(tie));
  assert.equal(fourth.round, 4);
  assert.equal(fourth.position.starter, 2);
  assert.equal(fourth.ties, 1);
  assert.deepEqual(fourth.scores, [1, 1]);
  reject(first, s => { s.scores = [0, 1]; });
  reject(tie, s => { s.ties = 0; s.scores[0]++; });
});

test('Mancala solo games complete with either opener and resume after every human or bot action', () => {
  for (const starter of [1, 2]) {
    let match = startMancala('solo', 'medium', starter);
    while (!match.position.winner && !match.position.draw) {
      const previous = match;
      if (botTurn(match)) match = advancePocket(match);
      else match = playPocket(match, legalMancala(match.position)[0]);
      assert.notEqual(match, previous);
      match = reload(match);
    }
    assertStopped(match);
    const next = reload(anotherPocket(match));
    assert.equal(next.position.starter, 3 - starter);
    assert.equal(nextDelay(next), starter === 1 ? 650 : 0);
    assert.deepEqual(next.scores, match.scores);
  }
});

test('stale timer and undo callbacks leave an inconsistent in-memory snapshot alone', () => {
  const memory = startMemory('solo', 1, 0, 6);
  const notAMiss = { ...memory, position: { ...memory.position, open: pairs(memory)[0] } };
  assert.equal(advancePocket(notAMiss), notAMiss);
  const mancala = startMancala('solo', 'medium', 2);
  const swept = { ...mancala, position: {
    ...mancala.position, board: [0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 24],
  } };
  assert.equal(advancePocket(swept), swept);
  const illegal = { ...mancala, position: { ...mancala.position, moves: [13, 0] } };
  assert.equal(undoMancala(illegal), illegal);
  for (const broken of [notAMiss, swept, illegal]) assert.equal(load(broken), null);
});

test('local saves reject mismatched settings, illegal histories, invalid scores and corrupted deals', () => {
  const mancala = playPocket(startMancala('solo', 'easy'), 2);
  const memory = miss(startMemory('local', 4, 2, 8, 'hard'));
  for (const match of [mancala, memory]) {
    for (const data of [null, '', 'null', '{', '[]', '{}', ' '.repeat(64001) + JSON.stringify(match)]) {
      assert.equal(load(match, data), null);
    }
    reject(match,
      s => { s.game = 'other'; }, s => { s.mode = 'online'; }, s => { s.bots++; },
      s => { s.difficulty = 'impossible'; }, s => { s.round = 0; }, s => { s.round++; },
      s => { s.ties = -1; }, s => { s.scores = null; }, s => { s.scores.pop(); },
      s => { s.scores[0] = 0.5; }, s => { s.scores[1] = -1; }, s => { s.scores[0]++; },
      s => { s.position = null; }, s => { s.position.moves.push(-1); },
      s => { s.position.winner = 1; }, s => { s.position.turn = 9; },
    );
    assert.deepEqual(load(match, JSON.stringify({ ...match, extraData: 'drop' })), match);
  }
  reject(mancala, s => { s.position.board[0]++; }, s => { s.position.landing = 0; },
    s => { s.position.extra = false; });
  reject(memory,
    s => { s.position.cards[0] = -1; }, s => { s.position.owners[1] = 3; },
    s => { s.position.open.pop(); }, s => { s.position.moves[1] = s.position.moves[0]; },
    s => { s.position.points[0]++; }, s => { s.position.attempts++; },
    s => { s.round++; s.scores[0]++; },
  );
  assert.equal(loadPocket(JSON.stringify(memory), 'memory', 'local', 4, 2, 12), null);
  assert.equal(loadPocket(JSON.stringify(memory), 'memory', 'local', 3, 2, 8), null);
  assert.equal(loadPocket(JSON.stringify(mancala), 'mancala', 'local'), null);
  assert.equal(load({ ...mancala, scores: [0, 0, 0] }), null);
  assert.equal(load({ ...mancala, bots: 0 }), null);
  assert.equal(load({ ...memory, bots: 3 }), null);
  const practice = startMemory('solo', 1, 0, 6);
  reject(practice, s => { s.round = 2; s.ties = 1; });
});
