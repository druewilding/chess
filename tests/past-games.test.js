import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import {
  describeResult,
  forgetPastGame,
  knowsPastGame,
  MAX_PAST_GAMES,
  pastGame,
  pastGames,
  rememberPastGame,
  sawPastGame,
} from "../js/past-games.js";
import { decodeReplay } from "../js/replay.js";
import { chess } from "./harness.js";

/** Local storage, in memory. */
function storage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
  };
}

/** A past game that ended at `endedAt`. */
function game(id, endedAt) {
  return { id, variant: "dark", colour: "white", against: "bot", result: "white", endedAt, replay: "" };
}

describe("past games", () => {
  it("keeps a finished game with its replay", () => {
    const fool = chess("risky").play("f3", "e5", "g4", "Qh4", "a3", "Qxe1");
    const saved = pastGame(fool.engine, {
      id: "k3x9qd2a",
      variant: "risky",
      colour: "white",
      against: "friend",
      endedAt: 1000,
    });
    expect(saved).toMatchObject({ id: "k3x9qd2a", against: "friend", result: "black", endedAt: 1000 });

    const replayed = new ChessEngine();
    decodeReplay(replayed, saved.replay);
    expect(replayed.board).toEqual(fool.engine.board);
  });

  it("lists games newest first", () => {
    const store = storage();
    rememberPastGame(game("a", 1), store);
    rememberPastGame(game("c", 3), store);
    rememberPastGame(game("b", 2), store);
    expect(pastGames(store).map(({ id }) => id)).toEqual(["c", "b", "a"]);
  });

  it(`keeps only the newest ${MAX_PAST_GAMES}`, () => {
    const store = storage();
    for (let i = 1; i <= MAX_PAST_GAMES + 2; i++) rememberPastGame(game(`game ${i}`, i), store);
    const ids = pastGames(store).map(({ id }) => id);
    expect(ids).toHaveLength(MAX_PAST_GAMES);
    expect(ids[0]).toBe(`game ${MAX_PAST_GAMES + 2}`);
    expect(ids).not.toContain("game 1");
    expect(ids).not.toContain("game 2");

    // An older game found later doesn't push a newer one out
    rememberPastGame(game("old", 0), store);
    expect(pastGames(store).map(({ id }) => id)).toEqual(ids);
  });

  it("doesn't keep the same game twice", () => {
    const store = storage();
    rememberPastGame(game("a", 1), store);
    rememberPastGame(game("a", 5), store);
    expect(pastGames(store)).toEqual([game("a", 1)]);
  });

  it("doesn't bring back a game you removed", () => {
    const store = storage();
    rememberPastGame(game("a", 1), store);
    rememberPastGame(game("b", 2), store);
    forgetPastGame("a", store);
    expect(pastGames(store).map(({ id }) => id)).toEqual(["b"]);
    expect(knowsPastGame("a", store)).toBe(true);

    rememberPastGame(game("a", 1), store);
    expect(pastGames(store).map(({ id }) => id)).toEqual(["b"]);
  });

  it("starts empty, and copes with storage it can't read", () => {
    const store = storage();
    expect(pastGames(store)).toEqual([]);
    store.setItem("chess-past-games", "{not json");
    expect(pastGames(store)).toEqual([]);
    rememberPastGame(game("a", 1), store);
    expect(pastGames(store)).toHaveLength(1);
  });

  it("describes how it went, from your side", () => {
    expect(describeResult({ result: "white", resultReason: "checkmate", colour: "white" })).toEqual({
      outcome: "won",
      text: "Won by checkmate",
    });
    expect(describeResult({ result: "white", resultReason: "resignation", colour: "black" })).toEqual({
      outcome: "lost",
      text: "Lost by resignation",
    });
    expect(describeResult({ result: "draw", resultReason: "agreement", colour: "black" })).toEqual({
      outcome: "drew",
      text: "Draw by agreement",
    });
    expect(
      describeResult({ result: "black", resultReason: "king captured — 3 points ahead", colour: "white" }).text
    ).toBe("Lost by king captured — 3 points behind");
    expect(describeResult({ result: "black", resultReason: null, colour: "black" }).text).toBe("Won");
  });

  it("remembers games it looked up, so it needn't again", () => {
    const store = storage();
    expect(knowsPastGame("k3x9qd2a", store)).toBe(false);
    sawPastGame("k3x9qd2a", store);
    expect(knowsPastGame("k3x9qd2a", store)).toBe(true);
    expect(pastGames(store)).toEqual([]);
  });

  it("puts a game with no end date last", () => {
    const store = storage();
    const engine = chess("dark").play("f3", "e5", "g4", "Qh4#").engine;
    const undated = pastGame(engine, { id: "old", variant: "dark", colour: "white", against: "bot" });
    expect(undated.endedAt).toBe(0);
    rememberPastGame(game("a", 5), store);
    rememberPastGame(undated, store);
    rememberPastGame({ ...game("b", 9), endedAt: undefined }, store);
    rememberPastGame(game("c", 7), store);
    expect(pastGames(store).map(({ id }) => id)).toEqual(["c", "a", "old", "b"]);
  });
});
