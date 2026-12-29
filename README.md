# Playroom

**30 free browser games for 1–8 players.** Play solo, share a screen, or invite friends online. Switch games and keep score all night with one room link. No ads, accounts, or installs.

**[Play now](https://kudala-bharani.github.io/playroom/)** · [Six new games](https://kudala-bharani.github.io/playroom/?category=new) · [Game guide](docs/games.md) · [Run locally](#run-locally) · [Host your own](docs/hosting.md)

[![Playroom’s game picker with illustrated cards, player counts, and estimated play times](public/playroom.png)](https://kudala-bharani.github.io/playroom/)

## Pick a game

- **Solo** · [Play Word Sprint](https://kudala-bharani.github.io/playroom/?game=sprint&mode=solo&seconds=0) and see how many words you can make from six letters. Take as long as you like.
- **Against three bots** · [Try Gem Auction](https://kudala-bharani.github.io/playroom/?game=auction&mode=solo&players=4&bots=3). Matching bids cancel, so a bid of 3 wins against 6, 6, and 1.
- **Two on one screen** · [Play Four in a Row](https://kudala-bharani.github.io/playroom/?game=four&mode=local) and take turns dropping discs.
- **Friends online** · [Browse party games](https://kudala-bharani.github.io/playroom/?category=party). All ten seat up to eight players online. Estimated play times range from 1 to 8 minutes.

## Invite friends

For one match, pick a game and choose **Play online**. For a whole game night, invite everyone first.

1. Open [Playroom](https://kudala-bharani.github.io/playroom/), choose **Game night**, then **Create room**.
2. Share the link or show the QR code. Friends can also paste the link or six-character code into **Join room**. Up to eight people can join, including anyone who picks **Watch instead**.
3. Guests can suggest games. As host, pick one or try **Surprise me**. Choose who plays and adjust the [timers and rounds](docs/games.md#timers-and-series).
4. Open **Room** to see wins and ties or sit out the next game. The host can select **Change game** to keep the same link and standings.

Keep the invite within your group. Anyone with the code can join while space is available. Refresh the same tab to resume, or use **Rejoin room** if you went back to the library. Rooms expire after two hours of inactivity.

## All 30 games

Every game supports solo, shared-device, and online play. The player limits depend on the game and how you play.

| Online | One device | Games |
| --- | --- | --- |
| Up to 8 | Up to 4 | Pocket Curling, Roll or Bank, Color Conquest, Gem Auction, Word Sprint, Echo Tiles, Sketch Relay, Trivia Pop, Odd Signal, In Sync |
| Up to 4 | Up to 4 | Ludo, Dots & Boxes, Memory Match, Snakes & Ladders, Hangman |
| Up to 2 | Up to 2 | Tic-Tac-Toe, Four in a Row, Chess, Mancala, Checkers, Reversi, Wild Lines, Word Vault, Word Trails, Sudoku, Merge 2048, Angle Quest, Brain Blitz, Snake, Road Rally |

You can fill empty seats with bots in 13 of the 15 games for four or more players. The two exceptions are [Sketch Relay](docs/games.md#sketch-relay), where friends guess what you draw, and [Hangman](docs/games.md#hangman), where one player picks a secret word and can add a clue.

[Party](https://kudala-bharani.github.io/playroom/?category=party) · [Board](https://kudala-bharani.github.io/playroom/?category=board) · [Words](https://kudala-bharani.github.io/playroom/?category=words) · [Puzzles](https://kudala-bharani.github.io/playroom/?category=puzzles) · [Arcade](https://kudala-bharani.github.io/playroom/?category=arcade)

## Play on a phone

Choose **Add to Home Screen** or **Install** if your browser offers it. Launch Playroom from the new icon while online and let the games finish downloading. You can then play solo or share the device offline as long as the browser keeps those files. Online rooms need a connection.

## Visitor privacy

The public site uses [Umami](docs/hosting.md#optional-analytics) to count visits and see which game people try first. Playroom keeps room codes, player names, moves and answers out of analytics. It respects Do Not Track and Global Privacy Control.

## Run locally

Use Node.js 24 and npm. The development server runs the interface and room API together with an in-memory SQLite database. You can try multiplayer without a cloud account or an environment file.

```sh
git clone https://github.com/kudala-bharani/playroom.git
cd playroom
npm ci
npm run dev
```

Open the address Vite prints, usually [localhost:5173](http://localhost:5173). Create a room and open the invite in a second browser profile. Use a third profile to try **Watch instead**. Stopping the server clears the local rooms.

## Work on Playroom

Stop the development server before starting the build preview.

```sh
npm run typecheck
npm test
npm run build
npm start
```

While the preview is running, use `npm run test:rooms` in another terminal to check room creation, rematches, and private word entry. The [testing guide](docs/testing.md) covers muted browser tests, mobile layouts, offline play, and connection recovery.

| Path | What lives there |
| --- | --- |
| [`app/`](app/) | React screens, illustrations, controls, audio preferences, and room synchronization |
| [`lib/`](lib/) | Game rules, bots, puzzle generators, local saves, and server-side room logic |
| [`api/rooms.js`](api/rooms.js) | Node.js room endpoint for Neon Functions and PostgreSQL |
| [`server/`](server/) and [`db/`](db/) | Storage adapters and the shared schema |
| [`test/`](test/) and [`scripts/`](scripts/) | Rule tests, concurrent room tests, and Playwright browser checks |

The [public site](https://kudala-bharani.github.io/playroom/) serves the game library from GitHub Pages. A Neon Function handles online rooms and stores matches in PostgreSQL. Live updates use WebSockets with an HTTP fallback. See the [hosting guide](docs/hosting.md) for deployment, free plan limits, and data storage.

## Contributing

For a bug report, include the game, play mode, browser, steps to reproduce, and what you expected. Leave out room links, player names, private words, drawings, and access tokens. For a rules change, add a regression test and try the affected game in each mode.

## License and credits

Playroom’s original code is available under the [MIT License](LICENSE). The bundled [Fredoka](public/fonts/fredoka-LICENSE.txt) and [Nunito](public/fonts/nunito-LICENSE.txt) fonts use the SIL Open Font License. The English dictionary uses a subset of [word-list](https://github.com/sindresorhus/word-list) under its [included license](public/word-list-license.txt). Invites use [qrcode.react](https://github.com/zpao/qrcode.react) with [Project Nayuki’s QR code generator](public/qr-code-license.txt). A production build emits dependency notices in `THIRD_PARTY_LICENSES.md`.
