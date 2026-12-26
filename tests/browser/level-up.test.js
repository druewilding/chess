// Level-Up Chess in the browser: the marker for a piece's captures, on both
// players' boards and in the move preview, and the choice to level up.

import { expect, test } from "@playwright/test";

import { TwoPlayerGame } from "./harness.js";

test.describe("Level-Up Chess", () => {
  let game;

  /** The marker on a square, such as [2, 2] for c6. */
  const marker = (page, [rank, file]) =>
    page.locator(`#chess-board .square[data-rank="${rank}"][data-file="${file}"] .level-marker`);
  const piece = (page, [rank, file]) =>
    page.locator(`#chess-board .square[data-rank="${rank}"][data-file="${file}"] .piece`);

  const C6 = [2, 2];
  const D5 = [3, 3];

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "levelup", "white");
  });

  test.afterAll(async () => {
    await game?.close();
  });

  test("both players see the marker, and the piece that levels up without one", async () => {
    const { white, black } = game.pages;
    await game.play("e4", "d5", "exd5");
    for (const page of [white, black]) await expect(marker(page, D5)).toHaveText("+1");

    // En passant can level a pawn up too
    await game.play("a6", "a3", "c5");
    await game.preview("dxc6");
    await expect(marker(white, C6)).toHaveText("+2");
    await game.cancelPreview();
    await expect(marker(white, D5)).toHaveText("+1");

    await game.play("dxc6=N");
    for (const page of [white, black]) {
      await expect(piece(page, C6)).toHaveAttribute("alt", "white knight");
      await expect(page.locator(".level-marker")).toHaveCount(0);
      await expect(piece(page, [3, 2])).toHaveCount(0); // the pawn it took
    }
  });
});
