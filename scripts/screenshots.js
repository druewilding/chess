// Takes the variant pictures in assets/images, from the real board so they match
// the game exactly:
//
// - a screenshot per variant: the whole board, set up to show off what makes the
//   variant different, on a transparent background so it suits light and dark
//   pages alike
// - an icon per variant (assets/images/icons): a 3×3 corner of a board showing
//   one move, for the list of variants on the home page
// - the share image (assets/images/og-image.jpg), the picture a link to the site
//   shows in chats and on social media: scripts/og-image.html, made from the
//   screenshots and icons, so it's taken last
//
//   npm run screenshots              # all of them
//   npm run screenshots -- risky     # just the ones whose file name contains "risky"
//   npm run screenshots -- icons     # just the icons
//   npm run screenshots -- og        # just the share image
//
// Each shot opens a bot game on a local server, sets up a position on the engine
// (window.engine and window.ui are exposed on localhost), selects a piece so its
// moves show, and captures the board. No Firebase config is needed.

import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";

import { chromium } from "@playwright/test";

const PORT = 3848;
const BASE = `http://localhost:${PORT}`;

// The board is drawn at its full 480px width, with room around it for its shadow
const VIEWPORT = { width: 900, height: 900 };
const MARGIN = 24;
const SCALE = 2;
const WEBP_QUALITY = 0.85;

// Icons are shown at about a third of their size, so they hide the coordinates
// and draw the capture corners and move dots heavier to stay readable
const ICON_STYLE = `
  .coord { display: none; }
  .square.legal-capture::after { --capture-corners: 80%; }
  .square.legal-move::after { width: 34%; height: 34%; }
  .square.legal-hit::after { border-width: 5px; }
`;

const BACK_RANK = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"];

/**
 * A board from a list of pieces: { e4: "white pawn", ... }. Empty squares are left
 * out. "guilty white knight" is a guilty piece, for Guilty Chess, and "+1 white
 * knight" one that has captured once, for Level-Up Chess. "-1 white knight" has
 * taken a point of damage, for Damage Chess. "+1 -1 white knight" is both, for
 * Gladiator Chess.
 */
function board(pieces) {
  return Object.entries(pieces).map(([square, piece]) => {
    const words = piece.split(" ");
    const guilty = words.includes("guilty");
    const captures = Number(words.find((word) => word.startsWith("+")) ?? 0);
    const damage = -Number(words.find((word) => word.startsWith("-")) ?? 0);
    const [color, type] = words.slice(-2);
    return { square, color, type, ...(guilty && { guilty }), ...(captures && { captures }), ...(damage && { damage }) };
  });
}

/** The standard starting position as a list of pieces, ready to change. */
function startingPieces(backRank = BACK_RANK) {
  const pieces = {};
  "abcdefgh".split("").forEach((file, i) => {
    pieces[`${file}8`] = `black ${backRank[i]}`;
    pieces[`${file}7`] = "black pawn";
    pieces[`${file}2`] = "white pawn";
    pieces[`${file}1`] = `white ${backRank[i]}`;
  });
  return pieces;
}

// One entry per image. Each shot either plays `moves` (from–to pairs, white
// first, ending with white to move, and "=amazon" after a promotion) or sets up `pieces`, then selects `select`.
// `target` is then clicked too, to open the choice a move there gives (Greedy and Level-Up Chess).
// A shot with `crop` (the top-left and bottom-right squares, e.g. "a3:c1") is an
// icon: just those squares, without coordinates.
const SHOTS = [
  {
    file: "ice-skate-chess.webp",
    variant: "iceskate",
    // The queen can only stop at the far end of each line
    moves: ["d2d4", "e7e5", "d1d3", "e5d4"],
    select: "d3",
  },
  {
    file: "angry-chess.webp",
    variant: "angry",
    // The queen can capture her own pawns
    moves: ["d2d4", "d7d5", "d1d3", "c8f5"],
    select: "d3",
  },
  {
    file: "risky-chess.webp",
    variant: "risky",
    // No check: the queen can take the king
    moves: ["c2c4", "d7d5", "d1a4", "d5c4"],
    select: "a4",
  },
  {
    file: "dark-chess.webp",
    variant: "dark",
    // The queen's torch lights up the pawns in her path
    moves: ["c2c3", "d7d5", "d2d4", "e7e6", "d1b3", "g8f6", "b3c4", "f8e7"],
    select: "c4",
  },
  {
    file: "superchess.webp",
    variant: "superchess",
    // Black takes the queen, but the pawn promotes to an Amazon, taking the
    // rook. She comes to the centre, where the knight attacks her: she moves
    // like a queen and a knight, so she can take it with a knight's jump
    moves: [
      ...["e2e4", "d7d5", "e4d5", "c7c6", "d5c6", "c8g4", "c6b7", "g4d1"],
      ...["b7a8=amazon", "d1g4", "a8e4", "g8f6"],
    ],
    select: "e4",
  },
  {
    file: "guilty-chess.webp",
    variant: "guilty",
    // The pawn that took on d5 is guilty (the red-and-white chip), so it can't take on c6
    moves: ["e2e4", "d7d5", "e4d5", "c7c6"],
    select: "d5",
  },
  {
    file: "greedy-chess.webp",
    variant: "greedy",
    // Black defended the queen, but the knight can take it and become a queen
    moves: ["e2e4", "d7d5", "e4d5", "d8d5", "b1c3", "g8f6"],
    select: "c3",
    target: "d5",
  },
  {
    file: "level-up-chess.webp",
    variant: "levelup",
    // The queen has captured once (★1), so taking the knight could make her an Amazon
    moves: ["e2e4", "e7e5", "d2d4", "e5d4", "d1d4", "g8f6"],
    select: "d4",
  },
  {
    file: "damage-chess.webp",
    variant: "damage",
    // The knight on f7 has hit the queen, who got away with 2 of her 4 hit points left (her heart is half drained).
    // Now it can hit the rook (the dashed ring)
    moves: [...["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6"], ...["f3g5", "f8c5", "g5f7", "d7d6", "f7d8", "d8e7"]],
    select: "f7",
  },
  {
    file: "gladiator-chess.webp",
    variant: "gladiator",
    // The knight has taken a pawn (★1), and another has hit it (1 hit point left). If it
    // takes the pawn on f7, it can become a rook, with 2 hit points left
    moves: ["e2e4", "e7e5", "g1f3", "d7d6", "f3e5", "d6e5"],
    select: "e5",
  },
  {
    file: "pawn-storm-chess.webp",
    variant: "pawnstorm",
    // The front rows have met. The e-pawn can still move two squares, or take on d4
    moves: ["g3g5", "h6g5", "h3h5", "d6d4"],
    select: "e3",
  },
  {
    file: "chess-960.webp",
    variant: "iceskate-960",
    // A shuffled back rank
    pieces: startingPieces(["bishop", "bishop", "knight", "rook", "king", "rook", "queen", "knight"]),
  },

  // Icons: the bottom-left 3×3 corner of a board, with the kings kept outside it
  {
    file: "icons/iceskate.webp",
    variant: "iceskate",
    // The rook can only stop at the far end of each line
    pieces: { a1: "white rook", a4: "white pawn", d1: "white king", h8: "black king" },
    select: "a1",
    crop: "a3:c1",
  },
  {
    file: "icons/angry.webp",
    variant: "angry",
    // The knight can capture its own pawn
    pieces: { a1: "white knight", b3: "white pawn", e1: "white king", e8: "black king" },
    select: "a1",
    crop: "a3:c1",
  },
  {
    file: "icons/risky.webp",
    variant: "risky",
    // The queen can capture the king
    pieces: { c1: "white queen", a3: "black king", h1: "white king" },
    select: "c1",
    crop: "a3:c1",
  },
  {
    file: "icons/dark.webp",
    variant: "dark",
    // In an endgame, the bishop's torch along the long diagonal reveals a hidden knight
    pieces: { a1: "white bishop", c3: "black knight", e1: "white king", h8: "black king" },
    select: "a1",
    crop: "a3:c1",
  },
  {
    file: "icons/guilty.webp",
    variant: "guilty",
    // The guilty pawn can't take either of the black pawns
    pieces: { b2: "guilty white pawn", a3: "black pawn", c3: "black pawn", e1: "white king", e8: "black king" },
    select: "b2",
    crop: "a3:c1",
  },
  {
    file: "icons/greedy.webp",
    variant: "greedy",
    // The pawn can take the queen, and become one
    pieces: { b2: "white pawn", c3: "black queen", h1: "white king", e8: "black king" },
    select: "b2",
    crop: "a3:c1",
  },
  {
    file: "icons/levelup.webp",
    variant: "levelup",
    // The pawn has captured once, so taking the knight could make it a bishop or a knight
    pieces: { b2: "+1 white pawn", c3: "black knight", h1: "white king", e8: "black king" },
    select: "b2",
    crop: "a3:c1",
  },
  {
    file: "icons/damage.webp",
    variant: "damage",
    // The queen has 3 hit points left, so the bishop can damage her but not take her
    pieces: { a1: "white bishop", c3: "-1 black queen", h2: "white king", e8: "black king" },
    select: "a1",
    crop: "a3:c1",
  },
  {
    file: "icons/gladiator.webp",
    variant: "gladiator",
    // The wounded knight can only damage the rook, but it has a ★, so it can level up by taking the pawn
    pieces: { a1: "+1 -1 white knight", b3: "black rook", c2: "black pawn", h1: "white king", e8: "black king" },
    select: "a1",
    crop: "a3:c1",
  },
  {
    file: "icons/pawnstorm.webp",
    variant: "pawnstorm",
    // Both rows of white's pawns, with black's right up against them. (Rows 2 to 4, where the pawns meet)
    pieces: {
      ...{ b2: "white pawn", c2: "white pawn", d2: "white pawn" },
      ...{ b3: "white pawn", c3: "white pawn", d3: "white pawn" },
      ...{ b4: "black pawn", d4: "black pawn", e1: "white king", e8: "black king" },
    },
    select: "c3",
    crop: "b4:d2",
  },
  {
    file: "icons/superchess.webp",
    variant: "superchess",
    // An Amazon can go anywhere around it
    pieces: { b2: "white amazon", e1: "white king", e8: "black king" },
    select: "b2",
    crop: "a3:c1",
  },
];

/** Turn "e4" into the engine's { rank, file }: rank 0 is the 8th rank. */
function square(name) {
  return { rank: 8 - Number(name[1]), file: "abcdefgh".indexOf(name[0]) };
}

async function setUpPosition(page, shot) {
  // From–to pairs, with a promotion after "=": "b7a8=amazon"
  const moves = (shot.moves ?? []).map((move) => [
    square(move.slice(0, 2)),
    square(move.slice(2, 4)),
    move.split("=")[1] ?? null,
  ]);
  const pieces = shot.pieces ? board(shot.pieces).map((p) => ({ ...p, ...square(p.square) })) : null;

  const problem = await page.evaluate(
    ({ moves, pieces }) => {
      const engine = window.engine;
      if (pieces) {
        const position = Array.from({ length: 8 }, () => Array(8).fill(null));
        for (const { rank, file, square: _square, ...piece } of pieces) position[rank][file] = piece;
        engine.reset(position);
      }
      let lastMove = null;
      for (const [from, to, promotion] of moves) {
        lastMove = engine.makeMove(from.rank, from.file, to.rank, to.file, promotion);
        if (!lastMove) return `illegal move from ${JSON.stringify(from)} to ${JSON.stringify(to)}`;
      }
      if (engine.turn !== "white") return "the position must end with white to move";

      // Redraw the board from the engine, highlighting the last move
      window.ui.lastMove = lastMove;
      window.ui.render();
      return null;
    },
    { moves, pieces }
  );
  if (problem) throw new Error(`${shot.file}: ${problem}`);
}

async function takeShot(browser, shot) {
  // Icons are shown small, so 1× (180px) is already sharp enough
  const deviceScaleFactor = shot.crop ? 1 : SCALE;
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor, colorScheme: "light" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(`${BASE}/game#bot:${shot.variant}:white`);
  await page.waitForSelector("#chess-board .square");
  await page.waitForFunction(() => document.getElementById("game-status").textContent.includes("Your turn"));
  // klods-css comes from a CDN: without it the board is unstyled, with page text around it
  const styled = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--klods-color-accent").trim()
  );
  if (!styled) throw new Error(`${shot.file}: klods-css didn't load from the CDN, so the page is unstyled`);

  await setUpPosition(page, shot);
  for (const name of [shot.select, shot.target].filter(Boolean)) {
    const { rank, file } = square(name);
    await page.click(`#chess-board .square[data-rank="${rank}"][data-file="${file}"]`);
  }

  // Transparent page, and no animations mid-capture
  await page.addStyleTag({
    content: `html, body, .page { background: transparent; }
      *, *::before, *::after { transition: none; animation: none; }
      ${shot.crop ? ICON_STYLE : ""}`,
  });
  await page.waitForTimeout(300);

  const png = await page.screenshot({ omitBackground: true, clip: await clipFor(page, shot) });
  const path = `assets/images/${shot.file}`;
  await mkdir(path.slice(0, path.lastIndexOf("/")), { recursive: true });
  await writeFile(path, await toWebp(page, png));
  await page.close();

  if (errors.length) throw new Error(`${shot.file}: page errors: ${errors.join(", ")}`);
  console.log(`✓ ${path}`);
}

/** The area to capture: the board with room for its shadow, or just the cropped squares. */
async function clipFor(page, shot) {
  const squareBox = async (name) => {
    const { rank, file } = square(name);
    return page.locator(`#chess-board .square[data-rank="${rank}"][data-file="${file}"]`).boundingBox();
  };

  if (shot.crop) {
    const [topLeft, bottomRight] = shot.crop.split(":");
    const from = await squareBox(topLeft);
    const to = await squareBox(bottomRight);
    return { x: from.x, y: from.y, width: to.x + to.width - from.x, height: to.y + to.height - from.y };
  }

  const box = await page.locator("#chess-board").boundingBox();
  return {
    x: box.x - MARGIN,
    y: box.y - MARGIN,
    width: box.width + MARGIN * 2,
    height: box.height + MARGIN * 2,
  };
}

/**
 * Playwright only saves PNG or JPEG, and JPEG can't be transparent, so the
 * browser re-encodes the PNG as WebP: transparent, and a fraction of the size.
 */
async function toWebp(page, png) {
  const dataUrl = await page.evaluate(
    async ({ base64, quality }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", quality);
    },
    { base64: png.toString("base64"), quality: WEBP_QUALITY }
  );
  if (!dataUrl.startsWith("data:image/webp")) throw new Error("This browser can't encode WebP");
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

// The share image: 1200×630 is the size Facebook, LinkedIn, Slack and the rest
// expect. JPEG, since not every site shows WebP, and it needn't be transparent.
const OG_IMAGE = "og-image.jpg";
const OG_SIZE = { width: 1200, height: 630 };

async function takeOgImage(browser) {
  const page = await browser.newPage({ viewport: OG_SIZE, colorScheme: "dark" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(`${BASE}/scripts/og-image.html`);
  await page.waitForSelector("body[data-ready]");
  const styled = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--klods-color-accent").trim()
  );
  if (!styled) throw new Error(`${OG_IMAGE}: klods-css didn't load from the CDN, so the page is unstyled`);

  const path = `assets/images/${OG_IMAGE}`;
  await writeFile(path, await page.screenshot({ type: "jpeg", quality: 88 }));
  await page.close();

  if (errors.length) throw new Error(`${OG_IMAGE}: page errors: ${errors.join(", ")}`);
  console.log(`✓ ${path}`);
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(BASE);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error(`The local server didn't start on port ${PORT}`);
}

const filter = process.argv[2];
const shots = filter ? SHOTS.filter((shot) => shot.file.includes(filter)) : SHOTS;
const ogImage = !filter || OG_IMAGE.includes(filter);
if (shots.length === 0 && !ogImage) {
  console.error(`No screenshots match "${filter}"`);
  process.exit(1);
}

const server = spawn("npx", ["serve", ".", "-l", String(PORT), "--no-clipboard"], { stdio: "ignore" });
try {
  await waitForServer();
  const browser = await chromium.launch();
  try {
    for (const shot of shots) await takeShot(browser, shot);
    if (ogImage) await takeOgImage(browser);
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}
