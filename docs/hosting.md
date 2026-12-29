# Hosting Playroom

[Play now](https://kudala-bharani.github.io/playroom/) · [Back to the README](../README.md)

The [public game library](https://kudala-bharani.github.io/playroom/) runs on GitHub Pages. A Node.js 24 function on Neon handles room requests and stores matches in PostgreSQL. The two parts deploy independently. Solo and same-device games run in the browser, including when the room server is unavailable.

| Deployment | Source | Contains |
| --- | --- | --- |
| GitHub Pages | `npm run build:pages` → `build/pages/` | Static game files, illustrations, fonts, and the public API address |
| Neon Function | `npm run build:rooms` → `build/rooms/index.mjs` | Room handler, server-side game rules, and database client |
| PostgreSQL | [`db/001_rooms.sql`](../db/001_rooms.sql) | Room table and indexes |

## What stays free

You can host a copy on [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and a [Neon Free](https://neon.com/docs/introduction/plans) project with the addresses those services provide. Check current bandwidth, storage, compute, and function limits before inviting a large group.

Each connected player and spectator polls for room updates. More open tabs and longer matches use more requests. Live drawing also sends strokes as the artist works. Monitor both providers’ usage dashboards. Exceeding a quota can suspend the affected service.

## Publish a copy

Start with your own repository, a recent Neon CLI, Node.js 24 and npm. Run `npm ci`, `npm run typecheck`, and `npm test`. Local development needs no cloud credentials.

### 1. Create a room database

Make a dedicated Neon Free project in a [region that supports Functions](https://neon.com/docs/compute/functions/overview). Run [the schema](../db/001_rooms.sql) in the SQL editor as the owner. The statements allow safe reapplication.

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

Open the Pages URL signed out. Start a game night and open the invitation in another browser. Check that both players see the same board after a move, a reload, and a rematch. Watch from a third profile and verify that private prompts stay hidden. Change games and confirm that the invite still works, the URL keeps the repository path, and the standings carry over.

If online rooms fail, check the origin, endpoint, deployment status, secret name, database permissions, and available quota.

Changes to `main` alone do not update these two deployments. Rebuild and publish the affected target. Changes to shared rules usually need both. Test compatibility with in-progress games before updating a live server.

## Optional analytics

Local development and standard builds leave analytics off. To enable [Umami Cloud](https://docs.umami.is/docs/api/sending-stats) for a Pages release, export `PLAYROOM_UMAMI_WEBSITE_ID` with your public website UUID before running `npm run build:pages`. Keep API keys private. Omit the variable and rebuild to turn analytics off.

- Only the configured origin and base path send analytics. When several apps share a hostname, filter **Path** by the exact base path, including its trailing slash (for example, `/playroom/`). Each app still draws from the same website quota.
- Each page load can send one pageview and one `playroom_first_game` event with a game ID and mode (`solo`, `local` or `online`). The first board opened or resumed counts. Waiting rooms and spectator seats do not count as playing. Reloading starts a new page load.
- The browser sends the site path, referring origin, language, screen size and short UTM labels. Invitations omit all query parameters. Playroom sends no room codes, player names, moves, prompts or answers to Umami. The browser makes a direct request without cookies or a third-party script.
- Playroom skips analytics offline, when storage is blocked, or when Do Not Track, Global Privacy Control or the `umami.disabled` local storage flag is set. Blocking Umami leaves gameplay available.

## Same-origin alternative

A Node.js host such as Vercel can deploy the repository using [`vercel.json`](../vercel.json). Use the Vite preset, `npm run build`, and the `dist` output. Set a server-only `DATABASE_URL` for the app role, leave the cross-origin variables unset, and serve [`api/rooms.js`](../api/rooms.js) as a [Node.js function](https://vercel.com/docs/functions/runtimes/node-js). Keep production database credentials out of untrusted previews.

## Installed app

The web manifest, controller icons and generated `offline.js` live under the site’s base path. Serve the built files over HTTPS or localhost. The installed app registers the worker so it can open the library, fonts and game modules offline. Opening a regular browser tab does not initiate the full download. The worker only caches a fixed list of public files. It skips API calls, query strings and room invitations, and uses the clean start page as the offline navigation fallback. Close all open Playroom windows to finish activating a new offline version.

## Live updates

On Neon, the same `/api/rooms` endpoint supports [WebSockets](https://neon.com/docs/compute/functions/websockets). A room only opens the connection when the server advertises support. Moves, invitations and host commands still use normal HTTP requests. An authenticated socket carries read requests and the same seat-specific responses as HTTP. A committed change sends nearby clients a version number so they can request a fresh view immediately. No room code or credential is sent in the socket URL.

A regular read also catches missed updates across server instances. On a blocked or dropped connection the client falls back to HTTP while it reconnects. The Pages build allows connections to the site, the configured API origin and its matching socket address. Enabling analytics also allows requests to `https://gateway.umami.is/api/send`. On a host without socket support no extra configuration is needed.

## Room data

- The browser stores sound preferences and personal records locally. The tab keeps unfinished games and its room credential. Shared-device saves can include secret words, clues, and drawings.
- The invite link carries a six-character room code. QR codes are generated in the browser from that same link. Each member gets a separate credential that stays with them as they switch games or watch. The database stores credential hashes.
- Room rows hold display names, presence timestamps, game suggestions, standings, recent results, and the current game state. Depending on the game, that state can include drawings, clues, votes, private answers, and hidden puzzle data.
- The server sends a view for each player or spectator. For example, an online Sketch Relay artist sees the word while others get the drawing and hints. The reveal shows the answer to the room.
- Rooms expire after two hours of inactivity. New rooms trigger cleanup in batches of up to 64 expired rows. Physical cleanup can happen later. Hosting providers have their own logs and retention settings.
- There are no accounts or public room listings. Anyone with the invite can join while there is space. Keep personal information out of names, clues, and drawings.

## How updates work

The server checks room membership, the active game, the assigned seat, and the round before accepting a move. Switching games starts a new stage so late moves from the previous game cannot affect the next one. A conditional update prevents competing requests from overwriting one another. An interrupted create or join can recover the same seat with its original request ID. The client slows polling in idle or hidden tabs. See [`lib/rooms.js`](../lib/rooms.js) for requests and game transitions and [`lib/night.js`](../lib/night.js) for membership and standings.
