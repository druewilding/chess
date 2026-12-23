// Sharing a finished game: "Share game" saves it in Firebase under a short code
// (replays/<code>), and anyone with the watch:<code> link can step through it.
//
// The rules don't let anyone change or delete a shared game, so these tests
// can't tidy them up. They play the same games every time instead (Fool's mate,
// and resigning a bot game straight away), and a game's code comes from the game,
// so every run shares the same two games, and nothing new is left behind.

import { expect, test } from "@playwright/test";

import { TwoPlayerGame } from "./harness.js";

const BASE = "http://localhost:3847";
const WATCH_LINK = /\/game\.html#watch:[a-hjkmnp-z2-9]{8}$/;

/** Press "Share game" and return the link the share dialog makes. */
async function shareLink(page) {
  await page.click("#btn-share");
  const link = page.locator("#share-dialog-link");
  await expect(link).toHaveValue(/^http/, { timeout: 15_000 });
  // The note says it's the long link: Firebase couldn't save it (are the rules deployed?)
  await expect(page.locator("#share-dialog-note")).toBeHidden();
  const url = await link.inputValue();
  await page.click("#share-dialog button[value=close]");
  return url;
}

/** The moves in a page's move list, as notation. */
function moveList(page) {
  return page.locator("#move-list .move-notation").allTextContents();
}

test.describe("Sharing a game with a friend", () => {
  let game;
  let viewer;

  test.beforeAll(async ({ browser }) => {
    game = await TwoPlayerGame.create(browser, "guilty", "white");
    viewer = await browser.newContext();
  });

  test.afterAll(async () => {
    await viewer?.close();
    await game?.close();
  });

  test("both players share the same short link, and anyone can watch it", async () => {
    await game.play("f3", "e5", "g4", "Qh4#");
    await game.dismissGameOver("white");
    await game.dismissGameOver("black");

    const link = await shareLink(game.pages.white);
    expect(link).toMatch(WATCH_LINK);
    expect(await shareLink(game.pages.black)).toBe(link);

    // Someone else opens it at the start, and can't move
    const page = await viewer.newPage();
    await page.goto(link);
    await expect(page.locator("#game-status")).toHaveText("Move 0 / 4", { timeout: 10_000 });
    await expect(page.locator("#game-crumb")).toHaveText("Replay");
    await expect(page.locator("#player-label")).toHaveText("White");
    await expect(page.locator("#opponent-label")).toHaveText("Black");
    await expect(page.locator("#btn-resign")).toBeHidden();
    await expect(page.locator("#btn-draw")).toBeHidden();
    expect(await page.evaluate(() => window.ui.interactive)).toBe(false);
    expect(await moveList(page)).toEqual(["f3", "e5", "g4", "Qh4#"]);

    // Steps through it to the end
    await page.click("#btn-review-next");
    await expect(page.locator("#game-status")).toHaveText("Move 1 / 4");
    await page.click("#btn-review-end");
    await expect(page.locator("#game-status")).toHaveText("Black won by checkmate");

    // Sharing it again passes on the same link
    expect(await shareLink(page)).toBe(link);
  });

  test("nobody can change or delete a shared game", async () => {
    const link = await shareLink(game.pages.white);
    const code = link.split("#watch:")[1];
    const replayUrl = `${game.databaseURL}/replays/${code}.json`;

    const page = await viewer.newPage();
    const statuses = await page.evaluate(async (url) => {
      const overwrite = await fetch(url, {
        method: "PUT",
        body: JSON.stringify({ replay: "guilty:-::white-resigned", createdAt: 0 }),
      });
      const remove = await fetch(url, { method: "DELETE" });
      const read = await fetch(url).then((response) => response.json());
      return { overwrite: overwrite.status, remove: remove.status, replay: read?.replay };
    }, replayUrl);

    expect(statuses.overwrite).toBe(401);
    expect(statuses.remove).toBe(401);
    expect(statuses.replay).toBe("guilty:-:f2f3e7e5g2g4d8h4:-");
  });

  test("both players' past games list it, and open its replay", async () => {
    for (const [colour, result] of [
      ["white", "Lost by checkmate"],
      ["black", "Won by checkmate"],
    ]) {
      const page = game.pages[colour];
      await page.goto(`${BASE}/past-games.html`);
      const row = page.locator("#past-games-list li").first();
      await expect(row).toContainText("Guilty Chess");
      await expect(row).toContainText(`Against a friend, as ${colour}`);
      await expect(row).toContainText(result);

      await row.locator("a").click();
      await expect(page.locator("#game-status")).toHaveText("Move 0 / 4", { timeout: 10_000 });
      expect(await moveList(page)).toEqual(["f3", "e5", "g4", "Qh4#"]);
      await page.goBack();
    }
  });
});

test.describe("Sharing a game against the bot", () => {
  test("a bot game gets a short link too", async ({ browser }) => {
    const player = await browser.newContext();
    const viewer = await browser.newContext();
    try {
      const page = await player.newPage();
      await page.goto(`${BASE}/game.html#bot:guilty:white:sharetest`);
      await expect(page.locator("#game-status")).toHaveText("Your turn");
      await page.click("#btn-resign");
      await page.click("#confirm-dialog-ok");
      await page.click("#btn-review-game");

      const link = await shareLink(page);
      expect(link).toMatch(WATCH_LINK);

      const watching = await viewer.newPage();
      await watching.goto(link);
      await expect(watching.locator("#game-status")).toHaveText("Black won by resignation", { timeout: 10_000 });
    } finally {
      await player.close();
      await viewer.close();
    }
  });
});
