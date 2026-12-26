# Chess variants

A vanilla JS progressive web app for chess variants, with real-time multiplayer over Firebase and a local bot. There's no build step: the site is the files in the repo.

The architecture, the rules of every variant and the known gotchas are in the copilot instructions, so read them first:

@.github/copilot-instructions.md

## Commands

Load Node first: `eval "$(fnm env)"`.

| Command                         | What it does                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run dev`                   | Serves the site on http://localhost:6772, using the `js/firebase-config.js` that's already there   |
| `npm test`                      | The Vitest unit tests (fast; run these all the time)                                               |
| `npm run lint:check`            | ESLint                                                                                             |
| `npm run format:check`          | Prettier (`npm run format` fixes it)                                                               |
| `npm run package:lint`          | Checks `package.json`                                                                              |
| `npm run test:browser`          | The Playwright tests: two real browsers playing through Firebase (slow, about 2 minutes)           |
| `npm run screenshots -- <name>` | Retakes the variant screenshots, icons and share image (see `.claude/skills/screenshots/SKILL.md`) |

Before calling anything done, run `npm test`, `lint:check`, `format:check` and `package:lint`. GitHub Actions runs the same four on every pull request. The browser tests don't run in Actions (too slow), so run them yourself when a change touches `game.html`, the UI or multiplayer.

## Don't overwrite `js/firebase-config.js`

It's pasted in by hand and isn't in git. `start.sh`, `start-test.sh` and `npm run test:browser` all rewrite it from `.env`. Before running the browser tests, copy it to the scratchpad, and put it back afterwards (`cmp` to check it's the same). The deployed site writes its own from the `FIREBASE_*` repository variables instead.

## The browser tests use the live database

They play real games on the Firebase project in `.env`. `TwoPlayerGame.close()` deletes each game afterwards (and `create()` does, if it fails part way), so always close the game in `afterAll`. Wait for things in the page (the status text, `engine.moveHistory`, no `body > img.piece` move animation) rather than with `waitForTimeout`.

## Offline

`sw.js` saves the site for offline use, network first: online, everything comes fresh (so a release shows at once); offline, the saved copy is used. It saves its `PRECACHE` list when it installs, and `tests/sw.test.js` fails if a file in `css/`, `js/` or `assets/` is missing from it, so **add new files to `PRECACHE`**. A new page (`index.html`, `game.html`, `past-games.html`) also goes in `PRECACHE`, in `tests/sw.test.js`'s lists, and in the `cp` in `.github/workflows/deploy-please.yml`, or it isn't deployed. Firebase requests aren't touched: offline, the home page and bot games work, and playing a friend doesn't.

`serve.json` turns off `serve`'s clean URLs, so locally `game.html` is `game.html`, as on GitHub Pages. Its redirects (`game.html` → `/game`) broke offline loading, because browsers remember them. It answers `/game` and `/past-games` too, as GitHub Pages does: the links use them (`game#…`, and `./` for the home page). `/index` is for browsers that remembered the old redirects. Offline, the service worker answers a link without `.html` with the saved `.html` page.

To test offline, cache the site, then stop the server (`lsof -ti :<port> -sTCP:LISTEN | xargs kill`; stopping `npx` leaves `serve` running). Playwright's `setOffline` doesn't stop the service worker's own requests, so it isn't a real test.

## Releases and deploys

- release-please makes releases from conventional commits; the changelog is generated, so don't edit `CHANGELOG.md`.
- Deploy please puts a release on GitHub Pages when it's created. Merging to main deploys nothing until a release.
- Update please updates the dev tools monthly; Dependabot only does `functions/` and the GitHub Actions. All three workflows are shared, from `druewilding/workflows`.
- The database rules (`database.rules.json`) are deployed by hand too: `firebase deploy --only database`. Until the `replays` rules are live, "Share game" falls back to the long link.
- The push notification Cloud Function (`functions/`) is deployed by hand: `firebase deploy --only functions`. It has its own `package.json`, so run `npm ci` in `functions/` first (the deploy reads the packages from there). It runs on Node.js 24 (`engines` in `functions/package.json`), which Google supports until October 2028. If `npm ci` fails on a peer dependency, Dependabot has probably updated `firebase-admin` past what `firebase-functions` supports: update `firebase-functions` too. If the CLI says the credentials are invalid, `firebase login --reauth`. It titles notifications with `game.variantName`, which `createGame()` saves, so a new variant doesn't need a deploy.

## Adding a variant

1. An entry in `VARIANTS` in `js/variants.js`. Its `id` becomes the engine flag (`new ChessEngine({ id: true })`), and the home page, game page, harness, saving and the shared tests in `tests/variants.test.js` all pick it up from there.
2. The rule in `js/chess-engine.js` behind that flag, listed in the comment at the top of the file. A rule about what can capture what goes in `landing()`, which every piece's moves use. If it changes what attacks a square, change `doesPieceAttack()` to match, or check and checkmate will disagree with the moves.
3. Its own test file, `tests/<id>.test.js`.
4. A screenshot and an icon, with the screenshots skill, and the share image retaken (it lists every variant).
5. The README's variant section and the copilot instructions.

Credits: `by: "Luna"` for a variant someone made up (Luna invents and plays variants), or `inspiredBy: { name, url }` for one built on someone else's idea. The "inspired by" badge links to the idea in the rules, but not in the variant list, where it sits inside a form label.

## Engine conventions

- The board is `board[rank][file]`, with rank 0 the 8th rank (black's back rank).
- Pieces are `{ type, color }`, plus variant state such as Guilty Chess's `guilty` and `repenting`. **Never change a piece in place**: copies of the board share piece objects, so put a new object on the square (`{ ...piece, guilty: true }`).
- Build a starting board with `boardFromBackRank()`, not by hand: Pawn Storm Chess has two rows of pawns.
- Any piece state that changes what can happen next must be in `getBoardHash()`, or threefold repetition miscounts.
- Material comes from `engine.materialScores()` and `PIECE_VALUES` (a king counts 12). The capture pens, Risky Chess's scoring and the test harness all use them; don't count material anywhere else.
- `wouldBeInCheck()` simulates a move. If a variant changes the board after a move (as Guilty Chess's `updateGuilt()` does), run that in the simulation too.

## Test harness

`tests/harness.js`: `chess(variant)` or `chessFromPosition(fen, { variant, turn, castling, enPassant })`, then `.play("e4", …)` and `.assert…()`.

- Give `chessFromPosition` both kings: material counts a king as 12, so the material checks refuse a position without one (except in Risky Chess).
- In a FEN, `!` after a piece makes it guilty and `~` guilty and repenting by any bishop next to it (`"N!"`). `assertBoard` shows them the same way (`"wN~"`).
- In Level-Up Chess, each `+` after a piece in a FEN is a capture it has made (`"N+"`), and `assertBoard` shows the count (`"wN+1"`).
- In Damage Chess, each `-` after a piece in a FEN is a point of damage it has taken (`"q---"`), and `assertBoard` shows the total (`"bQ-3"`).
- In Gladiator Chess, a piece can have both (`"N+-"`), and `assertBoard` shows the captures first (`"wN+1-1"`).
- `tests/guilty.test.js` has a `position({ e1: "K", a5: "b~" })` helper, so positions read as squares instead of hand-counted FEN strings.
- Notation must be unambiguous: if two pieces of the same type could reach the square, name the one moving (`Bbd3`).
- When adding tests for a rule, break the rule in the engine for a moment to check the tests fail, then restore it.

## Guilty Chess decisions

These were agreed with the user (and Luna), so keep them:

- Any piece that captures becomes guilty, kings and pawns included. En passant counts, and a promoted pawn keeps its guilt.
- A guilty piece can't capture or give check, and a king can stand next to it.
- Bishops of **either colour** absolve. A bishop moving next to guilty pieces absolves them at once, and so does a pawn promoting to a bishop.
- A guilty piece next to a bishop at the end of its side's turn is absolved at the end of its side's next turn, if it's still next to the same bishop. It can move to another square next to that bishop, but moving to a different bishop starts the wait again. Next to two bishops, staying next to either is enough. A bishop counts as next to itself, so a capturing bishop is clean after its side's next turn, wherever it goes. A piece that's no longer next to the bishop it's waiting by stops repenting at once.
- A guilty bishop still absolves, both by moving next to guilty pieces and as the bishop they wait by.
- A move that would absolve an enemy piece checking your own king is illegal.
- With no bishop on the board and no pawn left to promote to one, guilty pieces don't count as mating material.
- In the UI, a guilty piece sits on a red-and-white poker chip. It fades in (to full first, even when it's dimming straight away), dims while it's being absolved, fades out when absolved, and moves with its piece. When a guilty piece is captured, its chip goes at once and the capturer's fades in.
- While a move waits for confirmation, the chips preview what it would do, as the board previews a check: new chips fade in, absolved ones fade out, and dimming follows the result. Cancelling puts them back; confirming keeps them, so nothing fades in twice.
- It's inspired by Bardelo Bardalini's "Remorse Chess" reel.

## Writing

- UI text and docs are in British English, in sentence case.
- Keep the README and `.github/copilot-instructions.md` in step with the code.
