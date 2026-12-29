import { canAddBots, canSeatFour, canTimeTurn, defaultParty, levels, partyGames, maxPartyBots, seatLimit, validParty } from './gameOptions.js';
import { createParty, partyView, stepParty, tickParty } from './party.js';
import { addMember, eligible, newNight, nightHumans, nightView, ONLINE_MS, recordResult,
  removeMember, safeName, toLobby } from './night.js';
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
  'vault', 'trails', 'ladders', 'lines', 'checkers', 'reversi', ...BRAIN, ...RUNS, ...partyGames];
const CHESS_ACTIONS = ['resign', 'offer', 'accept', 'decline'];
const ACTIONS = ['create', 'join', 'sync', 'move', 'roll', 'fill', 'rematch', 'leave', 'switch', 'lobby', 'name', 'role', 'claim', 'remove', 'suggest', 'rules', ...CHESS_ACTIONS];
const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const BOT_DELAY_MS = { ludo: 750, boxes: 710, memory: 810, ladders: 1800 };
const HEARTBEAT_MS = 10_000;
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
  return canSeatFour(game);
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

function snapshot(row, match, seat, token, now, me) {
  const { position, left, scores, rematch, round } = match;
  const { night } = match;
  const humans = night ? nightHumans(night) : humanSeats(row, match);
  const joined = humans.filter(Boolean).length;
  const status = left ? 'closed' : night?.lobby ? 'waiting' : !match.filled && joined < humans.length ? 'waiting'
    : position.winner || position.draw ? 'ended' : 'playing';
  const online = humans.map((player, i) =>
    Boolean(player && left !== i + 1 && now - player.seen < ONLINE_MS));

  // Only fields from the public board belong here. The match also holds
  // player credentials, timestamps and server-side bot scheduling.
  const result = {
    code: row.code, token, seat, game: position.game, status,
    ...(night ? { night:nightView(night, me ?? night.seats[seat-1] ?? night.host, now),
      serverTime:now, deadline:match.deadline || 0, timedOut:match.timedOut || 0,
      needsLineup:status === 'ended' && night.members.some(p => p.watch && night.seats.includes(p.id)),
      rules:match.rules ?? {}, seriesOver:!!match.rules?.limit && round >= match.rules.limit && status === 'ended',
    } : {}),
    position: partyGames.includes(position.game)
      ? (!position.mode ? {game:position.game, turn:0, ...match.settings} : partyView(position,seat,now))
      : position.game === 'memory' ? memoryView(position)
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

function buildMatch(message, now) {
  if (message.game === 'lobby' && message.night === true) {
    return { position:{game:'lobby', turn:0}, round:0, scores:[], rematch:[], left:0 };
  }
  const { game, count = game === 'hangman' ? 2 : undefined, bots = game === 'hangman' ? 0 : undefined, speed = 'classic', level = game === 'sudoku' ? 'easy' : 'medium', target = 2048 } = message;
  const party = partyGames.includes(game);
  const { clock = 0, limit = 0 } = message;
  if (![0,1,3,5].includes(limit) || ![0,15,30,60].includes(clock) ||
      (clock && !canTimeTurn(game)) || (party && (limit || message.night !== true)) ||
      !levels.includes(level)) return failure(400, 'invalid_request', 'Choose valid game rules.');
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
    if (!Number.isInteger(count) || count < 2 || count > seatLimit(game) ||
        !Number.isInteger(bots) || bots < 0 || bots > count - 2) {
      return failure(400, 'invalid_request', 'Choose a valid lineup with at least two people.');
    }
    if (party) {
      const defaults = defaultParty(game);
      const settings = { count, botSeats:Array.from({length:bots}, (_,i) => count-bots+i+1),
        mode:'online', level, seconds:message.seconds ?? defaults.seconds, rounds:message.rounds ?? defaults.rounds, starter:1 };
      if (!validParty(game, settings)) return failure(400, 'invalid_request', 'Check the player count and party rules.');
      // Never run down the timer or deal private prompts in a waiting room.
      return { position:{game,count,turn:0}, settings, initialBots:bots, round:1,
        scores:Array(count).fill(0), rematch:Array(count).fill(false), left:0 };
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

  return {
    ...(message.night === true ? { rules:{clock,limit,level} } : {}),
    position: newPosition(game, count, 1, size, { speed, level, target }),
    round: 1,
    scores: flexible ? Array(count).fill(0) : [0, 0, 0],
    rematch: Array(flexible ? count : 2).fill(false),
    left: 0,
    ...(game === 'chess' ? { offer: 0, ending: null } : {}),
    ...(flexible ? { initialBots: bots, extraSeats: Array(count - bots - 2).fill(null), botAt: 0 } : {}),
  };
}

function startClock(match, humans, now) {
  if (match.night?.lobby || match.left || (!match.filled && humans.includes(null))) return;
  if (match.settings && !match.position.mode) {
    match.settings.botSeats = match.rematch.flatMap((_, i) => humans[i] ? [] : [i+1]);
    match.position = createParty(match.position.game, match.settings, now);
  }
  if (match.rules?.clock) {
    match.deadline = match.position.winner || match.position.draw ? 0 : now + match.rules.clock * 1000;
  }
}

async function createRoom(db, message, token, hash, now) {
  const match = buildMatch(message, now);
  if (match instanceof Response) return match;
  const { game } = message;
  if (message.night === true) {
    const slots = match.rematch.length - (match.initialBots || 0);
    match.night = newNight(hash, now, message.name, slots, game === 'lobby');
    delete match.extraSeats;
  }
  // Bound cleanup work per creation. Every read also enforces the expiry.
  await db.prepare(`DELETE FROM rooms WHERE code IN
    (SELECT code FROM rooms WHERE expires <= ? ORDER BY expires LIMIT 64)`).bind(now).run();

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    const row = await db.prepare(`INSERT INTO rooms
      (code, host_hash, match_json, version, host_seen, expires)
      VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT DO NOTHING RETURNING *`)
      .bind(code, hash, JSON.stringify(match), now, now + LIFETIME_MS).first();
    if (row) return reply(snapshot(row, match, match.night?.lobby ? 0 : 1, token, now));

    // A duplicate create from a lost response must return the original room.
    const existing = await db.prepare('SELECT * FROM rooms WHERE host_hash = ?').bind(hash).first();
    if (!existing) continue; // Code collision. Generate another.
    if (existing.expires <= now) {
      await db.prepare('DELETE FROM rooms WHERE host_hash = ? AND expires <= ?').bind(hash, now).run();
      continue;
    }
    const existingMatch = JSON.parse(existing.match_json);
    if (existingMatch.position.game !== game ||
        ['speed','level','target','size','count'].some(key =>
          !match.settings && existingMatch.position[key] !== match.position[key]) ||
        (match.settings && ['count','level','seconds','rounds'].some(key =>
          existingMatch.settings?.[key] !== match.settings[key])) ||
        existingMatch.initialBots !== match.initialBots) {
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
  if (partyGames.includes(next.game)) {
    for (const winner of next.winners?.length ? next.winners : next.winner ? [next.winner] : []) {
      match.scores[winner-1]++;
    }
    return;
  }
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

function timedStep(position, level) {
  if (position.game === 'ladders') return stepLadders(position, rollDie());
  if (position.game === 'memory') {
    if (showingMiss(position)) return clearMemory(position);
    const tile = chooseMemory(position, level ?? 'medium');
    return tile === null ? null : stepMemory(position, tile);
  }
  if (position.game === 'boxes') {
    const edge = chooseBoxes(position, level ?? 'hard');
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
    if (match.settings) return false;
    // Settle a missed pair or make one bot move, even across concurrent polls.
    if (!flexible || position.game === 'hangman' || status !== 'playing' || now < match.botAt ||
        (humans[position.turn - 1] && !showingMiss(position))) return false;
    const next = timedStep(position, match.rules?.level);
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
    if (!canAddBots(position.game) || !flexible || seat !== 1 || status !== 'waiting' || room.joined < 2) {
      return conflict('invalid_fill', 'The host can add bots once a friend has joined.');
    }
    if (match.settings && position.count - room.joined > maxPartyBots) {
      return conflict('invalid_fill', 'Invite more people first. You can add up to three bots.');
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
    if (room.seriesOver) return conflict('ended', 'This series is complete. Pick the next game.');
    if (room.needsLineup) return conflict('lineup', 'Someone is sitting out. Choose the next lineup in Room.');
    if (match.rematch[seat - 1]) return false;
    match.rematch[seat - 1] = true;
    if (humans.every((player, index) => !player || match.rematch[index])) {
      const count = flexible ? position.count : 2;
      let starter = position.starter % count + 1;
      while (match.settings && !humans[starter-1]) starter = starter % count + 1;
      const next = match.settings ? createParty(position.game, {...match.settings, starter}, now)
        : newPosition(position.game, count, starter, position.size, position);
      match.timedOut = 0;
      if (position.game === 'chess') { match.offer = 0; match.ending = null; }
      setPosition(match, next, humans);
      match.round++;
      match.rematch.fill(false);
    }
    return true;
  }

  if (match.settings && action === 'move') {
    if (round !== match.round || !Number.isSafeInteger(version) || version < 1 || version > room.version) return stale();
    if (status === 'ended') return conflict('ended', 'This round has ended.');
    const result = stepParty(position,seat,move,now);
    if (!result) return conflict('invalid_move', 'That choice is unavailable. Check the latest round.');
    setPosition(match,result,humans);
    return true;
  }
  if (match.settings) return conflict('invalid_move', 'Use the controls for this game.');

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

// The same optimistic write protects membership, scores, timers and board state.
// A failed comparison is retried from the latest row by visitRoom.
async function visitNight(db,row,message,match,token,hash,now) {
  const { action, version, stage } = message;
  const { night } = match;
  let member = night.members.find(person => person.hash === hash);
  let seat = member ? night.seats.indexOf(member.id)+1 : 0;
  let changed = false;
  let boardChanged = false;
  let departed = false;
  const humans = nightHumans(night);
  const view = () => snapshot(row,match,seat,token,now,member.id);
  const unchanged = current => {
    if (action !== 'sync' || message.since !== current.version) return null;
    const members = night.members.map(p => now - p.seen < ONLINE_MS);
    return reply({unchanged:true, version:current.version, serverTime:now, expiresAt:current.expires, members});
  };
  const stale = () => failure(409,'stale','The room changed. Check who’s playing and try again.',view());

  if (!member) {
    if (action !== 'join') return failure(403,'unauthorized','Your seat could not be restored.');
    if (match.left) return failure(409,'closed','This room has closed.');
    const watch = message.watch === true;
    if (!night.lobby && !watch) {
      seat = match.filled ? 0 : night.seats.indexOf(null)+1;
      if (!seat && !night.keep) return failure(409,'full',hasFlexibleSeats(match.position.game)
        ? 'This room is full. You can still watch.' : 'This room already has two players. You can still watch.');
    }
    member = addMember(night,hash,now,message.name,watch);
    if (!member) return failure(409,'full_house','All eight spots in this room are taken.');
    if (seat) {
      night.seats[seat-1] = member.id;
      humans[seat-1] = member;
      startClock(match,humans,now);
      boardChanged = true;
    }
    changed = true;
  } else if (!match.left) {
    const host = night.host === member.id;
    const room = view();
    const running = room.status === 'playing';
    const before = match.position;
    // Resolve a due clock before considering a late answer, including retries.
    if (running && match.deadline && now >= match.deadline) {
      match.timedOut = before.turn;
      match.deadline = 0;
      match.offer = 0;
      setPosition(match,{...before,winner:3-before.turn,draw:false},humans);
      boardChanged = true;
    } else if (running && match.settings) {
      const elapsed = tickParty(before,now);
      if (elapsed) {
        // In Echo Tiles each seat has its own clock. Another player timing out
        // must not swallow a still-valid guess or start on this same request.
        const liveMove = before.game === 'echo' && elapsed.phase === 'memory' &&
          seat && action === 'move' && stage === night.stage && message.round === match.round &&
          Number.isSafeInteger(version) && version >= 1 && version <= row.version;
        const played = liveMove ? stepParty(elapsed,seat,message.move,now) : null;
        setPosition(match,played ?? elapsed,humans);
        boardChanged = true;
      }
    }
    if (boardChanged) recordResult(match);
    if (action === 'leave') {
      // Individual quick matches keep the original exit behavior. Game nights
      // move the group back to the picker, with another host if necessary.
      if (night.members.length === 1 || (!night.keep && seat && (seat === 1 || room.status !== 'waiting'))) {
        match.left = seat || 1;
      } else {
        removeMember(match,member,now);
        departed = true;
        if (seat && night.keep) toLobby(match);
        else if (seat) night.seats[seat-1] = null;
      }
      changed = true;
      boardChanged ||= !!seat;
    } else if (!['sync','join','create'].includes(action) && stage !== night.stage) {
      // A late command must not receive a snapshot that hasn't been committed.
      if (!boardChanged) return stale();
    } else if (['switch','lobby'].includes(action)) {
      if (!host) return failure(403,'host','Only the host can change games.');
      // The host is deliberately replacing this board, even if someone just
      // moved. Never let an old control act on a different stage or rematch.
      if (!Number.isSafeInteger(version) || version < 1 || version > row.version ||
          (message.round !== undefined && message.round !== match.round)) return stale();
      if (action === 'switch') {
        const { players, game, bots = 0 } = message;
        if (!GAMES.includes(game) || !eligible(night,players,now) || !Number.isInteger(bots) || bots < 0 ||
            (bots && !canAddBots(game)) || players.length + bots > seatLimit(game)) {
          return failure(400,'lineup','Choose available players for this game.');
        }
        const fresh = buildMatch({...message,count:players.length+bots,bots,night:true},now);
        if (fresh instanceof Response) return fresh;
        delete fresh.extraSeats;
        for (const person of night.members) delete person.suggestion;
        Object.assign(night,{ seats:players, lobby:false, keep:true, stage:night.stage+1 });
        match = {...fresh,night};
        seat = players.indexOf(member.id)+1;
        startClock(match,nightHumans(night),now);
      } else {
        toLobby(match);
        seat = 0;
      }
      boardChanged = true;
    } else if (action === 'suggest') {
      if (!night.lobby || !(message.game === null || GAMES.includes(message.game))) {
        return failure(400,'suggestion','Choose a game in the lobby.');
      }
      changed = member.suggestion !== message.game;
      member.suggestion = message.game;
    } else if (action === 'remove') {
      if (!host || !night.lobby || message.member === member.id) {
        return failure(403,'host','Only the host can clear an offline place in the lobby.');
      }
      const target = night.members.find(p => p.id === message.member);
      if (target && now - target.seen < ONLINE_MS) return failure(409,'online','This friend is back online.');
      if (target) { removeMember(match,target,now); changed = true; }
    } else if (action === 'rules') {
      if (!host || night.lobby || !match.rules || room.status !== 'waiting') {
        return failure(409,'rules','Rules can only be changed by the host before the game starts.');
      }
      const { clock, limit } = message;
      if (![0,1,3,5].includes(limit) || ![0,15,30,60].includes(clock) ||
          (clock && !canTimeTurn(before.game))) return failure(400,'rules','Choose valid game rules.');
      changed = match.rules.clock !== clock || match.rules.limit !== limit;
      Object.assign(match.rules,{clock,limit});
    } else if (action === 'name') {
      const name = safeName(message.name);
      if (!name || night.members.some(p => p !== member && p.name.toLowerCase() === name.toLowerCase())) {
        return failure(400,'bad_name','Choose a different name for this room.');
      }
      member.name = name;
      changed = true;
    } else if (action === 'role') {
      if (typeof message.watch !== 'boolean') return failure(400,'role','Choose whether to play next.');
      // A waiting game hasn't dealt its private prompts yet. A spectator
      // can take an open place even if all eight room spots are in use.
      // Once play starts, a role change only affects the next lineup.
      if (!message.watch && !seat && !night.lobby && room.status === 'waiting') {
        seat = night.seats.indexOf(null) + 1;
        if (seat) {
          night.seats[seat-1] = member.id;
          humans[seat-1] = member;
          startClock(match,humans,now);
          boardChanged = true;
        }
      }
      // Opting out withdraws a previous rematch request. Otherwise a
      // friend's later acceptance could put this person back on the clock.
      if (message.watch && seat) match.rematch[seat-1] = false;
      member.watch = message.watch;
      changed = true;
    } else if (action === 'claim') {
      const owner = night.members.find(p => p.id === night.host);
      if (member.watch || owner && now - owner.seen < ONLINE_MS) return failure(409,'host','The host is still here.');
      night.host = member.id;
      // Seat one owns the quick match while it waits. Once it changes
      // hands, put the new owner in charge of a fresh, online lineup.
      if (!night.keep && room.status === 'waiting') {
        toLobby(match);
        seat = 0;
        boardChanged = true;
      }
      night.keep = true;
      changed = true;
    } else if (!boardChanged && !night.lobby && (action === 'sync' || !['join','create'].includes(action))) {
      if (!seat && action !== 'sync') return failure(403,'observer','Watchers cannot play or vote.');
      // Membership or name changes alone never invalidate a player's move.
      const accepted = Number.isSafeInteger(version) && version >= night.boardVersion && version <= row.version
        ? {...message,version:row.version} : message;
      if (action === 'fill' && !host) return failure(403,'host','Only the host can fill seats.');
      const result = transition(accepted,room,match,humans,now);
      if (result instanceof Response) return result;
      if (result) {
        boardChanged = true;
        if (action === 'fill' || before !== match.position) startClock(match,humans,now);
      }
    } else if (night.lobby && !['sync','join','create'].includes(action)) {
      return failure(409,'waiting','Choose a game first.');
    }
  }
  if (boardChanged) {
    changed = true;
    night.boardVersion = row.version + 1;
    recordResult(match);
  }
  if (!changed && (match.left || now-member.seen < HEARTBEAT_MS)) return unchanged(row) ?? reply(view());
  member.seen = Math.max(member.seen,now);
  const latest = db.dialect === 'postgres' ? 'GREATEST' : 'MAX';
  const saved = await db.prepare(`UPDATE rooms SET match_json = ?, version = version + ?,
      expires = ${latest}(expires, ?) WHERE code = ? AND host_hash = ? AND version = ? AND match_json = ? RETURNING *`)
    .bind(JSON.stringify(match),Number(changed),now+LIFETIME_MS,row.code,row.host_hash,row.version,row.match_json).first();
  if (!saved) return null;
  if (changed) db.onRoomChanged?.(saved.code, saved.version);
  // A departing member cannot receive the next round's private state.
  if (departed) return reply({...snapshot(saved,match,0,token,now,member.id),status:'closed'});
  return (!changed && unchanged(saved)) || reply(snapshot(saved,match,seat,token,now,member.id));
}

async function visitRoom(db, message, code, token, hash, now) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await db.prepare('SELECT * FROM rooms WHERE code = ? AND expires > ?')
      .bind(code, now).first();
    if (!row) return failure(404, 'not_found', 'Room not found or expired. Check the code.');

    const match = JSON.parse(row.match_json);
    // Never return a saved payload for a retired game. An old link should
    // fail like an expired room even if its database row still exists.
    if (match.night) {
      const result = await visitNight(db,row,message,match,token,hash,now);
      if (result) return result;
      continue;
    }
    if (['switch','lobby','role','claim','name','suggest','remove','rules'].includes(message.action) || message.watch === true) {
      return failure(409,'legacy','Start a new room to use game night features.');
    }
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
