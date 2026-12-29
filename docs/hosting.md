# Hosting Playroom

[Play now](https://kudala-bharani.github.io/playroom/) · [Back to the README](../README.md)

The [public game library](https://kudala-bharani.github.io/playroom/) runs on GitHub Pages. A Node.js 24 function on Neon handles room requests and stores matches in PostgreSQL. The two parts deploy independently. Solo and same-device games run in the browser, including when the room server is unavailable.

| Deployment | Source | Contains |
| --- | --- | --- |
| GitHub Pages | `npm run build:pages` → `build/pages/` | Static game files, illustrations, fonts, and the public API address |
| Neon Function | `npm run build:rooms` → `build/rooms/index.mjs` | Room handler, server-side game rules, and database client |
| PostgreSQL | [`db/001_rooms.sql`](../db/001_rooms.sql) | Room table and indexes |

## What stays free

The public repository uses [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and a [Neon Free](https://neon.com/docs/introduction/plans) project. Neither requires a paid domain. GitHub lists a soft bandwidth limit of 100 GB per month. Neon includes 100 database CU-hours, 1 GB of database storage, 5 GB of network transfer, and one million function invocations per project, with separate function compute limits.

An open room polls for updates, so long matches use more requests than browsing the library. Scale to zero helps when the project is idle. Check both providers’ usage dashboards before sharing the game widely. Free limits can change. Exceeding a quota can suspend the affected service.

## Publish a copy

Start with your own repository, a recent Neon CLI, Node.js 24 and npm. Run `npm ci`, `npm run typecheck`, and `npm test`. Local development needs no cloud credentials.

### 1. Create a room database

Make a dedicated Neon Free project in a [region that supports Functions](https://neon.com/docs/compute/functions/overview). The live deployment uses US East (N. Virginia) at 0.25 CU. Run [the schema](../db/001_rooms.sql) in the SQL editor as the owner. The statements allow safe reapplication.

Create an app login with no administrator privileges. Grant it schema usage and `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on `public.rooms`. Use this role’s TLS connection string for the room service. Keep owner credentials out of the app.

### 2. Deploy the server

[Link the Neon CLI](https://neon.com/docs/compute/functions/get-started) to your project and confirm the target branch. Use a secret manager to make the app role’s connection string available as `ROOMS_DATABASE_URL` in a private deployment shell. Set `PLAYROOM_ORIGIN` to the exact origin of the browser site. It includes the scheme and hostname, with no path or trailing slash.

```sh
export PLAYROOM_ORIGIN=https://your-name.github.io
npm run build:rooms

neon functions deploy rooms --src build/rooms --no-bundle \
  --config-var "PLAYROOM_ORIGIN=$PLAYROOM_ORIGIN" \
  --env "ROOMS_DATABASE_URL=${ROOMS_DATABASE_URL:?Set the app role connection string}" \
  --wait
neon functions get rooms
```

Use the function’s public invocation URL plus `/api/rooms` as the endpoint below. The deployed function uses a small shared connection pool. It requires the app role secret on Neon and ignores the automatically injected owner connection. See [Neon function deployment](https://neon.com/docs/compute/functions/deploy) and [secret handling](https://neon.com/docs/compute/functions/environment-variables).

Keep credentials out of Git, browser code, screenshots, and build logs. Never use a `VITE_` prefix for a secret. Omit the secret flag on later deployments to retain its value. Never pass an empty string.

### 3. Build the site

Replace the addresses with your own. Include the repository path and final slash in `PLAYROOM_SITE_URL`. The browser uses that path for invite links, filters, refreshes, and game files.

```sh
export PLAYROOM_SITE_URL=https://your-name.github.io/playroom/
export VITE_ROOMS_URL=https://your-function.example/api/rooms
npm run test:rooms
npm run build:pages
```

Publish **only the contents of `build/pages/`**, including `.nojekyll`, to the root of the `gh-pages` branch. Keep source code on `main`. In [Settings → Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), select **Deploy from a branch**, choose **gh-pages** and **/ (root)**, and enforce HTTPS.

### 4. Verify a release

Open the Pages URL signed out. Create a room and open the invitation in another browser. Check that both players see the same board after a move, a reload, and a rematch. Make sure invite links keep the repository path. If online rooms fail, check the origin, endpoint, deployment status, secret name, database permissions, and available quota.

Changes to `main` alone do not update these two deployments. Rebuild and publish the affected target. Changes to shared rules usually need both. Test compatibility with in-progress games before updating a live server.

## Same-origin alternative

A Node.js host such as Vercel can deploy the repository using [`vercel.json`](../vercel.json). Use the Vite preset, `npm run build`, and the `dist` output. Set a server-only `DATABASE_URL` for the app role, leave the cross-origin variables unset, and serve [`api/rooms.js`](../api/rooms.js) as a [Node.js function](https://vercel.com/docs/functions/runtimes/node-js). Keep production database credentials out of untrusted previews.

## Room data

- The browser stores sound preferences and personal records locally. The tab keeps in-progress games and its own seat credentials. On a shared device the locked Hangman puzzle can be restored after a refresh.
- Guests enter using a six-character code. The server issues a separate credential for each seat. Invite links contain the code and never include the credential. The database stores hashes of seat credentials.
- Room rows hold game state, scores, presence timestamps, and any hidden puzzle data required to play. The API returns a player view. It keeps locked Hangman words, unrevealed cards, and Sudoku solutions out of live responses.
- A room stops accepting requests after two hours of inactivity. New rooms trigger cleanup in batches of up to 64 expired rows. Expiration is an access cutoff. Physical cleanup can occur later, and the hosting providers have their own logs and retention settings.
- There is no account system or public room directory. Anyone with the invite can take an available seat. Use ordinary game words and clues and keep personal information out of them.

## How updates work

The server validates actions against the stored game, seat, round, and version. A conditional update prevents competing requests from overwriting one another. An interrupted create or join can recover the same seat with its original request ID. The client slows polling in idle or hidden tabs. Rules and room state transitions live in [`lib/rooms.js`](../lib/rooms.js).
