// Room membership lasts across boards. The immutable member ID is deliberately
// unrelated to a numbered game seat. A person can watch one game, take a new
// color next game, and keep the same record without sharing their credential.
import { roomLimit } from './gameOptions.js';
import { secretWinners } from './secretWord.js';

export const ONLINE_MS = 30_000;

export function safeName(name) {
  if (typeof name !== 'string') return '';
  const clean = Array.from(name.normalize('NFC').replace(/[^\p{L}\p{N}\p{M} ._'-]/gu, '').replace(/\s+/g,' ').trim()).slice(0,14).join('').trim();
  if (!/[\p{L}\p{N}]/u.test(clean) || /^(?:you|bot(?: ?\d+)?|computer)$/i.test(clean)) return '';
  return clean;
}

function uniqueName(night, name, id) {
  const used = value => night.members.some(p => p.id !== id && p.name.toLowerCase() === value.toLowerCase());
  const clean = safeName(name);
  if (clean && !used(clean)) return clean;
  let index = id;
  while (used('Player ' + index)) index++;
  return 'Player ' + index;
}

export function addMember(night, hash, now, name, watch) {
  if (night.members.length >= roomLimit) return null;
  const id = night.nextId++;
  const member = { id, name:uniqueName(night, name, id), hash, seen:now, watch,
    wins:0, draws:0, played:0 };
  night.members.push(member);
  return member;
}

export function newNight(hash, now, name, humans, lobby) {
  const night = { members:[], nextId:1, host:1, seats:Array(humans).fill(null),
    lobby, keep:lobby, stage:1, history:[], completed:0, boardVersion:1 };
  addMember(night, hash, now, name, false);
  if (humans) night.seats[0] = 1;
  return night;
}

export function nightHumans(night) {
  return night.seats.map(id => night.members.find(person => person.id === id) ?? null);
}

export function nightView(night, me, now) {
  const { host, lobby, stage, history, completed, seats, keep, members } = night;
  return { host, me, lobby, stage, history, completed, seats, keep,
    members:members.map(({id,name,seen,watch,wins,draws,played,suggestion}) => ({
      id,name,watch,wins,draws,played,suggestion,online:now - seen < ONLINE_MS,
    })),
  };
}

export function recordResult(match) {
  const { night, position, round } = match;
  if (!night || night.lobby || (!position.winner && !position.draw) || match.recorded === round) return;
  match.recorded = round;
  const winners = position.game === 'hangman' && 'phase' in position ? secretWinners(position)
    : position.winners?.length ? position.winners : position.winner ? [position.winner] : [];
  // Games with points can end in a tie for first above other players.
  // A plain two-player draw still counts for both sides.
  const points = position.draw && Array.isArray(position.points) && position.points.length === match.rematch.length
    ? position.points : null;
  const best = points ? Math.max(...points) : null;
  const names = [];
  let bots = 0;
  for (let i = 0; i < match.rematch.length; i++) {
    const player = night.members.find(p => p.id === night.seats[i]);
    const won = winners.includes(i+1);
    if (player) {
      player.played++;
      if (won) player.wins++;
      else if (!winners.length && (!points || points[i] === best)) player.draws++;
    }
    if (!player) bots++;
    if (won) names.push(player?.name ?? 'Bot '+bots);
  }
  night.completed++;
  night.history.unshift({game:position.game, names, number:night.completed, timeout:!!match.timedOut});
  night.history.length = Math.min(10, night.history.length);
}

// Promote a group back into its lobby without retaining anything private from
// a previous board. A new stage invalidates late moves, even on the same game.
export function toLobby(match) {
  const { night } = match;
  Object.assign(night, { seats:[], stage:night.stage+1, lobby:true, keep:true });
  for (const key of Object.keys(match)) if (key !== 'night') delete match[key];
  Object.assign(match, {position:{game:'lobby',turn:0}, round:0, scores:[], rematch:[], left:0});
}

export function removeMember(match, member, now) {
  const { night } = match;
  night.members = night.members.filter(p => p.id !== member.id);
  if (member.id === night.host) {
    night.host = night.members.toSorted((a,b) => Number(now-a.seen >= ONLINE_MS)-Number(now-b.seen >= ONLINE_MS) ||
      Number(a.watch)-Number(b.watch) || b.seen-a.seen)[0]?.id ?? 0;
  }
}

// A host may select willing players in any order. Watching never grants a
// player seat until the watcher opts in and the host starts a fresh board.
export function eligible(night, lineup, now) {
  return Array.isArray(lineup) && lineup.length >= 2 && lineup.length <= roomLimit &&
    new Set(lineup).size === lineup.length &&
    lineup.every(id => night.members.some(p => p.id === id && !p.watch && (p.id === night.host || now - p.seen < ONLINE_MS)));
}
