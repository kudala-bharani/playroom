# Playroom

**20 browser games for 1–4 players.** Play a quick round on your own, pass the screen to a friend, or share a room link. No ads, accounts, or downloads.

**[Play now](https://kudala-bharani.github.io/playroom/)** · [Game guide](docs/games.md) · [Run locally](#run-locally) · [Testing](docs/testing.md) · [Host your own](docs/hosting.md)

[![Playroom game picker showing illustrated game cards and the Join room button](public/playroom.png)](https://kudala-bharani.github.io/playroom/)

## Pick a game

Every game supports solo, same-device, and online play. In Road Rally two friends race the same course. In Sudoku they take turns on a shared grid, scoring extra points for finishing a row, column, or box. In multiplayer Hangman one player secretly picks the word and the others guess it.

| Category | Games |
| --- | --- |
| [Board](https://kudala-bharani.github.io/playroom/?category=board) | Tic-Tac-Toe, Four in a Row, Ludo, Chess, Dots & Boxes, Mancala, Snakes & Ladders, Wild Lines, Checkers, Reversi |
| [Words](https://kudala-bharani.github.io/playroom/?category=words) | Word Vault, Word Trails, Hangman |
| [Puzzles](https://kudala-bharani.github.io/playroom/?category=puzzles) | Memory Match, Sudoku, Merge 2048, Angle Quest, Brain Blitz |
| [Arcade](https://kudala-bharani.github.io/playroom/?category=arcade) | Snake, Road Rally |

**Bringing three or four people?** Choose Ludo, Dots & Boxes, Memory Match, Snakes & Ladders, or Hangman. The first four can also fill spare seats with bots. The other 15 games seat two people in multiplayer.

## Invite a friend

1. Pick a game, choose **Play online**, and create a room.
2. Send the link or share the six-character code. Friends can paste either into **Join room**.
3. Keep the tab open. Refreshing it restores your seat. After a round, everyone can vote to **Play again**.

Share an invite only with your group. Anyone with the code can take an open seat. Rooms expire after two hours of inactivity. [See the rules and controls for each game.](docs/games.md)

## Run locally

Use Node.js 24 and npm. A local server runs the interface and the multiplayer API together. No database account or environment file is needed.

```sh
git clone https://github.com/kudala-bharani/playroom.git
cd playroom
npm ci
npm run dev
```

Open the address printed by Vite, usually [localhost:5173](http://localhost:5173). To try a room, create one and open its invitation in a second browser window or a separate browser profile. The local SQLite database lives in memory and resets when you stop the server.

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

Online play needs a server and shared storage. The [public site](https://kudala-bharani.github.io/playroom/) serves static files from GitHub Pages. A Neon Function runs the room API next to PostgreSQL. The [hosting guide](docs/hosting.md) explains how to deploy a copy, what the free limits cover, and which data is stored.

## Contributing

For a bug report, include the game, play mode, browser, steps to reproduce, and what you expected. Leave out room links, private words, and access tokens. For a rules change, add a regression test and try the affected game in each mode.

## License and credits

Playroom’s original code is available under the [MIT License](LICENSE). The bundled [Fredoka](public/fonts/fredoka-LICENSE.txt) and [Nunito](public/fonts/nunito-LICENSE.txt) fonts use the SIL Open Font License. The English dictionary uses a subset of [word-list](https://github.com/sindresorhus/word-list) under its [included license](public/word-list-license.txt). A production build emits dependency notices in `THIRD_PARTY_LICENSES.md`.
