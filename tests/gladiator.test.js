import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import { decodeReplay, encodeReplay } from "../js/replay.js";
import { chess, chessFromPosition } from "./harness.js";

/**
 * A Gladiator Chess game from a board. Each "+" after a piece is a capture it has
 * made, and each "-" a point of damage it has taken.
 */
const position = (fen, opts = {}) => chessFromPosition(fen, { variant: "gladiator", ...opts });

/** The engine's legal moves from one square to another. */
function movesTo(game, from, to) {
  const at = (name) => [8 - Number(name[1]), "abcdefgh".indexOf(name[0])];
  const [rank, file] = at(to);
  return game.engine.getLegalMoves(...at(from)).filter((m) => m.rank === rank && m.file === file);
}

/** What the piece on a square can be after moving to another: null is staying as it is. */
const choices = (game, from, to) => movesTo(game, from, to).map((m) => m.promotion ?? null);

describe("Gladiator Chess", () => {
  it("counts captures and damage on the same piece", () => {
    // The pawn hits the knight that took a pawn, as it has more hit points
    chess("gladiator").play("e4", "e5", "Nf3", "d6", "Nxe5", "dxe5-1").assertBoard({ e5: "wN+1-1", d6: "bp" });
  });

  it("doesn't count a hit as a capture, or offer a level for one", () => {
    const game = position("k......./......../......../...q..../......../......../......../K..R+....");
    expect(movesTo(game, "d1", "d5")).toEqual([{ rank: 3, file: 3, hit: 3 }]);
    expect(game.engine.makeMove(7, 3, 3, 3, "queen")).toBeNull();
    game.play("Rxd5-3").assertBoard({ d1: "wR+1", d5: "bQ-3" });
  });

  describe("levelling up", () => {
    it.each([
      ["N", "c6", "rook", 0, 3],
      ["N-", "c6", "rook", 1, 2],
      ["B-", "e5", "rook", 1, 2],
      ["R--", "d5", "queen", 2, 2],
      ["Q---", "d5", "amazon", 3, 2],
    ])("keeps the damage %s has taken", (piece, target, next, damage, hitPoints) => {
      const row = { c6: 2, d5: 3, e5: 3 }[target];
      const file = "abcdefgh".indexOf(target[0]);
      const rows = [
        "........",
        "k.......",
        "........",
        "........",
        `...${piece}+....`,
        "........",
        "........",
        ".......K",
      ];
      rows[row] = `${".".repeat(file)}p${".".repeat(7 - file)}`;
      const game = position(rows.join("/"));
      expect(choices(game, "d4", target)).toEqual([null, next]);
      game.engine.makeMove(4, 3, row, file, next);
      const after = game.engine.getPiece(row, file);
      expect(after).toEqual({ type: next, color: "white", ...(damage && { damage }) });
      expect(game.engine.hitPoints(after)).toBe(hitPoints);
    });

    it("leaves the damage when the piece stays as it is", () => {
      position("k......./......../..p...../......../...N+-.../......../......../K.......")
        .play("Nxc6")
        .assertBoard({ c6: "wN+2-1" });
    });

    it("previews the piece with its damage", () => {
      const { engine } = position("k......./......../..p...../......../...N+-.../......../......../K.......");
      const knight = engine.getPiece(4, 3);
      expect(engine.pieceAfterMove(knight, engine.getPiece(2, 2), "rook")).toEqual({
        type: "rook",
        color: "white",
        damage: 1,
      });
      expect(knight).toMatchObject({ captures: 1, damage: 1 }); // never changed in place
    });

    it("hits as hard as the new piece with its damage", () => {
      const game = position("k......./..q...../..p...../......../...N+-.../......../......../K.......");
      game.play("Nxc6=R", "Kb7");
      expect(movesTo(game, "c6", "c7")[0].hit).toBe(2);
    });
  });

  it("gives an Amazon 5 hit points, so a queen can only damage it", () => {
    const game = position("k......./...a..../......../......../......../......../......../K..Q....");
    expect(movesTo(game, "d1", "d7")[0].hit).toBe(4);
  });

  it("can't answer check by damaging, even with a ★", () => {
    const board = (queen) => `k......./......../......../......../K..${queen}..../......../....N+.../........`;
    expect(movesTo(position(board("q")).assertCheck(), "e2", "d4")).toEqual([]);
    expect(choices(position(board("q--")).assertCheck(), "e2", "d4")).toEqual([null, "rook"]);
  });

  it("promotes a pawn on the last rank as usual, starting the count again", () => {
    const board = "...r..../....P+.../k......./......../......../......../......../K.......";
    position(board).play("exd8-1").assertBoard({ e7: "wp+1", d8: "bR-1" });
    position(board.replace("r", "r--")).play("exd8=Q").assertBoard({ d8: "wQ", e7: null });
  });

  it("isn't a draw with same-colour bishops if one could level up", () => {
    const bishops = (white) => `k......./......../......../......../......../b......./......../K.${white}.....`;
    expect(position(bishops("B")).engine.hasInsufficientMaterial()).toBe(true);
    expect(position(bishops("B+-")).engine.hasInsufficientMaterial()).toBe(false);
  });

  it("saves, shares and replays a game with hits and levels", () => {
    const { engine } = chess("gladiator")
      .play("e4", "e5", "Nf3", "d6", "Nxe5", "dxe5-1", "Nxf7=R", "Kxf7")
      .assertCaptures({ white: ["pawn", "pawn", "rook"], black: ["knight", "rook"] });
    const loaded = new ChessEngine();
    loaded.deserialize(JSON.parse(JSON.stringify(engine.serialize())));
    expect(loaded.board).toEqual(engine.board);

    engine.gameOver = true;
    engine.result = "white";
    engine.resultReason = "resignation";
    const replayed = new ChessEngine();
    decodeReplay(replayed, encodeReplay(engine, "gladiator"));
    expect(replayed.board).toEqual(engine.board);
    expect(replayed.moveHistory.map((m) => m.hit ?? 0)).toEqual([0, 0, 0, 0, 0, 1, 0, 0]);
  });
});
