// The dialog asking what a move should be (here, Greedy Chess's) is only for the
// position it was opened on, so it closes when that changes or the game ends.
// Left open, its move could be played on an old position, rewinding the game.

import { expect, test } from "@playwright/test";

import { TwoPlayerGame } from "./harness.js";

const BASE = "http://localhost:3847";

// White's knight on c3 can take the queen on d5
const OPENING = ["e4", "d5", "exd5", "Qxd5", "Nc3", "Nf6"];

/** Select the knight and click the queen, which asks what the knight should be. */
async function openDialog(page) {
  await page.click('#chess-board .square[data-rank="5"][data-file="2"]');
  await page.click('#chess-board .square[data-rank="3"][data-file="3"]');
  await expect(page.locator(".promotion-overlay")).toBeVisible();
}

test.describe("Greedy Chess: the choice closes when the game changes behind it", () => {
  let game;

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "greedy", "white");
    await game.play(...OPENING);
  });

  test.afterAll(async () => {
    await game?.close();
  });

  test("on looking back through the moves, and it can be opened again after", async () => {
    const page = game.pages.white;
    await openDialog(page);
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".promotion-overlay")).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#game-status")).toHaveText("Your turn");
    await openDialog(page);
    await page.locator(".promotion-overlay").click({ position: { x: 5, y: 5 } });
    await expect(page.locator(".promotion-overlay")).toHaveCount(0);
  });

  test("when the opponent resigns", async () => {
    const { white, black } = game.pages;
    await openDialog(white);
    await black.click("#btn-resign");
    await black.click("#confirm-dialog-ok");
    await expect(white.locator("#game-over-overlay")).toBeVisible({ timeout: 10_000 });
    await expect(white.locator(".promotion-overlay")).toHaveCount(0);
  });
});

test.describe("cancelling a choice drops the move", () => {
  const at = (name) =>
    `#chess-board .square[data-rank="${8 - Number(name[1])}"][data-file="${"abcdefgh".indexOf(name[0])}"]`;

  // Each starts a bot game, plays some moves (or sets the board up), then clicks from and to
  const CHOICES = [
    {
      name: "greedy capture",
      variant: "greedy",
      moves: ["e2e4", "d7d5", "e4d5", "d8d5", "b1c3", "g8f6"],
      from: "c3",
      to: "d5",
    },
    { name: "level-up", variant: "levelup", moves: ["e2e4", "d7d5", "e4d5", "c7c6"], from: "d5", to: "c6" },
    {
      name: "promotion",
      variant: "guilty",
      board: { e1: ["king", "white"], h8: ["king", "black"], a7: ["pawn", "white"] },
      from: "a7",
      to: "a8",
    },
    {
      name: "Chess960 castling",
      variant: "guilty",
      board: { f1: ["king", "white"], h1: ["rook", "white"], a8: ["king", "black"] },
      castles: true,
      from: "f1",
      to: "g1",
    },
  ];
  const WAYS = {
    "the ×": (page) => page.click(".choice-cancel"),
    Esc: (page) => page.keyboard.press("Escape"),
    "a click outside": (page) => page.locator(".promotion-overlay").click({ position: { x: 5, y: 5 } }),
  };

  for (const { name, variant, moves = [], board, castles, from, to } of CHOICES) {
    test(name, async ({ page }) => {
      await page.goto(`${BASE}/game#bot:${variant}:white:cancel`);
      await expect(page.locator("#game-status")).toHaveText("Your turn");
      await page.evaluate(
        ({ moves, board, castles }) => {
          const { engine, ui } = window;
          const at = (name) => [8 - Number(name[1]), "abcdefgh".indexOf(name[0])];
          for (const move of moves) engine.makeMove(...at(move.slice(0, 2)), ...at(move.slice(2)));
          if (board) {
            engine.board = engine.board.map((rank) => rank.map(() => null));
            for (const [square, [type, color]] of Object.entries(board)) {
              const [rank, file] = at(square);
              engine.board[rank][file] = { type, color };
            }
          }
          if (castles) {
            // From f1, g1 is both a step for the king and where castling puts it
            engine.initialKingFile = 5;
            engine.initialRookFiles = { queen: 0, king: 7 };
          }
          ui.render();
        },
        { moves, board, castles }
      );
      const before = await page.evaluate(() => JSON.stringify([window.engine.board, window.engine.moveHistory.length]));

      for (const [way, cancel] of Object.entries(WAYS)) {
        await page.click(at(from));
        await page.click(at(to));
        await expect(page.locator(".promotion-overlay"), way).toBeVisible();
        await cancel(page);
        await expect(page.locator(".promotion-overlay"), way).toHaveCount(0);
        expect(await page.evaluate(() => window.ui.selectedSquare), way).toBeNull();
        await expect(page.locator("#confirm-move-bar")).toBeHidden();
        expect(
          await page.evaluate(() => JSON.stringify([window.engine.board, window.engine.moveHistory.length])),
          way
        ).toBe(before);
      }

      // Esc in a dialog on top (resigning) closes only that one
      await page.click(at(from));
      await page.click(at(to));
      await page.click("#btn-resign");
      await page.keyboard.press("Escape");
      await expect(page.locator("#confirm-dialog")).toBeHidden();
      await expect(page.locator(".promotion-overlay")).toBeVisible();
    });
  }
});

test("Greedy Chess: resigning to the bot closes the choice, or drops the move it made", async ({ page }) => {
  for (const chosen of [false, true]) {
    await page.goto(`${BASE}/game#bot:greedy:white:${chosen ? "choiceb" : "choicea"}`);
    await page.reload(); // (only the hash changed)
    await expect(page.locator("#game-status")).toHaveText("Your turn");
    await page.evaluate(() => {
      const squares = ["e2e4", "d7d5", "e4d5", "d8d5", "b1c3", "g8f6"];
      const at = (name) => [8 - Number(name[1]), "abcdefgh".indexOf(name[0])];
      for (const move of squares) window.engine.makeMove(...at(move.slice(0, 2)), ...at(move.slice(2)));
      window.ui.render();
    });
    await openDialog(page);
    if (chosen) {
      await page.locator(".promotion-choice").last().click();
      await expect(page.locator("#confirm-move-bar")).toBeVisible();
    }
    await page.click("#btn-resign");
    await page.click("#confirm-dialog-ok");
    await expect(page.locator("#game-over-overlay")).toBeVisible();
    await expect(page.locator(".promotion-overlay")).toHaveCount(0);
    await expect(page.locator("#confirm-move-bar")).toBeHidden();
  }
});

for (const way of ["×", "Esc"]) {
  test(`the game over box closes with ${way}`, async ({ page }) => {
    await page.goto(`${BASE}/game#bot:guilty:white:gameover`);
    await expect(page.locator("#game-status")).toHaveText("Your turn");
    await page.click("#btn-resign");
    await page.click("#confirm-dialog-ok");
    const box = page.locator("#game-over-overlay");
    await expect(box).toBeVisible();

    if (way === "×") {
      await page.click("#btn-close-game-over");
    } else {
      // Esc in the share dialog on top closes only that one
      // (opened directly, as "Share game" saves a replay to the live database)
      await page.evaluate(() => document.getElementById("share-dialog").showModal());
      await page.keyboard.press("Escape");
      await expect(page.locator("#share-dialog")).toBeHidden();
      await expect(box).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await expect(box).toBeHidden();
  });
}
