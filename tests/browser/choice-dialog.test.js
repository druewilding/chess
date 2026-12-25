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
