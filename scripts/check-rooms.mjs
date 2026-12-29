// Exercise the HTTP contract through the same endpoint a browser uses.
// Run only against a server you control. No database credentials are needed.
import assert from "node:assert/strict";

const api = new URL("/api/rooms", process.env.VITE_ROOMS_URL || process.env.PLAYROOM_URL || "http://127.0.0.1:5173");
const origin = process.env.PLAYROOM_ORIGIN;
const post = async (message) => {
  const res = await fetch(api, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/json", ...(origin && { Origin: origin, "Sec-Fetch-Site": "cross-site" }) },
    body: JSON.stringify(message),
  });
  assert.equal(res.status, 200, message.action + " returned HTTP " + res.status);
  assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  if (origin) assert.equal(res.headers.get("access-control-allow-origin"), origin);
  return res.json();
};

async function check(game, count, checkRound) {
  const host = await post({ action: "create", game, count, bots: 0 });
  const { code } = host;
  const players = [host];
  let state = host;
  async function send(seat, action, move) {
    const { version, round } = state;
    state = await post({ action, code, token: players[seat - 1].token, version, round, move });
    assert.equal(state.seat, seat);
    assert.equal(state.game, game);
    return state;
  }
  try {
    assert.equal(state.status, "waiting");
    assert.equal(code.length, 6);
    for (let seat = 2; seat <= count; seat++) {
      state = await post({ action: "join", code });
      assert.equal(state.seat, seat);
      players.push(state);
    }
    assert.equal(state.status, "playing");
    assert.equal(new Set(players.map(p => p.token)).size, count);
    await checkRound(send);
  } finally {
    assert.equal((await send(1, "leave")).status, "closed");
  }
  console.log(game + " passed with " + count + " players");
}

await check("tic", 2, async send => {
  for (const [index, move] of [0, 3, 1, 4, 2].entries()) {
    await send(1 + index % 2, "move", move);
  }
  const finished = await send(2, "sync");
  assert.equal(finished.position.winner, 1);
  assert.equal(finished.status, "ended");
  await send(1, "rematch");
  const next = await send(2, "rematch");
  assert.equal(next.round, 2);
  assert.equal(next.position.turn, 2);
});

await check("hangman", 4, async send => {
  await send(1, "move", { word: "CAT", clue: "Pet" });
  for (const [i, letter] of [..."CAT"].entries()) {
    const seat = i + 2;
    const { position } = await send(seat, "sync");
    assert.equal(position.turn, seat);
    assert.equal(position.answer, "");
    assert.ok(!("word" in position || "spots" in position));
    await send(seat, "move", letter);
  }
  const solved = await send(1, "sync");
  assert.equal(solved.status, "ended");
  assert.equal(solved.position.answer, "CAT");
});
