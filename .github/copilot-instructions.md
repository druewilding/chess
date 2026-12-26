# Chess Variants PWA

A vanilla JS progressive web app implementing chess variants with real-time multiplayer (Firebase) and local bot play.

## Variants

- **Ice Skate Chess** — Sliding pieces (bishop, rook, queen) must travel maximum distance; cannot stop early. Exception: when in check, a piece may stop at an intermediate square that blocks the check.
- **Angry Chess** — Players can capture their own pieces (except king). Friendly captures are marked with `*` in notation and blue highlights in the UI.
- **Dark Chess** — Standard chess rules, but the board is shrouded in darkness. Own pieces are always visible; enemy pieces are hidden. Selecting (tapping) a friendly piece "shines a torch", illuminating its legal move squares and revealing any enemy pieces there. The `dark` flag on the engine is purely informational (no rule changes); all hiding is handled by `ChessUI` via the `dark`, `playerColor`, and `darkRevealed` properties.
- **Superchess** — Standard chess rules, but pawns can promote to an Amazon (queen+knight combo piece). The Amazon moves as either a queen or a knight, making it a powerful addition to the game. The Amazon's movement and notation are handled by treating it as a separate piece type in `chess-engine.js` and `chess-ui.js`.
- **Risky Chess** — No check, checkmate, or stalemate. Kings can be captured like any other piece. The game ends immediately when a king is captured; the winner is determined by total material points (king = 12, queen = 9, rook = 5, bishop/knight = 3, pawn = 1, amazon = 13). Tied points = draw (controlled by `RISKY_TIE_IS_DRAW` constant in `makeMove`). Pieces can move into or remain in "check" freely; pins do not exist. Castling is permitted even when the king passes through or lands on attacked squares. 50-move rule and threefold repetition still apply. Orange UI theme (`#e67e22`).
- **Guilty Chess** — A piece that captures (en passant and capturing promotions included) becomes guilty: `piece.guilty` on the board. A guilty piece can't capture (`landing()`) and doesn't attack (`doesPieceAttack()`), so it can't give check and the king can stand next to it. Bishops absolve guilty pieces of either colour: a bishop moving next to them absolves them at once, and a guilty piece next to a bishop at the end of its side's turn gets `piece.repenting`, the squares of the bishops next to it (`"c4 e4"`), and is absolved if it's still next to one of those bishops at the end of its side's next turn, even on another square; next to a different bishop, it starts again. A bishop that moves next to a guilty piece absolves it at once, so a bishop a piece waits by never moves, and its square says which one it is. `repenting: true`, from games saved before, means any bishop next to it. A bishop counts as next to itself, so a bishop that captures is absolved after its side's next turn, wherever it goes. A guilty bishop absolves like any other. A pawn promoting to a bishop counts as a bishop arriving, so it absolves its neighbours. A piece that's no longer next to a bishop it's repenting by (it moved off, or the bishop moved away or was captured) stops repenting at once. With no bishop on the board and no pawn to promote to one, guilt can never be lifted, so `hasInsufficientMaterial()` leaves guilty pieces out. All of this is `updateGuilt()`, which `makeMove()` and `wouldBeInCheck()` both run (absolving an enemy piece can expose your king). Guilt is part of the position hash, and promotion keeps it. The UI draws a poker-chip token under a guilty piece (`updateGuiltTokens()` in `chess-ui.js`): each chip is its own element that stays between renders, so it fades in when a piece becomes guilty (to full first, then dimming if it's already being absolved, as a capturing bishop is), fades out when it's absolved, dims while `isBeingAbsolved()` (repenting, and still next to the same bishop: it'll be absolved at the end of its side's next turn if it stays), and moves with its piece (only with the move just made, `ui.lastMove`, and a castling rook's chip goes with the rook, in Chess960 too; a piece absolved as it arrives takes its chip along, then it fades). A captured guilty piece's chip goes at once, and the capturer's fades in. While a move waits for confirmation, the chips preview what it would do, from `previewMoveResult()`'s `guilt` (every guilty piece after the move, and whether it's being absolved): the mover's chip moves (a castling rook's too), a captured piece's hides, new chips fade in, absolved ones fade out, and dimming follows the result. `ui.guiltPreview` remembers what the preview changed: cancelling (`restoreGuiltPreview()`) puts the chips back as they were, and confirming keeps them, through the move's animation (`ui.moveInFlight`) and after, so nothing fades in twice. `.assertPreviewGuilt("d5", "c4~")` in the harness checks the preview. Inspired by Bardelo Bardalini's Remorse Chess (the `inspiredBy` badge).
- **Greedy Chess** — A piece that captures can become the type it captured. `addGreedyMoves()` adds the choice as a second move to the same square, with the new type as its `promotion` and `optional: true`, after the plain capture. It's offered for any different type, even one worth less, but never to a king, and not on a pawn's promotion. `promotion` on a move therefore doesn't mean the piece is a pawn: the replays, previews, notation (`Nxd5=Q`) and capture accounting (the piece's old type goes in the opponent's list) all work from it. Without a `promotion`, `makeMove()` keeps the piece as it is; with one the capture doesn't allow, it returns null. The UI asks with the promotion dialog (`showPromotionDialog()`).
- **Level-Up Chess** — `piece.captures` counts a piece's captures (en passant included), shown as a "★1" marker (`.level-marker`, drawn in `render()`). A piece that already has one can move up a level when it captures: pawn → bishop or knight → rook → queen → amazon (`NEXT_LEVEL`). `addLevelUpMoves()` adds the choices as Greedy Chess does, with a `promotion` and `optional: true`, after the plain capture. `pieceAfterMove()` is the one place that counts a capture or starts the count again, for `makeMove()` and the UI's preview: any new piece starts from nothing, by levelling up or by a pawn's promotion, which is as usual (no Amazon) even when it captures. Kings and Amazons can't level up, so they aren't counted. The position hash has whether a piece has captured, not how often, as that's all that changes its moves. Two same-colour bishops aren't insufficient material if either has captured, as it could take the other and become a rook.
- **Damage Chess** — Each piece starts with hit points (`HIT_POINTS`: pawn 1, knight and bishop 2, rook 3, queen 4, Amazon 5), and the ones it has left (`hitPoints()`) are also the damage it does, so a damaged piece hits more weakly. Attacking a piece with more hit points left than the attacker has is a hit: the attacker stays where it is and the target's `piece.damage` (the damage taken, so far) goes up. Otherwise it's a normal capture. `damageDone()` decides which, `landing()` returns `"hit"`, and the move has the damage as its `hit`, on legal moves and in `moveHistory`, with `captured: null`. `hitBy()` gives the same for a pending move, and `pieceCapturedBy()` returns null for one, so use those rather than looking at what's on the target square. A hit moves nothing, so `wouldBeInCheck()` only asks if the king is in check now: a hit never answers a check (only taking, blocking or moving does), and a pinned piece can still hit. A king has no hit points: it takes anything in one go, and is never damaged. A pawn that hits a piece on the last rank doesn't promote. A hit keeps castling rights and starts the fifty-move count again, and damage is in the position hash. The notation is `Nxd8-2`, with the damage done. The UI draws a dashed ring (`.legal-hit`) on a piece that would be damaged and a heart (`.damage-marker`) with `hitPoints()` on every piece but the kings, drained by its damage, and `animateMove()`'s `hit` makes the piece bump into its target and go back.
- **Gladiator Chess** — Level-Up and Damage Chess in one, under its own flag, `gladiator` (only one flag is ever on). The shared rules ask `engine.levelsUp` (Level-Up or Gladiator) and `engine.dealsDamage` (Damage or Gladiator), never `levelup` or `damage`, so use those for anything both should do. A hit isn't a capture: it earns no ★ (`piece.captures`) and never offers a level. Levelling up brings a piece back to full health: `pieceAfterMove()` drops both `captures` and `damage` from a piece that becomes another. (That changes nothing in Damage Chess, where only pawns promote, and a pawn is never damaged and still there.) A piece shows both markers, the ★ top right and the heart bottom left.
- **Pawn Storm Chess** — Each side has a second row of pawns in front of the usual one, so 16. `boardFromBackRank()` sets it up, for the normal start, Chess960 and shared Chess960 games, so build any starting board with that. Any pawn can move two squares on its first move, from either row, and en passant works for both. A pawn on the front row's starting rank (white's 3rd, black's 6th) might have started there or stepped or captured its way there from the row behind, so `makeMove()` marks a pawn landing on that rank `piece.moved`, and `getPawnMoves()` checks it. The mark goes when the pawn moves on, as its square says enough anywhere else, and it's in the position hash.
- **Chess960 (Fischer Random)** — Randomised back-rank setup. All variants above have a 960 mode.

## Architecture

| File                    | Responsibility                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `index.html`            | Lobby — variant picker, game creation/joining, bot launch                                          |
| `game.html`             | Gameplay — board, move history, captured pieces, bot AI, snapshot replay, Firebase sync            |
| `js/chess-engine.js`    | Rules engine — move generation, legality, check/checkmate, serialisation, captured pieces tracking |
| `js/chess-ui.js`        | Board rendering — piece display, selection, move confirmation, animation, captured pieces display  |
| `js/game-manager.js`    | Firebase — game creation/joining, real-time state sync, draw offers, FCM tokens                    |
| `past-games.html`       | Your last 10 finished games in this browser, each opening its replay                               |
| `js/past-games.js`      | Keeps past games in local storage (`chess-past-games`), and describes their results                |
| `js/replay.js`          | Links to finished games: the variant, Chess960 back rank, moves and ending, in the URL             |
| `js/firebase-config.js` | Firebase project config                                                                            |
| `sw.js`                 | Service worker — offline caching (network first) and push notifications                            |

## Critical gotchas

### Chess960 castling overlaps

In 960, the king's destination can coincide with the rook's starting square (or vice versa). The engine pre-saves the rook piece before moving the king to avoid data loss. `getVisualPiece()` in the UI checks destinations before sources for the same reason.

### Castling vs friendly capture ambiguity (Angry Chess960)

In Angry Chess960, a king moving to a friendly rook's square could be either a castling move or a friendly capture. The `castling` property on move objects **must** be preserved and passed through all code paths — `makeMove()`, `buildPositionSnapshots()`, bot `makeBotMove()`, and `confirmPendingMove()`. Dropping it causes `makeMove` to match the friendly-capture variant instead, corrupting `capturedPieces` and the board from that point onward.

### Captured pieces accounting

`capturedPieces.white` tracks pieces captured **by** white (displayed as black piece icons). For friendly captures (Angry Chess), the captured piece is credited to the **opponent's** list since they benefit from the material loss. Promotion adds a pawn to the opponent's list and either removes a matching piece type from their list (piece "returned") or credits the promoter.

### Snapshot replay system

`positionSnapshots[i]` is the serialised engine state after move i (index 0 = starting position). Rebuilds replay a temp engine from `startingBoard` with 960 initial positions (`initialKingFile`, `initialRookFiles`) and pass `move.castling` to `makeMove`. Missing either causes incorrect castling rights or castling-as-capture misidentification.

### Firebase data normalisation

Firebase strips `null` from arrays and may convert arrays to objects with numeric keys. `deserialize()` rebuilds the board as a proper 8×8 array, normalises `moveHistory` and `capturedPieces` via `Object.values()`, and infers 960 positions from `startingBoard` if not explicitly stored.

### Confirm-move flow

Moves are staged in `pendingMoveConfirm` before execution. `getVisualPiece()` shows the piece at its destination during preview. `updateCapturedPieces()` adjusts the display to reflect the pending capture/promotion. The `castling`, `enPassant`, and `promotion` properties must all be preserved on the pending object.

The promotion, greedy, level-up and castling dialogs come before that, and hold a move for the position they were opened on. Anything that changes the position or ends the game must call `cancelUnfinishedMove()` in `game.html`, which closes an open dialog (`ui.closeChoiceDialog()`) and drops a pending move. Otherwise the move could still be played on an old position, and sent to Firebase, rewinding the game. `openChoiceDialog()` gives each of them an × and lets a click outside cancel it; Esc is in `game.html`'s key handler. All three call `ui.cancelChoice()`, which also deselects the piece, so open any new choice dialog with `openChoiceDialog()` and it can be cancelled too. The game over box closes with its × or Esc too (`closeGameOver()`). The key handler ignores keys while a real `<dialog>` is open on top.

### En passant

The captured pawn sits on `(fromRank, toFile)` — not the destination square. `makeMove()` removes it from that square explicitly after the moving pawn has been placed. In `getVisualPiece()` the captured pawn must be hidden at `(fromRank, toFile)` during pending-move preview. In `updateCapturedPieces()` the pending capture is also read from `(fromRank, toFile)` rather than the destination.

### Promotion

When a pawn promotes: the opponent gains a pawn in their `capturedPieces` list (it "left" the board), and the promoted piece either comes back from the opponent's existing captures (removed from their list) or, if they never captured one, is added to the promoter's list. The UI pending-move preview adjusts displayed piece icons and material score accordingly before the move is confirmed.

### Ice Skate check-blocking exception

`getLegalMoves()` applies ice skate restrictions in two stages: first generate all pseudo-legal sliding moves, filter for legality (not leaving king in check), then restrict to `getIceskateEndpointSet()` — but **only when the king is not already in check**. When in check, the full set of legal intermediate squares is kept so the player can block. `getIceskateEndpointSet()` walks each direction to find the last reachable square (including stops on enemy pieces), building a `Set` of `"rank,file"` strings. Modifying sliding move generation or check detection without accounting for this two-phase filter will break the check-blocking exception.

### Risky Chess — no check/pin/stalemate logic

When `this.risky` is true, the engine skips all check-related logic: `getLegalMoves()` does not filter out moves that leave the king in check (the `wouldBeInCheck` filter is bypassed), knights and sliding pieces are allowed to capture enemy kings (`!this.risky` guards), `canCastle()` skips the "king passes through check" validation, and `makeMove()` skips the check/checkmate/stalemate block entirely. The king capture game-over logic is a separate block in `makeMove()` that runs before the check/stalemate block: it detects that a king was captured, computes both sides' material totals, and sets `result` based on the score comparison (or draw if tied and `RISKY_TIE_IS_DRAW` is true). The `moveData.kingCapture` flag is set so the UI and notation can recognise it. Notation uses `#` for a winning king capture, `@` for a losing king capture, and `$` for a drawn one.

### Draw detection

Four automatic draw conditions are checked at the end of `makeMove()`, in this order:

- **50-move rule** — `halfMoveClock` increments on every non-pawn, non-capture move and resets to 0 on a pawn move or capture. When it reaches 100 (50 full moves), the game ends with `resultReason` containing `'fifty-move rule'`. In Risky Chess, this is resolved by board material via `_resolveRiskyBoardPoints()` — the side with more remaining material wins; equal material = draw (reason includes `'— X points ahead'` or `'— tied on points'`). In standard variants, it is always a draw.
- **Threefold repetition** — `positionHistory` maps a compact position hash (active color + all 64 squares + castling rights + en passant file) to a count. `recordPosition()` increments the count and returns it; when it hits 3, the game ends. In Risky Chess, resolved by board material (same as 50-move). In standard variants, always a draw with `resultReason: 'repetition'`. Both are serialised and restored so repetition tracking survives page reloads and Firebase sync.
- **Insufficient material** — In standard variants, `hasInsufficientMaterial()` scans the board and returns true for K-K, K+B-K, K+N-K, and K+B-K+B with both bishops on the same square colour. K+N-K+N is intentionally excluded (a helpmate is theoretically possible). In Risky Chess, only K-K is truly dead (checked by `hasOnlyKings()`); any other material can still lead to king capture, so the game continues. Results in `resultReason: 'insufficient material'`. This check runs last among the automatic draws, guarded by `!this.gameOver`.

The `_resolveRiskyBoardPoints(moveData, reason)` helper computes remaining board material for both sides (using the same piece values as king capture: K=12, Q=9, R=5, B/N=3, P=1, A=13) and sets the result accordingly. It sets `moveData.ruleEnding = true` so the notation suffix `$` is applied regardless of whether it's a draw or a win.

### Move notation

`getMoveNotation()` produces standard algebraic notation with custom suffixes:

- `*` — friendly capture (Angry Chess)
- `$` — move ends the game by rule: stalemate (`moveData.stalemate`), rule-based draws (`moveData.draw`), drawn king capture in Risky Chess, or Risky Chess rule-based endings resolved by board material (`moveData.ruleEnding`) — covers both draws and wins
- `@` — king capture where the capturer _loses_ on points (Risky Chess)
- `+` — check, `#` — checkmate (standard), or winning king capture (Risky Chess)
- `=Q` etc — promotion piece
- `-2` etc — the damage done, for a hit (Damage Chess)

Disambiguation (`Rae1`, `R1e3`, etc.) is computed by `computeDisambiguation()` **before** the move is applied. Critically, it **temporarily disables ice skate mode** while checking whether other same-type pieces could reach the same square — because ice skate restrictions don't exist in standard notation and would produce incorrect disambiguation strings.

## Bot AI

Bot games are launched via hash `game#bot:variant:color`. The bot scores every legal move each turn:

| Criterion                            | Score                              |
| ------------------------------------ | ---------------------------------- |
| Capture opponent piece               | piece value (Q=9, R=5, B/N=3, P=1) |
| Friendly capture (Angry Chess)       | −piece value                       |
| En passant                           | +2                                 |
| Castling                             | +4                                 |
| Gives check                          | +10                                |
| Gives checkmate                      | +20                                |
| Lands on centre (d4/e4/d5/e5)        | +2                                 |
| Lands on extended centre             | +1                                 |
| Pawn two-square advance              | +1                                 |
| Develops knight/bishop off back rank | +1/+2                              |
| King move (non-castling)             | −3                                 |
| King capture (Risky Chess)           | +20                                |
| Absolves its own piece (Guilty)      | +3 each                            |
| Absolves an enemy piece (Guilty)     | −3 each                            |
| Becomes the captured piece (Greedy)  | + the value it gains (never less)  |
| Levels up (Level-Up, Gladiator)      | + the value it gains               |
| Damages a piece (Damage, Gladiator)  | half the value of the damage done  |

After scoring, the bot **randomly ignores the scores 30% of the time** and picks any non-negative move at random instead. The other 70% it plays the highest-scoring move, breaking ties randomly. This makes it imperfect but unpredictable. In the random pool, moves with negative scores (e.g. pointless friendly captures) are excluded unless all moves are negative.

The random rate is controlled by `BOT_RANDOM_RATE` at the top of `makeBotMove()` in `game.html`. Set it to `0` for a fully deterministic bot, or `1` for a completely random one.

## Testing

Tests live in the `tests/` directory and run with [Vitest](https://vitest.dev/).

```bash
npm test          # single run
npm run test:watch  # watch mode
```

A GitHub Actions workflow (`.github/workflows/test.yml`) runs `npm test` automatically on every pull request.

### Test harness

`tests/harness.js` is a chainable way to play and check games against the engine:

- **`chess(variant, { chess960 })`** starts a game for a variant id from `js/variants.js`, or `"standard"`.
- **`chessFromPosition(fen, { variant, turn, castling, enPassant })`** starts from a board (ranks separated by `/`, `.` for an empty square). Give it both kings: material counts a king as 12, so the material checks refuse a position without one (except in Risky Chess).
- `.play("e4", "e5", …)` plays moves in algebraic notation (read by `tests/parse-notation.js`). `.preview()`, `.commitPreview()` and `.cancelPreview()` act like the confirm-move bar, and `.goToMove(n)` and `.goToLive()` like history review.
- `.assert…()` checks the board, turn, captures, material, previews, notation, legal moves and endings. Material comes from `engine.materialScores()`, which the capture pens use too.

### Test files

| File                       | Coverage                                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tests/standard.test.js`   | Opening moves, captures, Scholar's mate, en passant, castling, promotion, stalemate, history, notation, insufficient material, check/checkmate preview                                                 |
| `tests/angry.test.js`      | Friendly captures, capture accounting, `*` notation, king-capture prevention, pending-move preview, history navigation, checkmate edge cases                                                           |
| `tests/dark.test.js`       | Rules unchanged vs standard, Scholar's mate, en passant, castling, pending-move preview, history navigation                                                                                            |
| `tests/iceskate.test.js`   | Forced maximum slide, check-blocking exception, knight behaviour, captures at max distance, capture accounting, pending-move preview                                                                   |
| `tests/superchess.test.js` | Amazon promotion, promotion capture accounting, amazon queen/knight movement, amazon checkmate, history navigation, other promotion options                                                            |
| `tests/variants.test.js`   | The variant list and keys, and checks every variant gets: an opening, saving and loading, Chess960                                                                                                     |
| `tests/greedy.test.js`     | Becoming the captured piece, when there's a choice, captures and material, sharing and replaying                                                                                                       |
| `tests/levelup.test.js`    | Counting captures, levelling up (en passant too), promotion, repetition and insufficient material, saving, sharing and replaying                                                                       |
| `tests/damage.test.js`     | Hitting and taking for every pair of pieces, check, pins, pawns on the last rank, castling, draws, saving, sharing and replaying                                                                       |
| `tests/gladiator.test.js`  | Damage and levelling up together: healing, stars only for captures, check, same-colour bishops, saving, sharing and replaying                                                                          |
| `tests/pawnstorm.test.js`  | The two rows of pawns, first moves from each row, stepping or capturing onto the front row, en passant, Chess960, saving, sharing and replaying                                                        |
| `tests/guilty.test.js`     | Becoming guilty, what a guilty piece can't do, absolving by bishops (moving next to them, staying next to them, its own conscience), guilt in the position hash                                        |
| `tests/past-games.test.js` | Keeping the newest 10 past games, not keeping one twice, not bringing back a removed one, describing results from your side                                                                            |
| `tests/replay.test.js`     | Links to finished games: checkmate, resignation and agreed draw endings, promotions, Chess960 castling vs a king move, broken links                                                                    |
| `tests/risky.test.js`      | No-check rules, king capture, point-based scoring, castling through check, pinned pieces move freely, en passant, promotion, 50-move rule, threefold repetition, notation, serialisation, move preview |

### Adding tests

Add rule tests to the variant's own file, starting from `chess()` or `chessFromPosition()`. `tests/variants.test.js` runs a few checks on every variant in `VARIANTS` (an opening, saving and loading, Chess960), so a new variant gets those without writing them.

## Deployment

### Frontend — GitHub Pages

All static files (`index.html`, `game.html`, `js/`, `css/`, `assets/`, `sw.js`, `manifest.json`) are served directly from GitHub Pages. No build step. Hash-based routing (`game#gameId`) means the server never needs to handle deep links. Links leave out `.html` (`game#…`, `past-games`, and `./` for the home page), so the host must serve `game` as `game.html`: GitHub Pages does, and locally `serve.json` does. A plain static server (`python -m http.server`) won't.

Only releases go live. Run **Release please** by hand (Actions → Release please → Run workflow) to open a pull request with the next version and changelog; merging it makes the release, and **Deploy please** puts that release on Pages. Run Deploy please by hand to deploy the latest release again, name an older one to roll back, or name `main` to deploy it without a release. Both call shared workflows from [druewilding/workflows](https://github.com/druewilding/workflows).

Deploy please writes `js/firebase-config.js` from the `FIREBASE_*` repository variables (not secrets: the live site serves these values anyway, and a shared workflow can't be handed secrets), runs the lint and the tests, then copies the static files above into `_site` for Pages.

### Backend — Firebase Cloud Function

Push notifications are handled by a single Cloud Function in `functions/index.js`, deployed to Firebase (europe-west1 to match the Realtime Database region). It triggers on writes to `games/{gameId}/lastMoveAt`, which `sendGameState()` in `game-manager.js` touches on every move.

The function:

1. Reads the full game state to find whose turn it is (`game.state.turn`), and titles the notification with `game.variantName`, which `createGame()` saves (games made before that fall back to a list in the function)
2. Looks up that player's FCM token from `game.players[color].fcmToken`
3. Sends a **data-only** FCM message (no `notification` payload) so the service worker's `push` handler controls display — this ensures the notification includes a click URL back to the game
4. Silently swallows errors for expired/invalid tokens so a stale token doesn't crash the function

To deploy: `firebase deploy --only functions` from the repo root. The function requires the Firebase project to have Blaze (pay-as-you-go) billing enabled for outbound FCM calls.

## Routing

Hash-based (`game#gameId`, `game#bot:variant:color:code` or `game#replay:…`) so static hosts never strip the game code.

## Sharing finished games

Once a game is over, "Share game" (in the controls and the game over overlay) makes a link with the whole game in it: `game#replay:<variant key>:<back rank>:<moves>:<ending>`, written and read by `js/replay.js`. The back rank is white's, for Chess960 (`RKNBBQNR`), or `-`. Each move is its two squares, then an uppercase promotion (`Q R B N A`, or `P` in Greedy Chess) or a lowercase castling side (`k`, `q`), so no separator is needed: these letters are never files. Castling is always marked, because in Angry Chess960 a king moving onto its own rook can be castling or a friendly capture. The ending is `white-resigned`, `black-resigned`, `draw-agreed` or `-`, for endings that aren't a move. The link itself needs nothing from Firebase, so bot games can be shared, and it keeps working after the game's deleted. Past games open these long links, so they work offline.

Those links are long, so "Share game" shares a short one instead, `game#watch:<code>`, with the long link's text saved in Firebase at `replays/<code>` (`saveReplay()` and `getReplay()` in `game-manager.js`). The code is `replayCode()`, 8 letters from a SHA-256 of the text, so the same game always gets the same code, whoever shares it. `database.rules.json` lets anyone read a replay and write one once, never change it, so `saveReplay()` returns false if the code holds a different game. A game is only saved there when someone asks to share it, so nothing is uploaded that nobody shared. "Share game" opens a dialog (`#share-dialog`) that makes the link (`shortShareLink()`), then shows it with Copy and, where the device has one, Share buttons: a share sheet only opens straight after a tap, and on some browsers so does copying, so they can't wait for Firebase in the "Share game" tap itself. If Firebase can't be reached within 8 seconds, or refuses, the dialog shows the long link and says why. A `watch:` link's own short link is shared as it is. `isReplayCode()` checks a `watch:` code before it's looked up, so a broken link says there's no game rather than blaming the connection. Bot games and replays only load Firebase (`firebase()` in `game.html`) when they need it: to watch a `watch:` link, or to share.

`decodeReplay()` plays the moves through the engine, so a link can't hold an illegal move, and it refuses a game that isn't over. The game page's replay mode (`isReplay`, for both `replay:` and `watch:` links) opens at the starting position, from white's side, with nobody able to move: the players are "White" and "Black", flipping the board swaps their bars, and resigning and offering a draw are hidden.

## Past games

`past-games.html` (linked from the footers as `past-games`, without `.html`) lists your last 10 finished games in this browser, newest first, each opening its replay. `js/past-games.js` keeps them in local storage under `chess-past-games`, as `{ games, removed, seen }`: each game has its id (the game code, or `bot-<code>`), variant, your colour, who you played, the result, when it ended and its replay text. The game page's `showGameOver()` saves the game (`savePastGame()`), with when it ended, so opening an old one doesn't make it newest: Firebase's `lastMoveAt` for a game with a friend, and the bot game's own `endedAt` in `chess-bot-<code>`, which `saveBotGame()` keeps however often the game's opened again (it keeps `updatedAt` too, so the home page still clears it a day after it ended). A game with no known end (`endedAt` 0) sorts last and shows no date. Only the newest 10 are kept, so an older game found later doesn't push a newer one out.

Games that ended before past games were kept are found when the page opens: finished bot games still in `chess-bot-*` (the home page clears them a day after they end), and finished friend games from the `chess-color-*` codes, looked up in Firebase. Removing a game adds its id to `removed`, so that search doesn't bring it back. A code that's been looked up and found finished, gone, or never joined for a day goes in `seen` (`sawPastGame()`), so it isn't looked up again: only games still going are, on each visit. A lookup that fails is tried again next time.
