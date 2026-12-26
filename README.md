# Chess Variants

A vanilla JS progressive web app implementing chess variants with real-time multiplayer and local bot play.

**Play now at [druewilding.com/chess](https://www.druewilding.com/chess/)**

## Variants

### Ice Skate Chess

Sliding pieces (bishop, rook, queen) must travel the maximum possible distance; they cannot stop early.

![Ice Skate Chess](assets/images/ice-skate-chess.webp)

### Angry Chess

Players may capture their own pieces (except the king).

![Angry Chess](assets/images/angry-chess.webp)

### Risky Chess

Like regular chess, except there is no check or checkmate. Kings can be captured like any other piece. Usually the game ends when a king is captured, and the winner is whoever has the most points from captured pieces. The implementation also treats K-vs-K as insufficient material (a draw), and some rule-based endings can still award a win on points.

![Risky Chess](assets/images/risky-chess.webp)

### Dark Chess

Standard chess, but the board is shrouded in darkness. Tap a piece to shine a torch and reveal enemies in its path.

![Dark Chess](assets/images/dark-chess.webp)

### Superchess

The same as standard chess, until you get to promotion, at which point you can claim an Amazon, a powerful piece combining the abilities of both a queen and a knight.

![Superchess](assets/images/superchess.webp)

### Guilty Chess

Like regular chess, except a piece that makes a capture becomes guilty, marked with a red-and-white chip. A guilty piece can't capture anything, so it can't give check either, but it still moves as usual. Bishops absolve guilty pieces of either colour: moving a bishop next to them absolves them at once; if a guilty piece moves next to a bishop, it will be absolved if it stays next to the same bishop throughout its side's next turn. (Its chip dims while it waits.) A bishop that captures clears its own conscience the same way, after its side's next turn. A king can legally move into the path of an opposing guilty piece, but absolving the piece will cause a check. Inspired by [Bardelo Bardalini's Remorse Chess](https://www.instagram.com/reels/DfyHL-VRv8s/), with rules worked out with Luna.

![Guilty Chess](assets/images/guilty-chess.webp)

### Greedy Chess

Like regular chess, except when a piece captures, it can become the piece it took: a pawn that takes a queen can be a queen straight away. You choose each time, even when the captured piece is worth less than yours. Kings can capture but always stay kings, and a pawn that captures its way to the last rank promotes as usual. Luna's idea.

![Greedy Chess](assets/images/greedy-chess.webp)

### Level-Up Chess

Like regular chess, except pieces can level up by capturing. A piece's first capture earns it a ★1 marker, and when it captures again, it can move up a level: a pawn becomes a bishop or a knight, then a rook, then a queen, and finally an Amazon. You choose each time: without levelling up, the marker goes up to ★2 and so on, and the piece can level up on a later capture. A piece that levels up, or a pawn that promotes, starts counting again from nothing. Kings can capture, but never level up. Luna's idea.

![Level-Up Chess](assets/images/level-up-chess.webp)

### Damage Chess

Like regular chess, except stronger pieces can survive an attack. The red heart on each piece shows its hit points, which are also the damage it does: a pawn has 1, a knight or a bishop 2, a rook 3 and a queen 4. If a piece attacks one with more hit points than it has, it stays where it is and damages it instead of taking it. Otherwise, it takes it as usual. A damaged piece's heart drains, and it hits more weakly too: a queen with 1 hit point left only does 1 damage. Kings take anything in one go. Check and checkmate work as normal, but damaging the piece that's giving check doesn't stop it. A pawn that damages a piece on the last rank stays where it is, so it doesn't promote. Luna's idea.

![Damage Chess](assets/images/damage-chess.webp)

### Gladiator Chess

Level-Up Chess and Damage Chess in one. Pieces have hit points (an Amazon has 5) and damage each other as in Damage Chess, and earn a ★ for each piece they take, as in Level-Up Chess. Damaging a piece doesn't earn one. A piece that already has a ★ can level up when it takes another, which uses up its ★s and brings it back to full health: a knight with 1 hit point left becomes a rook with 3. So it can be worth saving them until a piece is hurt. Luna's idea.

![Gladiator Chess](assets/images/gladiator-chess.webp)

### Pawn Storm Chess

Like regular chess, except each side starts with 16 pawns: a second row in front of the usual one. Any pawn can move two squares on its first move, from either row, if there's space. A pawn that steps up from the back row to the front one has had its first move. En passant works from both rows.

![Pawn Storm Chess](assets/images/pawn-storm-chess.webp)

### Chess960

All variants have a **Chess960** (Fischer Random) mode, where the back rank pieces are shuffled into one of 960 possible starting positions.

![Chess960](assets/images/chess-960.webp)

## Features

- Real-time multiplayer via Firebase Realtime Database
- Bot opponent with adjustable difficulty
- Push notifications for your opponent's move
- Works offline: the home page and bot games, once you've visited the site (playing a friend needs a connection)
- Snapshot replay — step through any move in the game history
- Share a finished game — "Share game" makes a link anyone can open to step through it, bot games included
- Past games — your last 10 finished games in this browser, to watch again and share (linked from the footer)
- Your games — the home page lists your games in progress, with whose move it is
- Bot games are saved in the browser, so you can carry on where you left off
- Auto, light and dark themes — Auto follows your system setting

## Tech Stack

- Vanilla JS, HTML, CSS — no build step
- Firebase Realtime Database (multiplayer sync) and Cloud Functions (push notifications)
- Hosted on GitHub Pages

## Project Structure

| File                 | Responsibility                                                              |
| -------------------- | --------------------------------------------------------------------------- |
| `index.html`         | Home — new game form, rules for the chosen variant, join a game             |
| `past-games.html`    | Your last 10 finished games, each opening its replay                        |
| `game.html`          | Gameplay — board, move history, bot AI, Firebase sync                       |
| `js/variants.js`     | Every variant's name, tagline, colour, rules, screenshot and icon           |
| `js/chess-engine.js` | Rules engine — move generation, legality, check/checkmate                   |
| `js/chess-ui.js`     | Board rendering — piece display, selection, animation                       |
| `js/game-manager.js` | Firebase — game creation, real-time sync, draw offers                       |
| `js/replay.js`       | Links to finished games, for sharing them                                   |
| `js/past-games.js`   | Keeps your last 10 finished games in local storage                          |
| `css/style.css`      | Site styles, on top of [klods-css](https://www.npmjs.com/package/klods-css) |
| `functions/index.js` | Cloud Function — FCM push notifications                                     |

### Adding a variant

1. Add an entry to `VARIANTS` in `js/variants.js`. Its `id` (e.g. `mirror`) becomes the engine's flag for it (`this.mirror`, set with `new ChessEngine({ mirror: true })` and saved with the game). The home page, game page, breadcrumb, colours and rules all come from it, and every variant gets a Chess960 version for free.
2. Add the rule to `js/chess-engine.js` behind that flag, and list it in the comment at the top. A rule about which pieces can capture what goes in `landing()`, which every piece's moves use. Pieces are never changed in place: to change one, put a new object on its square.
3. Add its screenshot and icon: add both to `scripts/screenshots.js` and run `npm run screenshots -- <name>`, then `npm run screenshots -- og` for the share image, which lists every variant (see `.claude/skills/screenshots/SKILL.md`).
4. Add tests in `tests/`.

## Testing

### Unit tests (Vitest)

Tests are written with [Vitest](https://vitest.dev/) and live in the `tests/` directory. They cover standard chess and every variant.

```bash
npm test            # single run
npm run test:watch  # watch mode
```

| File                       | What's tested                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `tests/standard.test.js`   | Captures, castling, en passant, promotion, stalemate, notation, draws              |
| `tests/angry.test.js`      | Friendly captures, capture accounting, `*` notation, checkmate cases               |
| `tests/dark.test.js`       | Rules parity with standard, Scholar's mate, castling, en passant                   |
| `tests/iceskate.test.js`   | Forced maximum slide, check-blocking exception, captures                           |
| `tests/superchess.test.js` | Amazon promotion, amazon movement (queen + knight), checkmate                      |
| `tests/risky.test.js`      | No check/pin rules, king capture, point scoring, castling through check, notation  |
| `tests/greedy.test.js`     | Becoming the captured piece, when there's a choice, captures and material, sharing |
| `tests/levelup.test.js`    | Counting captures, levelling up, promotion, draws, sharing                         |
| `tests/damage.test.js`     | Hitting and taking, check, pawns on the last rank, castling, draws, sharing        |
| `tests/gladiator.test.js`  | Damage and levelling up together, healing, check, bishops' draws, sharing          |
| `tests/pawnstorm.test.js`  | The two rows of pawns, first moves from each, en passant, saving, sharing          |
| `tests/guilty.test.js`     | Becoming guilty, what a guilty piece can't do, absolving by bishops                |
| `tests/variants.test.js`   | The variant list, and checks every variant gets (opening, saving, Chess960)        |
| `tests/past-games.test.js` | Keeping the last 10 games, removing them, describing results                       |
| `tests/replay.test.js`     | Links to finished games: endings, promotions, Chess960 castling, broken links      |

Replay tests in `tests/replays/` drive the engine through full recorded games and verify capture accounting at every move.

Unit tests run automatically on every pull request via GitHub Actions.

### Browser tests (Playwright)

End-to-end tests spin up two real browser windows connected through Firebase and play actual multiplayer games. They live in `tests/browser/` and use a `TwoPlayerGame` harness that handles game creation, move input, and Firebase sync.

```bash
npm run test:browser           # run all browser tests headlessly
npm run test:browser:headed    # run with visible browser windows (useful for debugging)

# Run a single test file:
npx playwright test tests/browser/dark-chess-draw.test.js

# Run a single test file with visible browser windows:
npx playwright test tests/browser/dark-chess-draw.test.js --headed
```

| File                                            | What's tested                                                                           |
| ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| `tests/browser/dark-chess-draw.test.js`         | Board and notation fully revealed after an agreed draw (Dark Chess)                     |
| `tests/browser/dark-chess-stalemate.test.js`    | Board and notation fully revealed after stalemate (Dark Chess)                          |
| `tests/browser/risky-chess-game-over.test.js`   | Game-over text from both perspectives, capturer loses on points, draw on equal material |
| `tests/browser/risky-chess-repetition.test.js`  | Threefold repetition decided by board material, or a draw when it's equal               |
| `tests/browser/level-up.test.js`                | Level-Up Chess: the capture marker on both boards and in previews, and levelling up     |
| `tests/browser/damage.test.js`                  | Damage Chess: hits and the hit points left, on both boards and in previews              |
| `tests/browser/gladiator.test.js`               | Gladiator Chess: stars and hearts on both boards, and healing by levelling up           |
| `tests/browser/pawn-storm.test.js`              | Pawn Storm Chess: both rows of pawns, first moves and en passant, on both boards        |
| `tests/browser/superchess-captures.test.js`     | Amazon promotions in the capture pens, with previews, through to checkmate              |
| `tests/browser/share-game.test.js`              | Sharing a finished game, watching it, rules refusing changes, past games                |
| `tests/browser/replays/2026-04-14-dark.test.js` | Full game replay — capture accounting correct from both perspectives                    |

Browser tests require a running local server — the Playwright config starts one automatically via `start-test.sh`. They play on the Firebase project in `.env`, and each test deletes its game when it finishes. Shared games can't be deleted, so `share-game.test.js` shares the same two games every run, which keep the same codes. They're too slow for GitHub Actions, so run them before a release.

## Running Locally

```bash
cp .env.example .env
# Fill in your Firebase credentials in .env
./start.sh
```

`start.sh` writes `js/firebase-config.js` from `.env`, then serves the site. Once that file's there, `npm run dev` serves it on [localhost:6772](http://localhost:6772) without rewriting it.

No build step required. Multiplayer and push notifications require a Firebase project configured via `.env`.

## Firebase Database Security Rules

The database rules are defined in [database.rules.json](database.rules.json) and allow public read/write access to `games/{gameId}`, and public reading of `replays/{code}`, the shared finished games. A shared game can be written once, under an 8-letter code, and never changed. Everything else is denied by default.

To deploy the rules after any changes:

```bash
firebase deploy --only database
```

> **Note:** Firebase projects created in Test Mode start with open rules that expire after 30 days. The rules in this repo replace those with appropriate production rules.

## Deploying the Push Notification Function

The Cloud Function in [functions/index.js](functions/index.js) sends push notifications when it's a player's turn. To deploy it:

1. **Install Firebase CLI** (if not already installed):

   ```bash
   npm install -g firebase-tools
   ```

2. **Authenticate with Firebase**:

   ```bash
   firebase login
   ```

3. **Deploy the function**:
   ```bash
   firebase deploy --only functions
   ```

**Requirements:**

- Your Firebase project must have **Blaze (pay-as-you-go) billing enabled** — the Cloud Function cannot send FCM messages on the free Spark plan
- The function is deployed to `europe-west1` to match the Realtime Database region
- It triggers on writes to `games/{gameId}/lastMoveAt` and sends a data-only FCM message to the player whose turn it is

For more details, see the [functions/index.js](functions/index.js) implementation.

## Push Notification Troubleshooting

Chromium-based browsers (Chrome/Brave/Edge) typically forward push messages through Google's FCM push service. A few situations where notifications won't work:

### Brave browser

Brave blocks Google's push messaging service by default for privacy reasons.

- **Desktop:** `brave://settings/privacy` → enable **"Use Google services for push messaging"**
- **Android:** the setting may not be exposed depending on your Brave version — use Chrome instead if you need notifications

### Notification permission denied

If you previously denied notification permission in the browser, the app won't re-prompt. Re-enable it via:

- **Chrome/Brave desktop:** click the lock icon in the address bar → Notifications → Allow
- **Chrome Android:** Settings → Site settings → Notifications → find the site and allow it

### Firefox

Firefox uses its own push service (Mozilla Push Service) rather than Google's FCM, so notifications should work without any special settings. If they don't, check that `dom.push.enabled` is `true` in `about:config`.

### General checklist

1. Notification permission is **granted** (not just "default" or "denied")
2. The browser is not in a private/incognito window — push subscriptions are blocked there
3. Your Firebase project has **Blaze billing enabled** — the Cloud Function can't send FCM on the free Spark plan
