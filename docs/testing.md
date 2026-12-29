# Testing Playroom

[Back to the README](../README.md)

Use Node.js 24. From a clean checkout, install the locked dependencies and run the fast checks first.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm start
```

The tests use Node’s built-in runner and SQLite. They cover rule validation, bots, puzzle generation, saved games, room expiry, simultaneous moves, spectator permissions, timers, and hidden information. The build preview runs the real room handler against an empty database. Leave the preview running and use another terminal for the following checks.

The eight-player game night in `test/groupNight.test.js` plays all six new games to completion on one link. It rotates seats, submits moves concurrently, checks each person’s standings, and tries to submit a late move from the previous game.

## Room check

```sh
npm run test:rooms
```

This creates and closes two rooms. It plays a winning Tic-Tac-Toe line, starts a rematch, and uses four different seats to set and solve a secret Hangman word. It needs neither a browser nor database access.

The default server is `http://127.0.0.1:5173/`. Use `PLAYROOM_URL` for a different local address. For a separate room server you control, specify the full endpoint and the browser origin below. This also checks the cross-origin response headers. Run the larger browser suites locally to avoid consuming hosting quotas.

```sh
PLAYROOM_ORIGIN=https://your-name.github.io \
VITE_ROOMS_URL=https://your-function.example/api/rooms \
npm run test:rooms
```

## Browser checks

Install Google Chrome. The Playwright scripts run headless with gameplay muted. Start with the library and the game you changed.

| Command | Coverage |
| --- | --- |
| `npm run test:library` | Filters, keyboard use, layout, navigation, and recovery after a failed game download |
| `npm run test:offline` | Installed mode, offline solo and shared-device play for every game, and a clean cache after reconnecting |
| `npm run test:night` | Invitations, player rotation, rules, standings across games, and a change of host |
| `npm run test:watch` | One spectator following a room through the library, touch layouts, and read-only controls |
| `npm run test:mobile` | Touch targets, short screens, rotation during a run, and Hangman keyboard entry |
| `npm run test:curling` | Touch and keyboard aim, collisions, turn order, timeouts, reconnects, and rematches |
| `npm run test:bank` | Protected points, automatic banking, private turns, lost replies, and rematches |
| `npm run test:conquest` | Captures, bot turns, timeouts, saved boards, and spectators |
| `npm run test:auction` | Hidden bids, tied amounts, wallets, timeouts, reconnects, and rematches |
| `npm run test:sprint` | Swiping, typing, bot and solo scores, shared-screen privacy, and eight independent clients |
| `npm run test:echo` | Visible flashes, keyboard and touch recall, individual playback, timers, and spectators |
| `npm run test:sketch` | Solo tracing, drawing tools, private handoffs, live strokes, a late spectator, and retries |
| `npm run test:trivia` | Trivia Pop questions, choices, and scoring |
| `npm run test:social` | Odd Signal and In Sync, bots, private choices, handoffs, timers, and mobile keyboards |
| `npm run test:browser` | Tic-Tac-Toe and Four in a Row |
| `npm run test:tabs` | Lost responses and two tabs in one browser profile |
| `npm run test:ludo` | Pawn choices, human and bot lineups, invitations, retries, and scoring |
| `npm run test:strategy` | Chess and Dots & Boxes |
| `npm run test:pocket` | Mancala and Memory Match |
| `npm run test:arcade` | Snake and Sudoku |
| `npm run test:words` | Word Vault and Word Trails |
| `npm run test:hangman` | Word entry, handoff, 2–4 players, hidden answers, and rematches |
| `npm run test:quiz` | Solo Hangman, Angle Quest, and Brain Blitz |
| `npm run test:ladders` | Snakes & Ladders |
| `npm run test:lines` | Wild Lines |
| `npm run test:discs` | Checkers and Reversi |
| `npm run test:rally` | Road Rally and Merge 2048 |

Some checks expect the split files from `npm run build`. Use `npm start` for those checks. Set `SCREENSHOTS=test-results` to save captures locally. Review captures before sharing them. They can contain invitations, player names, drawings, or secret prompts.

## Connection recovery

To check live updates, run a separate local preview with the WebSocket adapter enabled. Stop any earlier preview on the same port first.

```sh
PLAYROOM_LIVE=1 npm start
```

In another terminal run `npm run test:live`. This plays a two-browser game, interrupts one socket, continues over HTTP and verifies that the restored connection keeps every move. The default preview uses HTTP for the other browser checks so they can exercise lost responses, retries and fallback behavior directly.

## Mobile and longer games

For mobile WebKit coverage and longer Ludo runs, use the following commands in a POSIX shell. The full matches play through real rolls and can take several minutes.

```sh
npx playwright-core install webkit
WEBKIT=1 npm run test:library
WEBKIT=1 npm run test:night -- mobile
WEBKIT=1 npm run test:mobile -- rotation keyboard
WEBKIT=1 npm run test:sketch -- online
WEBKIT=1 npm run test:ludo -- layout full four
```

The `full` case seats two people and two bots. The `four` case uses four people. Both compare the final boards and vote for a rematch.
