// Pawn Storm Chess in the browser: both rows of pawns, which pawns can still move
// two squares, and en passant from the front row, on both players' boards.

import { expect, test } from "@playwright/test";

import { TwoPlayerGame } from "./harness.js";

test.describe("Pawn Storm Chess", () => {
  let game;

  const square = (page, name) =>
    page.locator(
      `#chess-board .square[data-rank="${8 - Number(name[1])}"][data-file="${"abcdefgh".indexOf(name[0])}"]`
    );

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "pawnstorm", "white");
  });

  test.afterAll(async () => {
    await game?.close();
  });

  test("plays from two rows of pawns", async () => {
    const { white, black } = game.pages;
    for (const page of [white, black]) {
      for (const color of ["white", "black"]) {
        await expect(page.locator(`#chess-board .piece[alt="${color} pawn"]`)).toHaveCount(16);
      }
    }

    // Black's pawn on d5 takes the e-pawn as it passes, on both boards
    await game.play("a4", "d5", "e5", "dxe4");
    for (const page of [white, black]) {
      await expect(square(page, "e4").locator(".piece")).toHaveAttribute("alt", "black pawn");
      await expect(square(page, "e5").locator(".piece")).toHaveCount(0);
      await expect(page.locator('#chess-board .piece[alt="white pawn"]')).toHaveCount(15);
    }

    // The b-pawn captures out of the way, and the one behind steps up: that was its first move
    await game.play("b5", "h5", "bxa6", "g5", "b3", "bxa6");
    await square(white, "b3").click();
    await expect(white.locator("#chess-board .legal-move")).toHaveCount(1);
    await expect(square(white, "b4")).toHaveClass(/legal-move/);

    // The c-pawn beside it started there, so it can still move two
    await square(white, "c3").click();
    await expect(square(white, "c4")).toHaveClass(/legal-move/);
    await expect(square(white, "c5")).toHaveClass(/legal-move/);
  });
});
