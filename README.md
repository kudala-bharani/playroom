# Playroom

**30 free browser games for 1–8 players.** Start with a two-player chess match, let six friends watch, then bring everyone into Sketch Relay. One invite covers the whole night and keeps everyone’s score. No ads, accounts, or installs.

**[Open Playroom](https://kudala-bharani.github.io/playroom/)** · [Six new games](https://kudala-bharani.github.io/playroom/?category=new) · [Game guide](docs/games.md) · [Run locally](#run-locally) · [Host your own](docs/hosting.md)

![A player chooses Pocket Curling from the game library and wins a solo match](docs/preview.webp)

[View the game picker](public/playroom.png) · [Read the build notes](https://bharani-kudala.me/projects/playroom/)

## Try a round

**Can a bid of 3 beat two bids of 6?** Open [Gem Auction for four on one device](https://kudala-bharani.github.io/playroom/?game=auction&mode=local&players=4&bots=0&level=medium). Take all four turns yourself. Lock in **3**, **6**, **6**, then choose **Save +2** and confirm. The two sixes cancel. The first player gets the gem for three coins and the last player finishes the round with fourteen.

| Who’s playing? | Start a game |
| --- | --- |
| Just you | [Word Sprint](https://kudala-bharani.github.io/playroom/?game=sprint&mode=solo&seconds=0) gives you six letters and unlimited time. |
| You and three bots | [Gem Auction](https://kudala-bharani.github.io/playroom/?game=auction&mode=solo&players=4&bots=3) lets you try the same trick against opponents who bid before you do. |
| Two on one screen | Take turns dropping discs in [Four in a Row](https://kudala-bharani.github.io/playroom/?game=four&mode=local). |
| Friends online | All ten [party games](https://kudala-bharani.github.io/playroom/?category=party) have room for eight. |

## Invite friends

For a single match, pick a game and choose **Play online**. For a whole game night, invite everyone first.

1. Open [Playroom](https://kudala-bharani.github.io/playroom/) and choose **Game night → Create room**.
2. Share the link or QR code. Friends can also paste the link or six-character code into **Join room**. The eight spots include anyone who picks **Watch instead**.
3. Guests can suggest games. As host, pick one or try **Surprise me**. Choose who plays and set the [timers and rounds](docs/games.md#timers-and-series).
4. Open **Room** to check standings or sit out. The host can choose **Change game** to rotate players and keep the same link.

Anyone with the invite can join while there’s space. Refresh the same tab to resume or choose **Rejoin room** from the library. Rooms expire after two hours of inactivity.

## All 30 games

Every game supports solo, shared-device, and online play. The player limits depend on the game and how you play.

| Online | One device | Games |
| --- | --- | --- |
| Up to 8 | Up to 4 | Pocket Curling, Roll or Bank, Color Conquest, Gem Auction, Word Sprint, Echo Tiles, Sketch Relay, Trivia Pop, Odd Signal, In Sync |
| Up to 4 | Up to 4 | Ludo, Dots & Boxes, Memory Match, Snakes & Ladders, Hangman |
| Up to 2 | Up to 2 | Tic-Tac-Toe, Four in a Row, Chess, Mancala, Checkers, Reversi, Wild Lines, Word Vault, Word Trails, Sudoku, Merge 2048, Angle Quest, Brain Blitz, Snake, Road Rally |

You can fill empty seats with bots in 13 of the 15 games for four or more players. The two exceptions are [Sketch Relay](docs/games.md#sketch-relay), where friends guess what you draw, and [Hangman](docs/games.md#hangman), where one player picks a secret word and can add a clue.

[Party](https://kudala-bharani.github.io/playroom/?category=party) · [Board](https://kudala-bharani.github.io/playroom/?category=board) · [Words](https://kudala-bharani.github.io/playroom/?category=words) · [Puzzles](https://kudala-bharani.github.io/playroom/?category=puzzles) · [Arcade](https://kudala-bharani.github.io/playroom/?category=arcade)

## How one room handles 30 games

The [React app](app/page.tsx) runs solo and shared-device games in the browser. Online, the [room handler](lib/rooms.js) checks each move against the game rules and returns a view for the person asking.

```mermaid
flowchart TD
    App["React game screen"] -->|Solo or shared| Local["Rules in the browser"]
    App -->|Online moves over HTTP| Room["Room handler and game rules"]
    Room <-->|Hosted| PG[("Neon PostgreSQL")]
    Room <-->|Local development| SQL[("In-memory SQLite")]
    Room --> View["Player or spectator view"]
    View -->|WebSocket or HTTP| App
```

- **Whose win was it?** [Room members](lib/night.js) keep their IDs across games. Seats can change between games, so the score follows the player even after they sit out.
- **What if two bids arrive together?** The server saves a change only if the room still matches the version it read. If another bid won the race, the server reads the latest state and checks the move again. Changing games also advances a stage number so a late move from the last game gets rejected.
- **Who can see the bids?** [Gem Auction](lib/auction.js) sends each player their own bid and a list of who’s ready. Spectators see no amounts until the reveal. The [live connection](lib/roomUpdates.ts) carries updates and reads. If it drops, the browser can still read the same view over HTTP.

GitHub Pages serves the library. A [Neon Function](api/rooms.js) handles online rooms. The [hosting guide](docs/hosting.md) covers deployment, service limits, and the [data stored in a room](docs/hosting.md#room-data).

## Offline play and privacy

On a phone, choose **Add to Home Screen** or **Install** if available. Launch the new icon while online and let the games download. Solo and shared-device games work offline while the browser keeps those files. Online rooms require a connection.

The public site uses [Umami](docs/hosting.md#optional-analytics) to count visits and see which game people try first. Playroom keeps room codes, names, moves, and answers out of analytics and respects Do Not Track and Global Privacy Control.

## Run locally

Use Node.js 24 and npm. The development server runs the interface and room API together with an in-memory SQLite database. You can try multiplayer without a cloud account or an environment file.

```sh
git clone https://github.com/kudala-bharani/playroom.git
cd playroom
npm ci
npm run dev
```

Open the address Vite prints, usually [localhost:5173](http://localhost:5173). Create a room and open the invite in a second browser profile. Use a third profile to try **Watch instead**. Stopping the server clears the local rooms.

### Check a change

Stop the development server before starting the preview.

```sh
npm run typecheck
npm test
npm run build
npm start
```

The [eight-player test](test/groupNight.test.js) finishes six games on one link, rotates seats, submits simultaneous moves, and checks everyone’s record. The [auction tests](test/auction.test.js) cover the four bids above and what spectators see.

With the preview running, use `npm run test:rooms` in another terminal to check room creation, rematches, and private word entry. The [testing guide](docs/testing.md) covers muted browser tests, mobile layouts, offline play, and connection recovery.

## Contributing

For a bug report, include the game, play mode, browser, steps to reproduce, and what you expected. Leave out room links, player names, private words, drawings, and access tokens. For a rules change, add a regression test and try the affected game in each mode.

## License and credits

Playroom’s original code is available under the [MIT License](LICENSE). The bundled [Fredoka](public/fonts/fredoka-LICENSE.txt) and [Nunito](public/fonts/nunito-LICENSE.txt) fonts use the SIL Open Font License. The English dictionary uses a subset of [word-list](https://github.com/sindresorhus/word-list) under its [included license](public/word-list-license.txt). Invites use [qrcode.react](https://github.com/zpao/qrcode.react) with [Project Nayuki’s QR code generator](public/qr-code-license.txt). A production build emits dependency notices in `THIRD_PARTY_LICENSES.md`.
