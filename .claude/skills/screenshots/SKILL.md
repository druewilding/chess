---
name: screenshots
description: Take or retake the variant screenshots and icons in assets/images (shown on the home page and in the README). Use when adding a new variant, when the board or page design changes, or when asked to update the screenshots or icons.
---

# Variant screenshots and icons

Each variant has one screenshot in `assets/images/`, named in its `screenshot` field in `js/variants.js`. The home page shows it beside the rules, and the README shows it under the variant's heading. Chess960 has its own, `chess-960.webp`.

Each variant also has an icon in `assets/images/icons/<id>.webp`, named in its `icon` field. It's the picture beside the variant's name in the list on the home page.

All of them are taken from the real board by `scripts/screenshots.js`, so they look exactly like the game (the move dots, capture corners, Dark Chess fog). Never draw them by hand or in CSS.

Screenshots are:

- just the board, at its full 480px width, with 24px around it for its shadow
- a transparent background, so they suit light and dark pages (the README on GitHub, the home page in either theme)
- 2× pixel density (about 1046px square)
- WebP at quality 0.85, about 40 KB each. Not JPEG (no transparency) and not PNG (four times the size). Playwright only saves PNG, so the script has the browser re-encode it.
- white to move, with one white piece selected so its moves show what makes the variant different
- the last move highlighted, as in a real game

Icons are:

- the bottom-left 3×3 corner of a board (a1 to c3), without coordinates, at 1× (about 180px square; the page shows them at 56px)
- drawn with heavier capture corners and move dots (`ICON_STYLE`), so they're still readable that small
- one move: a white piece selected, with dots where it can go and corners on what it can capture, showing the variant's rule
- set up with `pieces`, with both kings outside the corner unless a king is the point (as in Risky Chess)
- WebP, about 3 KB each

## Taking them

```sh
npm run screenshots            # all of them
npm run screenshots -- risky   # only the files whose name contains "risky"
npm run screenshots -- icons   # only the icons
```

The script starts its own server on port 3848, opens a bot game for each shot, sets up the position through `window.engine` and `window.ui` (exposed on localhost only, see `game.html`), clicks the piece to select it, and saves the board. It doesn't need Firebase or `.env`.

## Adding a shot for a new variant

1. Make sure the variant has a `screenshot` path in `js/variants.js`, e.g. `assets/images/mirror-chess.webp`.
2. Add an entry to `SHOTS` in `scripts/screenshots.js`, with a comment saying what it shows:

   ```js
   {
     file: "mirror-chess.webp",
     variant: "mirror", // a variant key, as in game#bot:<key>:white
     // The knight jumps to the mirrored square
     moves: ["e2e4", "e7e5", "g1f3", "b8c6"], // from–to pairs, white first
     select: "f3", // the white piece to select
   },
   ```

   If the rule is a choice made on capturing, add `target`, the square to click after `select`, to show its dialog (see the Greedy Chess shot).

   A promotion goes after `=`: `"b7a8=amazon"` (see the Superchess shot). Only give `pieces` instead of `moves` for a board no game could reach in a few moves, such as Chess960's starting position.

3. Pick a position from a game someone could really play, that shows the variant's rule as clearly as possible:
   - Every move should make sense for a player: an opening, a gambit, a trap, or a mistake the variant invites (walking into a pawn you can't see in Dark Chess, ignoring "check" in Risky Chess). Never a board that no game could reach.
   - Select a piece whose highlighted moves show the rule: capture corners on the squares that are only possible in this variant, dots where it can go.
   - Keep it to a few moves from the start, so the board is easy to read.
   - The moves must end with white to move (an even number of moves). The script stops with an error if a move is illegal in that variant or it's black's turn.

4. Run `npm run screenshots -- <name>`.

## Adding an icon for a new variant

1. Give the variant `icon: "assets/images/icons/<id>.webp"` in `js/variants.js` (a unit test checks the name).
2. Add an entry to `SHOTS` with `crop: "a3:c1"`:

   ```js
   {
     file: "icons/mirror.webp",
     variant: "mirror",
     // The knight jumps to the mirrored square
     pieces: { a1: "white knight", e1: "white king", e8: "black king" },
     select: "a1",
     crop: "a3:c1",
   },
   ```

   Icons have no coordinates, so the corner can stand for any 3×3 part of the board: a guilty pawn on b2 reads as one that has captured its way up the board. Keep what's in it believable all the same. In Dark Chess, keep it mostly dark: each of your own pieces lights its square. Put only the pieces the move needs in the corner, and anything that limits the move (a blocking pawn, the kings) just outside it. The real legal moves are drawn, so if extra dots clutter the corner, block those lines from outside it. If the move doesn't fit in the corner, crop another 3×3 part with the same square colours, such as `b4:d2` for Pawn Storm Chess, where the two sides' pawns meet.

3. Run `npm run screenshots -- icons` and look at the icon on the home page, where it's small.

## The share image

`assets/images/og-image.jpg` is the picture a link to the site shows in chats and on social media (the `og:image` in each page's head). It's `scripts/og-image.html` at 1200×630: the Superchess screenshot beside the name and every variant in `VARIANTS` with its icon, on the dark theme. It's JPEG, as not every site shows WebP, at about 100 KB.

It's made from the other images, so `npm run screenshots` takes it last, and `npm run screenshots -- og` takes only it. Retake it when a variant is added (it lists them all), or when the screenshots, icons or design change. Check the text all fits, with the eleven variants in two columns (in alphabetical order, down the first and then the second).

## Checking them

Look at every image you took (open it with the Read tool) before calling it done. Check that:

- the board shows the position you meant, with the right piece selected (yellow square)
- the move dots and capture corners show the variant's rule
- the last move is highlighted (in Dark Chess the opponent's last move stays hidden; that's correct)
- the corners are rounded and the background is transparent, with a soft shadow

If the board or page design changes, retake all of them so they stay alike.
