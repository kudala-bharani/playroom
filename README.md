# Playroom

**30 free browser games for 1–8 players.** Play solo, pass the screen, or invite friends online. Keep one room link for the whole game night. No ads, accounts, or downloads.

**[Play now](https://kudala-bharani.github.io/playroom/)** · [Game guide](docs/games.md) · [Run locally](#run-locally) · [Testing](docs/testing.md) · [Host your own](docs/hosting.md)

[![Playroom game picker with illustrated cards, Game night, and Join room](public/playroom.png)](https://kudala-bharani.github.io/playroom/)

## Pick a game

Every game has solo, same-device, and online modes. [Try the six newest games](https://kudala-bharani.github.io/playroom/?category=new) for a group of up to eight. Curl a stone around a guard, steal a gem with a lower bid, or find a word nobody else spotted.

| Category | Games |
| --- | --- |
| [Party](https://kudala-bharani.github.io/playroom/?category=party) | Pocket Curling, Roll or Bank, Color Conquest, Gem Auction, Word Sprint, Echo Tiles, Sketch Relay, Trivia Pop, Odd Signal, In Sync |
| [Board](https://kudala-bharani.github.io/playroom/?category=board) | Tic-Tac-Toe, Four in a Row, Ludo, Chess, Dots & Boxes, Color Conquest, Mancala, Snakes & Ladders, Wild Lines, Checkers, Reversi |
| [Words](https://kudala-bharani.github.io/playroom/?category=words) | Word Sprint, Word Vault, Word Trails, Hangman |
| [Puzzles](https://kudala-bharani.github.io/playroom/?category=puzzles) | Echo Tiles, Memory Match, Sudoku, Merge 2048, Angle Quest, Brain Blitz |
| [Arcade](https://kudala-bharani.github.io/playroom/?category=arcade) | Pocket Curling, Snake, Road Rally |

**15 games support groups of four.** The ten games in Party seat up to eight online and four on one device. Ludo, Dots & Boxes, Memory Match, Snakes & Ladders, and Hangman seat up to four in either mode. All of these group games except Sketch Relay and Hangman can fill spare seats with bots.

## Invite friends

For a quick match, pick a game and choose **Play online**. To choose games together, start with **Game night**.

1. Choose **Create room**. Share the link, read out the six-character code, or let friends scan the QR code. Friends can paste either into **Join room**.
2. Up to eight people can join, including spectators. Guests can suggest games in the lobby. The host picks the game, players, and rules, including optional timers and round limits.
3. Open **Room** to see the standings, sit out the next game, or ask to play. The host can choose **Change game** without sending another invite. Wins carry over.

Keep the invite within your group. Refreshing the same tab restores your place. If you use the browser’s Back button, choose **Rejoin room** in the library. Rooms expire after two hours of inactivity. [See the game guide for timers, series, and controls.](docs/games.md)

## Play on a phone

Use your browser’s **Add to Home Screen** or **Install** option, if offered. Open Playroom from the new icon once while online and let the games download. Solo and shared-device play can then work offline while the browser keeps the saved files. Multiplayer rooms need a connection.

## Run locally

Use Node.js 24 and npm. A local server runs the interface and the multiplayer API together. No database account or environment file is needed.

```sh
git clone https://github.com/kudala-bharani/playroom.git
cd playroom
npm ci
npm run dev
```

Open the address printed by Vite, usually [localhost:5173](http://localhost:5173). To try a room, create one and open its invitation in another browser profile. Use a third profile to try **Watch instead**. The local SQLite database lives in memory and resets when you stop the server.

## Work on Playroom

```sh
npm run typecheck
npm test
npm run build
npm start
```

Stop the development server before starting the local build preview. With the preview running, use a second terminal for `npm run test:rooms` or the [muted browser checks](docs/testing.md).

| Path | What lives there |
| --- | --- |
| [`app/`](app/) | React screens, illustrations, controls, audio preferences, and room synchronization |
| [`lib/`](lib/) | Game rules, bots, puzzle generators, local saves, and server-side room logic |
| [`api/rooms.js`](api/rooms.js) | Node.js room endpoint for Neon Functions and PostgreSQL |
| [`server/`](server/) and [`db/`](db/) | Storage adapters and the shared schema |
| [`test/`](test/) and [`scripts/`](scripts/) | Rule tests, concurrent room tests, and Playwright browser checks |

Online play needs a server and shared storage. The [public site](https://kudala-bharani.github.io/playroom/) serves static files from GitHub Pages. A Neon Function runs the room API next to PostgreSQL. Live rooms use WebSockets for updates and switch to HTTP when needed. The [hosting guide](docs/hosting.md) explains how to deploy a copy, where to check free limits, and which data is stored.

## Contributing

For a bug report, include the game, play mode, browser, steps to reproduce, and what you expected. Leave out room links, player names, private words, drawings, and access tokens. For a rules change, add a regression test and try the affected game in each mode.

## License and credits

Playroom’s original code is available under the [MIT License](LICENSE). The bundled [Fredoka](public/fonts/fredoka-LICENSE.txt) and [Nunito](public/fonts/nunito-LICENSE.txt) fonts use the SIL Open Font License. The English dictionary uses a subset of [word-list](https://github.com/sindresorhus/word-list) under its [included license](public/word-list-license.txt). Invites use [qrcode.react](https://github.com/zpao/qrcode.react) with [Project Nayuki’s QR code generator](public/qr-code-license.txt). A production build emits dependency notices in `THIRD_PARTY_LICENSES.md`.
