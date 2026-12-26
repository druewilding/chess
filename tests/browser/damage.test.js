// Damage Chess in the browser: the ring on a piece that would be damaged, the
// hearts with each piece's hit points on both boards and in previews, then taking it.

import { expect, test } from "@playwright/test";

import { TwoPlayerGame } from "./harness.js";

test.describe("Damage Chess", () => {
  let game;

  const square = ([rank, file]) => `#chess-board .square[data-rank="${rank}"][data-file="${file}"]`;
  const heart = (page, at) => page.locator(`${square(at)} .damage-marker`);
  const piece = (page, at) => page.locator(`${square(at)} .piece`);

  const C3 = [5, 2];
  const D5 = [3, 3];

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "damage", "white");
  });

  test.afterAll(async () => {
    await game?.close();
  });

  test("a hit leaves both pieces where they are, and the next one takes the queen", async () => {
    const { white, black } = game.pages;
    // Every piece starts with a heart, except the kings
    for (const page of [white, black]) {
      await expect(page.locator(".damage-marker")).toHaveCount(30);
      await expect(heart(page, [0, 3])).toHaveText("4");
      await expect(heart(page, [7, 0])).toHaveText("3");
      await expect(heart(page, [7, 4])).toHaveCount(0);
    }

    await game.play("e4", "d5", "exd5", "Qxd5", "Nc3", "a6");

    await white.click(square(C3));
    await expect(white.locator(square(D5))).toHaveClass(/legal-hit/);
    await white.click(square(C3)); // selects it again

    await game.preview("Nxd5");
    await expect(heart(white, D5)).toHaveText("2");
    await expect(piece(white, C3)).toHaveAttribute("alt", "white knight");
    await expect(white.locator(".move-notation--pending")).toHaveText("Nxd5-2");
    await game.cancelPreview();
    await expect(heart(white, D5)).toHaveText("4");

    await game.play("Nxd5-2");
    for (const page of [white, black]) {
      await expect(heart(page, D5)).toHaveText("2");
      await expect(piece(page, D5)).toHaveAttribute("alt", "black queen");
      await expect(piece(page, C3)).toHaveAttribute("alt", "white knight");
    }
    await game.assertCaptures("white", { upper: ["pawn"], lower: ["pawn"] });

    await game.play("a5", "Nxd5");
    for (const page of [white, black]) {
      await expect(piece(page, D5)).toHaveAttribute("alt", "white knight");
      await expect(heart(page, D5)).toHaveText("2"); // the knight's own
    }
    await game.assertCaptures("white", { upper: ["pawn"], lower: ["pawn", "queen"] });
  });
});
