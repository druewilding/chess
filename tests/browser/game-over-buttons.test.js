// Once a game is over, nobody can resign or offer a draw, even while going back
// through its history (where the engine holds an earlier position, which isn't over).

import { expect, test } from "@playwright/test";

import { TwoPlayerGame } from "./harness.js";

async function assertButtonsDisabled(game, color) {
  const page = game.pages[color];
  await expect(page.locator("#btn-resign")).toBeDisabled();
  await expect(page.locator("#btn-draw")).toBeDisabled();
}

async function assertDisabledThroughHistory(game, color, moveCount) {
  await game.dismissGameOver(color);
  await assertButtonsDisabled(game, color);
  for (let i = 0; i < moveCount; i++) {
    await game.goToMove(color, i);
    await assertButtonsDisabled(game, color);
  }
  await game.goToLive(color);
  await assertButtonsDisabled(game, color);
}

test.describe("Game over — no resigning or offering a draw after resigning", () => {
  let game;

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "guilty", "white");
  });

  test.afterAll(async () => {
    await game?.close();
  });

  test("the buttons stay disabled in history review", async () => {
    await game.play("e4", "e5", "Nf3", "Nc6");
    await game.resign("white");
    await game.assertGameOver("white", "You Lose", "by resignation");
    await game.assertGameOver("black", "You Win!");

    await assertDisabledThroughHistory(game, "white", 4);
    await assertDisabledThroughHistory(game, "black", 4);
  });
});

test.describe("Game over — no resigning or offering a draw after checkmate", () => {
  let game;

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "guilty", "white");
  });

  test.afterAll(async () => {
    await game?.close();
  });

  test("the buttons stay disabled in history review", async () => {
    await game.play("f3", "e5", "g4", "Qh4#");
    await game.assertGameOver("white", "You Lose", "by checkmate");
    await game.assertGameOver("black", "You Win!");

    await assertDisabledThroughHistory(game, "white", 4);
    await assertDisabledThroughHistory(game, "black", 4);
  });
});
