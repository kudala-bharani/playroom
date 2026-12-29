import { createGame, playMove } from './rules.js';
import { createLudo, rollDie, rollLudo, moveLudo, choosePawn } from './ludo.js';
import { createBoxes, stepBoxes, chooseBoxes } from './boxes.js';
import { createSnakeMatch, advanceSnake } from './snake.js';
import { createCheckers, stepCheckers } from './checkers.js';
import { createReversi, stepReversi } from './reversi.js';
import { createLadders, stepLadders } from './ladders.js';
import { createLines, stepLines, linesView } from './lines.js';
import { createRally, advanceRally } from './rally.js';
import { createMerge, advanceMerge } from './merge.js';
import { stepHangman, hangmanView } from './hangman.js';
import { createSecretWord, stepSecretWord, secretView, secretWinners } from './secretWord.js';
import { createAngle, stepAngle, angleView } from './angle.js';
import { createQuiz, stepQuiz, quizView } from './quiz.js';
import { createVault, vaultView, stepVault } from './vault.js';
import { createTrails, trailsView, stepTrails } from './trails.js';
import { createSudoku, sudokuView, stepSudoku } from './sudoku.js';
import { createMancala, stepMancala } from './mancala.js';
import { createMemory, memoryView, stepMemory, clearMemory, chooseMemory } from './memory.js';
import { createChess, stepChess } from './chess.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BRAIN = ['hangman', 'angle', 'quiz'];
const RUNS = ['snake', 'rally', 'merge'];
const GAMES = ['tic', 'four', 'chess', 'ludo', 'boxes', 'mancala', 'memory', 'sudoku',
  'vault', 'trails', 'ladders', 'lines', 'checkers', 'reversi', ...BRAIN, ...RUNS];
const CHESS_ACTIONS = ['resign', 'offer', 'accept', 'decline'];
const ACTIONS = ['create', 'join', 'sync', 'move', 'roll', 'fill', 'rematch', 'leave', ...CHESS_ACTIONS];
const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const BOT_DELAY_MS = { ludo: 750, boxes: 710, memory: 810, ladders: 1800 };
const HEARTBEAT_MS = 10_000;
const ONLINE_MS = 30_000;
const LIFETIME_MS = 2 * 60 * 60 * 1000;
const MAX_BODY = 1024;

function reply(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function failure(status, error, message, room) {
  return reply({ error, message, room }, status);
}

function unavailable() {
  return failure(503, 'unavailable', 'The room service is busy. Please retry.');
}

// Only accept small JSON messages. Never put a seat credential in the URL.
async function readMessage(request, trustedOrigin) {
  if (!/^application\/json\s*(?:;|$)/i.test(request.headers.get('content-type') || '') ||
      (request.headers.get('sec-fetch-site') === 'cross-site' &&
        (!trustedOrigin || request.headers.get('origin') !== trustedOrigin)) ||
      Number(request.headers.get('content-length')) > MAX_BODY || !request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

function generateCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => ALPHABET[byte & 31]).join('');
}

async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function hasFlexibleSeats(game) {
  return game === 'ludo' || game === 'boxes' || game === 'memory' || game === 'ladders' || game === 'hangman';
}

// Hangman rooms already in progress before the word-entry update keep
// their original two-seat board until the players ask for a new round.
function tablePosition(position) {
  return hasFlexibleSeats(position.game) && (position.game !== 'hangman' || 'phase' in position);
}

function newPosition(game, count, starter = 1, size, options) {
  if (RUNS.includes(game)) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    if (game === 'rally') return createRally(seed, options.speed, starter);
    if (game === 'merge') return createMerge(seed, options.target, starter);
    return createSnakeMatch(seed, options.speed, starter);
  }
  const previous = options?.game === game ? options : null;
  if (game === 'checkers') return createCheckers(starter);
  if (game === 'reversi') return createReversi(starter);
  if (game === 'lines') return createLines(starter, previous);
  if (game === 'ladders') return createLadders(count, starter);
  if (game === 'hangman') return createSecretWord(count, starter);
  if (game === 'angle') return createAngle(options.level, starter, false, previous);
  if (game === 'quiz') return createQuiz(options.level, starter, false, previous);
  if (game === 'vault') return createVault(size, starter, false, Math.random, options.answer);
  if (game === 'trails') return createTrails(size, starter, false, Math.random, options.theme);
  if (game === 'sudoku') return createSudoku(options.level, starter, false);
  if (game === 'mancala') return createMancala(starter);
  if (game === 'memory') return createMemory(count, starter, size);
  if (game === 'chess') return createChess(starter);
  if (game === 'boxes') return createBoxes(count, starter, size);
  if (game === 'ludo') return createLudo(count, starter);
  return createGame(game, starter);
}

// Keep the first two seats in their original columns so existing rooms retain
// their credentials. A null slot is open until the host fills it with a bot.
function humanSeats(row, match) {
  return [
    { hash: row.host_hash, seen: row.host_seen },
    row.guest_hash ? { hash: row.guest_hash, seen: row.guest_seen } : null,
    ...(match.extraSeats ?? []),
  ];
}

function snapshot(row, match, seat, token, now) {
  const { position, left, scores, rematch, round } = match;
  const humans = humanSeats(row, match);
  const joined = humans.filter(Boolean).length;
  const status = left ? 'closed' : !match.filled && joined < humans.length ? 'waiting'
    : position.winner || position.draw ? 'ended' : 'playing';
  const online = humans.map((player, i) =>
    Boolean(player && left !== i + 1 && now - player.seen < ONLINE_MS));

  // Only fields from the public board belong here. The match also holds
  // player credentials, timestamps and server-side bot scheduling.
  const result = {
    code: row.code, token, seat, game: position.game, status,
    position: position.game === 'memory' ? memoryView(position)
      : position.game === 'sudoku' ? sudokuView(position)
      : position.game === 'vault' ? vaultView(position)
      : position.game === 'trails' ? trailsView(position)
      : position.game === 'lines' ? linesView(position)
      : position.game === 'hangman' ? ('phase' in position ? secretView(position) : hangmanView(position))
      : position.game === 'angle' ? angleView(position)
      : position.game === 'quiz' ? quizView(position) : position,
    round, scores, rematch, left, online, version: row.version, expiresAt: row.expires,
  };
  if (position.game === 'chess') return { ...result, offer: match.offer, ending: match.ending };
  if (tablePosition(position)) {
    const botSeats = [];
    const occupied = Array.from({ length: position.count }, (_, index) => {
      if (humans[index]) return true;
      if (index < humans.length && !match.filled) return false;
      botSeats.push(index + 1);
      online[index] = true;
      return true;
    });
    return { ...result, count: position.count, bots: botSeats.length, botSeats, joined, occupied };
  }
  return result;
}

async function createRoom(db, message, token, hash, now) {
  const { game, count = game === 'hangman' ? 2 : undefined, bots = game === 'hangman' ? 0 : undefined, speed = 'classic', level = game === 'sudoku' ? 'easy' : 'medium', target = 2048 } = message;
  const words = game === 'vault' || game === 'trails';
  const { size = words ? 5 : game === 'memory' ? 8 : 4 } = message;
  if (words && ![4, 5, 6].includes(size)) {
    return failure(400, 'invalid_request', 'Choose a size of 4, 5 or 6.');
  }
  if ((game === 'snake' || game === 'rally') && !['chill', 'classic', 'turbo'].includes(speed)) {
    return failure(400, 'invalid_request', 'Choose a speed.');
  }
  if (game === 'merge' && ![512, 1024, 2048].includes(target)) {
    return failure(400, 'invalid_request', 'Choose a target tile.');
  }
  if ((game === 'sudoku' || BRAIN.includes(game)) && !['easy', 'medium', 'hard'].includes(level)) {
    return failure(400, 'invalid_request', 'Choose a puzzle difficulty.');
  }
  const flexible = hasFlexibleSeats(game);
  if (flexible) {
    if (game === 'hangman' && bots !== 0) return failure(400, 'invalid_request', 'Hangman is for human players.');
    if (![2, 3, 4].includes(count) || !Number.isInteger(bots) || bots < 0 || bots > count - 2) {
      return failure(400, 'invalid_request', 'Choose two to four seats with at least two human players.');
    }
    if (game === 'memory' && ![6, 8, 12].includes(size)) {
      return failure(400, 'invalid_request', 'Choose 6, 8 or 12 pairs.');
    }
    if (game === 'boxes' && ![3, 4, 5].includes(size)) {
      return failure(400, 'invalid_request', 'Choose a grid with 3, 4 or 5 boxes per side.');
    }
  } else if (!GAMES.includes(game)) {
    return failure(400, 'invalid_request', 'Choose a game.');
  }

  // Bound cleanup work per creation. Every read also enforces the expiry.
  await db.prepare(`DELETE FROM rooms WHERE code IN
    (SELECT code FROM rooms WHERE expires <= ? ORDER BY expires LIMIT 64)`).bind(now).run();

  const match = {
    position: newPosition(game, count, 1, size, { speed, level, target }),
    round: 1,
    scores: flexible ? Array(count).fill(0) : [0, 0, 0],
    rematch: Array(flexible ? count : 2).fill(false),
    left: 0,
    ...(game === 'chess' ? { offer: 0, ending: null } : {}),
    ...(flexible ? { initialBots: bots, extraSeats: Array(count - bots - 2).fill(null), botAt: 0 } : {}),
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const row = await db.prepare(`INSERT INTO rooms
      (code, host_hash, match_json, version, host_seen, expires)
      VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT DO NOTHING RETURNING *`)
      .bind(code, hash, JSON.stringify(match), now, now + LIFETIME_MS).first();
    if (row) return reply(snapshot(row, match, 1, token, now));

    // A duplicate create from a lost response must return the original room.
    const existing = await db.prepare('SELECT * FROM rooms WHERE host_hash = ?').bind(hash).first();
    if (!existing) continue; // Code collision. Generate another.
    if (existing.expires <= now) {
      await db.prepare('DELETE FROM rooms WHERE host_hash = ? AND expires <= ?').bind(hash, now).run();
      continue;
    }
    const existingMatch = JSON.parse(existing.match_json);
    if (existingMatch.position.game !== game ||
        ((game === 'snake' || game === 'rally') && existingMatch.position.speed !== speed) ||
        (game === 'merge' && existingMatch.position.target !== target) ||
        (game !== 'hangman' && (game === 'sudoku' || BRAIN.includes(game)) && existingMatch.position.level !== level) ||
        ((words || game === 'boxes' || game === 'memory') && existingMatch.position.size !== size) ||
        (flexible && (existingMatch.position.count !== count || existingMatch.initialBots !== bots))) {
      return failure(400, 'invalid_request', 'Please create a fresh room for that game.');
    }
    // A delayed retry also restores the host's presence.
    return visitRoom(db, message, existing.code, token, hash, now);
  }
  return unavailable();
}

function showingMiss(position) {
  return position.game === 'memory' && position.open.length === 2;
}

function setPosition(match, next, humans) {
  match.position = next;
  if (next.game === 'hangman' && 'phase' in next) {
    if (match.scores.length !== next.count) match.scores = match.scores.slice(0,next.count);
    for (const seat of secretWinners(next)) match.scores[seat - 1]++;
    return;
  }
  if (next.winner) match.scores[next.winner - 1]++;
  if (tablePosition(next)) {
    const botTurn = !next.winner && !next.draw && !humans[next.turn - 1];
    // Keep both faces visible for the whole table before passing the turn.
    const delay = showingMiss(next) ? 1550 : botTurn ? BOT_DELAY_MS[next.game] : 0;
    match.botAt = delay ? Date.now() + delay : 0;
  } else if (next.draw) {
    // Two-player scoreboards keep draws in a separate slot.
    match.scores[2]++;
  }
}

function timedStep(position) {
  if (position.game === 'ladders') return stepLadders(position, rollDie());
  if (position.game === 'memory') {
    if (showingMiss(position)) return clearMemory(position);
    const tile = chooseMemory(position, 'medium');
    return tile === null ? null : stepMemory(position, tile);
  }
  if (position.game === 'boxes') {
    const edge = chooseBoxes(position, 'hard');
    return edge === null ? null : stepBoxes(position, edge);
  }
  const rolled = rollLudo(position, rollDie());
  return rolled.die ? moveLudo(rolled, choosePawn(rolled)) : rolled;
}

// Decide the next state on the server. Never take boards, seats, dice or scores
// from a client. Return true for a versioned change, false for a presence poll.
function transition(message, room, match, humans, now) {
  const { action, round, version, move } = message;
  const { seat, status } = room;
  const { position } = match;
  const flexible = tablePosition(position);
  const conflict = (error, text) => failure(409, error, text, room);
  const stale = () => conflict('stale', 'The board has changed. Please check it again.');

  if (action === 'join' || action === 'create') return false;
  if (action === 'sync') {
    // Settle a missed pair or make one bot move, even across concurrent polls.
    if (!flexible || position.game === 'hangman' || status !== 'playing' || now < match.botAt ||
        (humans[position.turn - 1] && !showingMiss(position))) return false;
    const next = timedStep(position);
    if (!next) return unavailable();
    setPosition(match, next, humans);
    return true;
  }
  if (action === 'leave') {
    if (match.left) return false;
    if (flexible && status === 'waiting' && seat !== 1) humans[seat - 1] = null;
    else match.left = seat;
    return true;
  }
  if (status === 'closed') return conflict('closed', 'This room has closed.');
  if (action === 'fill') {
    if (version !== room.version) return stale();
    if (position.game === 'hangman') return conflict('invalid_fill', 'Hangman needs a person in every seat.');
    if (!flexible || seat !== 1 || status !== 'waiting' || room.joined < 2) {
      return conflict('invalid_fill', 'The host can add bots once a friend has joined.');
    }
    // Seal the lobby in place. A gap between two people becomes a bot seat
    // without moving the remaining player to a different color or credential.
    match.filled = true;
    return true;
  }
  if (status === 'waiting') return conflict('waiting', 'Wait for another player to join.');

  if (action === 'rematch') {
    // A lost response can arrive after the next round has already started.
    if (round === match.round - 1 && round > 0) return false;
    if (round !== match.round) return stale();
    if (status !== 'ended') return conflict('not_ended', 'Finish the round before playing again.');
    if (match.rematch[seat - 1]) return false;
    match.rematch[seat - 1] = true;
    if (humans.every((player, index) => !player || match.rematch[index])) {
      const count = flexible ? position.count : 2;
      const next = newPosition(position.game, count, position.starter % count + 1, position.size, position);
      if (position.game === 'chess') { match.offer = 0; match.ending = null; }
      setPosition(match, next, humans);
      match.round++;
      match.rematch.fill(false);
    }
    return true;
  }

  // Arcade runs are independent. The other seat may have advanced since
  // this batch was sent. Validate the round and the sender's own tick instead.
  if (RUNS.includes(position.game) && action === 'move') {
    if (round !== match.round || !Number.isSafeInteger(version) || version < 1 || version > room.version) return stale();
    if (status === 'ended') return conflict('ended', 'This round has ended.');
    const result = position.game === 'merge' ? advanceMerge(position, seat, move)
      : position.game === 'rally' ? advanceRally(position, seat, move) : advanceSnake(position, seat, move);
    if (!result) return conflict('invalid_move', 'Check your latest run and retry.');
    setPosition(match, result, humans);
    return true;
  }
  if (version !== room.version) return stale();
  if (position.game === 'ladders' && (action === 'move' || action === 'roll') && round !== match.round) return stale();
  if (action === 'move' && (position.game === 'vault' || position.game === 'trails' ||
      position.game === 'checkers' || position.game === 'reversi' || position.game === 'lines' || BRAIN.includes(position.game) ||
      position.game === 'sudoku' && round !== undefined) && round !== match.round) return stale();
  if (status === 'ended') return conflict('ended', 'This round has ended.');
  if (CHESS_ACTIONS.includes(action)) {
    if (position.game !== 'chess') return conflict('invalid_move', 'This action belongs to chess.');
    if (action === 'offer') {
      if (match.offer) return conflict('invalid_move', 'There is already a draw offer.');
      match.offer = seat;
    } else if (action === 'decline') {
      if (!match.offer) return conflict('invalid_move', 'There is no pending draw offer.');
      match.offer = 0;
    } else {
      if (action === 'accept' && match.offer !== 3 - seat) return conflict('invalid_move', 'There is no offer to accept.');
      match.ending = action === 'resign' ? 'resign' : 'agreement';
      match.offer = 0;
      setPosition(match, { ...position, winner: action === 'resign' ? 3 - seat : 0, draw: action === 'accept' }, humans);
    }
    return true;
  }
  if (position.turn !== seat) return conflict('not_your_turn', 'Wait for your turn.');
  let next;
  if (action === 'roll') {
    if (position.game === 'ladders') next = stepLadders(position, rollDie());
    else if (position.game === 'ludo' && !position.die) next = rollLudo(position, rollDie());
  }
  else if (position.game === 'chess') {
    next = stepChess(position, move);
    if (next && (next.winner || next.draw || match.offer !== seat)) match.offer = 0;
  }
  else if (position.game === 'ladders') return conflict('invalid_move', 'Roll the die to move.');
  else if (position.game === 'checkers') next = stepCheckers(position, move);
  else if (position.game === 'reversi') next = stepReversi(position, move);
  else if (position.game === 'lines') next = stepLines(position, move);
  else if (position.game === 'hangman') next = 'phase' in position ? stepSecretWord(position, move) : stepHangman(position, move);
  else if (position.game === 'angle') next = stepAngle(position, move);
  else if (position.game === 'quiz') next = stepQuiz(position, move);
  else if (position.game === 'vault') next = stepVault(position, move);
  else if (position.game === 'trails') next = stepTrails(position, move);
  else if (position.game === 'sudoku') next = stepSudoku(position, move);
  else if (position.game === 'mancala') next = stepMancala(position, move);
  else if (position.game === 'memory') next = stepMemory(position, move);
  else if (position.game === 'boxes') next = stepBoxes(position, move);
  else if (position.game === 'ludo') next = moveLudo(position, move);
  else next = playMove(position, move);
  if (!next) return conflict('invalid_move', 'That move is unavailable.');
  setPosition(match, next, humans);
  return true;
}

async function saveRoom(db, row, match, humans, seat, changed, now) {
  const latest = db.dialect === 'postgres' ? 'GREATEST' : 'MAX';
  // Preserve the lightweight heartbeat for the column-backed seats. Its
  // timestamp guard suppresses duplicate writes from overlapping polls.
  if (!changed && seat <= 2) {
    const seen = seat === 1 ? 'host_seen' : 'guest_seen';
    return db.prepare(`UPDATE rooms SET ${seen} = ?, expires = ${latest}(expires, ?)
      WHERE code = ? AND host_hash = ? AND version = ? AND ${seen} <= ? RETURNING *`)
      .bind(now, now + LIFETIME_MS, row.code, row.host_hash, row.version, now - HEARTBEAT_MS).first();
  }

  // A heartbeat from seats 3–4 changes the private JSON but never the board
  // version. Compare the original data too, so no concurrent heartbeat is lost.
  if (tablePosition(match.position)) match.extraSeats = humans.slice(2);
  const [host, guest] = humans;
  return db.prepare(`UPDATE rooms SET host_seen = ?, guest_hash = ?, guest_seen = ?,
      match_json = ?, version = version + ?, expires = ${latest}(expires, ?)
    WHERE code = ? AND host_hash = ? AND version = ?
      AND host_seen = ? AND guest_seen IS NOT DISTINCT FROM ? AND match_json = ? RETURNING *`)
    .bind(host.seen, guest?.hash ?? null, guest?.seen ?? null, JSON.stringify(match),
      Number(changed), now + LIFETIME_MS, row.code, row.host_hash, row.version,
      row.host_seen, row.guest_seen, row.match_json).first();
}

async function visitRoom(db, message, code, token, hash, now) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await db.prepare('SELECT * FROM rooms WHERE code = ? AND expires > ?')
      .bind(code, now).first();
    if (!row) return failure(404, 'not_found', 'Room not found or expired. Check the code.');

    const match = JSON.parse(row.match_json);
    // Never return a saved payload for a retired game. An old link should
    // fail like an expired room even if its database row still exists.
    if (!GAMES.includes(match.position?.game)) return failure(404, 'not_found', 'This game is no longer available.');
    const humans = humanSeats(row, match);
    let seat = humans.findIndex(player => player?.hash === hash) + 1;
    let changed;
    if (message.action === 'join' && !seat) {
      if (match.left) return failure(409, 'closed', 'This room has closed.');
      seat = match.filled ? 0 : humans.indexOf(null) + 1;
      if (!seat) return failure(409, 'full', hasFlexibleSeats(match.position.game)
        ? 'This room is full.' : 'This room already has two players.');
      humans[seat - 1] = { hash, seen: now };
      changed = true;
    } else {
      if (!seat) return failure(403, 'unauthorized', 'Your seat could not be restored.');
      const room = snapshot(row, match, seat, token, now);
      changed = transition(message, room, match, humans, now);
      if (changed instanceof Response) return changed;
      if (!changed && (match.left || now - humans[seat - 1].seen < HEARTBEAT_MS)) return reply(room);
    }

    const player = humans[seat - 1];
    if (player) player.seen = Math.max(player.seen, now);
    const updated = await saveRoom(db, row, match, humans, seat, changed, now);
    if (updated) return reply(snapshot(updated, JSON.parse(updated.match_json), seat, token, now));
    // Resolve concurrent joins, moves, votes and bot turns from the latest row.
  }
  return unavailable();
}

export async function handleRoomRequest(request, db, trustedOrigin) {
  if (request.method !== 'POST') return failure(405, 'invalid_request', 'Use POST.');
  const message = await readMessage(request, trustedOrigin).catch(() => null);
  if (!ACTIONS.includes(message?.action)) {
    return failure(400, 'invalid_request', 'Invalid room request.');
  }
  if (!db) return unavailable();
  const { action } = message;
  const code = typeof message.code === 'string' ? message.code.replace(/[\s-]/g, '').toUpperCase() : '';
  if (action !== 'create' && !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    return failure(400, 'invalid_code', 'Use six letters or digits. Codes never contain I, O, 0 or 1.');
  }

  try {
    let token = message.token;
    if (action === 'join' || action === 'create') {
      // A private random UUID lets a retry recover the same seat after a dropped
      // response. Neither the UUID nor the returned token is stored in the table.
      const id = message.requestId === undefined ? crypto.randomUUID() : message.requestId;
      if (typeof id !== 'string' || !UUID.test(id)) {
        return failure(400, 'invalid_request', 'Invalid request ID.');
      }
      const scope = action === 'join' ? code : 'host';
      token = await digest(`room:${scope}:${id.toLowerCase()}`);
    } else if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
      return failure(403, 'unauthorized', 'Your seat could not be restored.');
    }

    const hash = await digest(token);
    const now = Date.now();
    if (action === 'create') return await createRoom(db, message, token, hash, now);
    return await visitRoom(db, message, code, token, hash, now);
  } catch {
    // Keep database error details and credentials out of API responses.
    return unavailable();
  }
}
