# Hosting Playroom

[Back to the README](../README.md)

A production install needs static files, a same-origin `POST /api/rooms` endpoint and shared storage. A static host alone can serve solo and same-device games, but online rooms need the other two pieces.

The included setup uses Vercel for the Vite build and Node.js function, and Neon for PostgreSQL. For local development, `npm run dev` and `npm start` use an in-memory SQLite database. Both paths run the same game rules and room handler.

## Keep it free

For a personal, noncommercial project, use [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Neon Free](https://neon.com/pricing), and the included `vercel.app` address. No purchased domain or paid add-on is necessary. Review the [Hobby terms](https://vercel.com/legal/terms) and [Neon plan limits](https://neon.com/docs/introduction/plans) before deploying.

These plans have limits. Room clients poll the server during a match, so a busy game night uses more requests than browsing the library. Keep the database small, enable scale to zero, and watch usage in both dashboards. If a free allowance runs out, service may pause until it resets. Prices and limits can change.

## Deploy a copy

1. **Prepare the source.** Fork the repository or push a copy to your own GitHub account. Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` on Node.js 24.
2. **Create a database.** Choose a dedicated Neon Free project in US East (N. Virginia) near the configured Vercel region `iad1`. A 0.25 CU compute is enough to start. Run [`db/001_rooms.sql`](../db/001_rooms.sql) in the Neon SQL editor as the database owner. It creates one table and two indexes. Running it again is safe.
3. **Limit database privileges.** Create a non-admin login for the app with read and write access to the rooms table. It needs schema usage and `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on `public.rooms`. Use the connection string for that role. Keep TLS enabled.
4. **Configure Vercel.** Import the repository on Hobby with the Vite preset and the repository root as the project root. Use `npm run build` and the `dist` output. Vercel also deploys [`api/rooms.js`](../api/rooms.js) as a [Node.js function](https://vercel.com/docs/functions/runtimes/node-js).
5. **Add one secret.** Set `DATABASE_URL` to the app role’s connection string as a sensitive **Production** environment variable. Keep it out of Git and out of `VITE_*` variables, which are bundled for browsers. Give preview deployments their own test database if they need online rooms.
6. **Deploy and verify.** Deploy the main branch after setting the variable. Check the production address in a signed-out browser. Open an invite in a different browser and play a round. [Run the room checks](testing.md#room-check) against the address you control.

A changed environment variable applies to the next deployment. If the library loads but a room returns HTTP 503, check the deployment’s environment, Neon compute status, schema, and role permissions. The API withholds connection details from client errors. If visitors see a Vercel sign-in page, check that you shared the public production domain.

## Room data

- The browser stores sound preferences and personal records locally. The tab keeps in-progress games and its own seat credentials. On a shared device the locked Hangman puzzle can be restored after a refresh.
- Guests enter using a six-character code. The server issues a separate credential for each seat. Invite links contain the code and never include the credential. The database stores hashes of seat credentials.
- Room rows hold game state, scores, presence timestamps, and any hidden puzzle data required to play. The API returns a player view. It keeps locked Hangman words, unrevealed cards, and Sudoku solutions out of live responses.
- A room stops accepting requests after two hours of inactivity. New rooms trigger cleanup in batches of up to 64 expired rows. Expiration is an access cutoff. Physical cleanup can occur later, and the hosting providers have their own logs and retention settings.
- There is no account system or public room directory. Anyone with the invite can take an available seat. Use ordinary game words and clues and keep personal information out of them.

## How updates work

The server validates actions against the stored game, seat, round, and version. A conditional update prevents competing requests from overwriting one another. An interrupted create or join can recover the same seat with its original request ID. The client slows polling in idle or hidden tabs. Rules and room state transitions live in [`lib/rooms.js`](../lib/rooms.js).
