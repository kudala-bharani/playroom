import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleRoomRequest } from '../lib/rooms.js';

export const url = 'https://playroom.test/api/rooms';
const migrations = new URL('../db/', import.meta.url);
const schema = readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()
  .map(f => readFileSync(new URL(f, migrations), 'utf8')).join('\n');

// Run the production SQL and migrations against SQLite. A barrier after SELECT
// forces two concurrent requests to act on the very same row version.
export function fixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  t.after(() => sqlite.close());

  let onRead;
  function race() {
    let count = 0;
    const { promise, resolve } = Promise.withResolvers();
    onRead = () => {
      if (++count === 2) {
        onRead = undefined;
        resolve();
      }
      return promise;
    };
  }
  const db = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...args) {
          return {
            async run() { return statement.run(...args); },
            async first() {
              const row = statement.get(...args);
              if (onRead && sql.startsWith('SELECT * FROM rooms WHERE code')) await onRead();
              return row ?? null;
            },
          };
        },
      };
    },
  };
  async function post(message, expected = 200) {
    const response = await handleRoomRequest(new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(message),
    }), db);
    assert.match(response.headers.get('cache-control'), /no-store/);
    const body = await response.json();
    if (expected !== null) assert.equal(response.status, expected, body.message);
    return body;
  }
  const create = (game = 'tic') => post({ action: 'create', game });
  const join = (code) => post({ action: 'join', code });
  return { sqlite, db, post, create, join, race };
}

export function command({ code, token, version, round }, action = 'sync', move) {
  return { action, code, token, version, round, move };
}

export async function game(t, name = 'tic') {
  const f = fixture(t);
  const host = await f.create(name);
  const guest = await f.join(host.code);
  const players = [host, guest];
  const sync = seat => f.post(command(players[seat - 1]));
  const play = async moves => {
    let current = await sync(1);
    for (const move of moves) {
      const actor = players[current.position.turn - 1];
      current = await f.post({ ...command(actor, 'move', move), version: current.version });
    }
    return current;
  };
  return { ...f, host, guest, sync, play };
}
