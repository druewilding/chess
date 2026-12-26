// Gladiator Chess in the browser: a piece with both its markers, the ★ for its
// captures and the heart with its hit points, then levelling up with its damage.

import { expect, test } from "@playwright/test";

import { TwoPlayerGame } from "./harness.js";

test.describe("Gladiator Chess", () => {
  let game;

  /** What's on a square, such as [3, 4] for e5: ".piece", ".level-marker" or ".damage-marker". */
  const on = (page, [rank, file], what) =>
    page.locator(`#chess-board .square[data-rank="${rank}"][data-file="${file}"] ${what}`);

  const E5 = [3, 4];
  const F7 = [1, 5];

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "gladiator", "white");
  });

  test.afterAll(async () => {
    await game?.close();
  });

  test("a wounded knight with a ★ becomes a rook that keeps its damage", async () => {
    const { white, black } = game.pages;
    await game.play("e4", "e5", "Nf3", "d6", "Nxe5", "dxe5-1");
    for (const page of [white, black]) {
      await expect(on(page, E5, ".level-marker")).toHaveText("★1");
      await expect(on(page, E5, ".damage-marker")).toHaveText("1");
    }

    await game.preview("Nxf7=R");
    await expect(on(white, F7, ".piece")).toHaveAttribute("alt", "white rook");
    await expect(on(white, F7, ".damage-marker")).toHaveText("2");
    await game.cancelPreview();
    await expect(on(white, E5, ".damage-marker")).toHaveText("1");

    await game.play("Nxf7=R");
    for (const page of [white, black]) {
      await expect(on(page, F7, ".piece")).toHaveAttribute("alt", "white rook");
      await expect(on(page, F7, ".damage-marker")).toHaveText("2");
      await expect(page.locator(".level-marker")).toHaveCount(0);
    }
  });
});
