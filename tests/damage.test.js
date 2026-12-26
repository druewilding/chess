import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import { decodeReplay, encodeReplay } from "../js/replay.js";
import { chess, chessFromPosition } from "./harness.js";

/** A Damage Chess game from a board. Each "-" after a piece is a point of damage it has taken. */
const position = (fen, opts = {}) => chessFromPosition(fen, { variant: "damage", ...opts });

/** The engine's legal move from one square to another. */
function moveTo(game, from, to) {
  const at = (name) => [8 - Number(name[1]), "abcdefgh".indexOf(name[0])];
  const [rank, file] = at(to);
  return game.engine.getLegalMoves(...at(from)).find((m) => m.rank === rank && m.file === file);
}

describe("Damage Chess", () => {
  describe("hitting and taking", () => {
    // White's piece on d4 attacks black's on the target square: the damage done, or 0 for taking it
    it.each([
      ["P", "e5", { p: 0, n: 1, b: 1, r: 1, q: 1, a: 1 }],
      ["N", "e6", { p: 0, n: 0, b: 0, r: 2, q: 2, a: 2 }],
      ["B", "f6", { p: 0, n: 0, b: 0, r: 2, q: 2, a: 2 }],
      ["R", "d7", { p: 0, n: 0, b: 0, r: 0, q: 3, a: 3 }],
      ["Q", "d7", { p: 0, n: 0, b: 0, r: 0, q: 0, a: 4 }],
      ["A", "d7", { p: 0, n: 0, b: 0, r: 0, q: 0, a: 0 }],
    ])("%s does its hit points in damage, or takes: %s %j", (attacker, target, results) => {
      for (const [victim, damage] of Object.entries(results)) {
        const rows = [
          "k.......",
          "........",
          "........",
          "........",
          `...${attacker}....`,
          "........",
          "........",
          "K.......",
        ];
        const row = 8 - Number(target[1]);
        const file = "abcdefgh".indexOf(target[0]);
        rows[row] = ".".repeat(file) + victim + ".".repeat(7 - file);
        const game = position(rows.join("/"));
        const { engine } = game;
        const move = moveTo(game, "d4", target);
        expect(move.hit ?? 0, `${attacker} on ${victim}`).toBe(damage);
        engine.makeMove(4, 3, move.rank, move.file);
        const stayed = Boolean(engine.getPiece(4, 3));
        expect(stayed, `${attacker} on ${victim} stays`).toBe(damage > 0);
        expect(engine.getPiece(move.rank, move.file).color).toBe(damage > 0 ? "black" : "white");
      }
    });

    it("leaves a queen hit by a rook with 1 hit point, so a pawn can take her", () => {
      const game = position("k......./......../......../...q..../....P.../......../......../K..R....")
        .play("Rxd5-3")
        .assertBoard({ d1: "wR", d5: "bQ-3" })
        .assertTurn("black")
        .assertCaptures({ white: [], black: [] })
        .assertMaterial(-3);
      expect(game.engine.hitPoints(game.engine.getPiece(3, 3))).toBe(1);
      game
        .play("Kb8", "exd5")
        .assertBoard({ d5: "wp", e4: null })
        .assertCaptures({ white: ["queen"], black: [] });
    });

    it("adds up damage, and it goes with the piece", () => {
      position("k......./......../......../...q..../..P.P.../......../......../K.......")
        .play("cxd5-1", "Kb8", "exd5-1")
        .assertBoard({ d5: "bQ-2", c4: "wp", e4: "wp" })
        .play("Qh5")
        .assertBoard({ h5: "bQ-2", d5: null });
    });

    it.each([
      ["Q---", "a", 1],
      ["Q---", "q", 1],
      ["Q---", "n", 1],
      ["Q---", "p", 0],
      ["Q---", "q---", 0],
      ["Q--", "r", 2],
      ["Q--", "b", 0],
      ["Q-", "r", 0],
    ])("hits with the hit points it has left: %s on %s does %i", (attacker, victim, damage) => {
      const game = position(
        `k......./...${victim}..../......../......../......../......../......../K..${attacker}....`
      );
      expect(moveTo(game, "d1", "d7").hit ?? 0).toBe(damage);
      game.play("Qxd7");
      expect(Boolean(game.engine.getPiece(7, 3))).toBe(damage > 0);
    });

    it("lets a king take anything in one go", () => {
      const game = position("k......./......../......../...q..../...K..../......../......../........");
      expect(moveTo(game, "d4", "d5")).not.toHaveProperty("hit");
      game.play("Kxd5").assertBoard({ d5: "wK" });
    });

    it("takes a pawn en passant as usual", () => {
      chess("damage").play("e4", "a6", "e5", "d5", "exd6").assertBoard({ d6: "wp", d5: null });
    });

    it("changes nothing in standard chess", () => {
      chessFromPosition("k......./......../......../...q..../....P.../......../......../K.......")
        .play("exd5")
        .assertBoard({ d5: "wp" });
    });
  });

  describe("check", () => {
    it("can't be answered by damaging the piece giving it, only by taking it", () => {
      const board = (queen) => `k......./......../......../......../K..${queen}..../......../....N.../........`;
      const fresh = position(board("q")).assertCheck();
      expect(moveTo(fresh, "e2", "d4")).toBeUndefined();
      const damaged = position(board("q--")).assertCheck();
      expect(moveTo(damaged, "e2", "d4")).toBeDefined();
    });

    it("is checkmate when the only answer would be to damage the queen", () => {
      // The knight on e1 attacks g2, where the bishop protects the queen from the king
      const board = (queen) => `k......./.b....../......../......../......../......${queen}./......../....N..K`;
      position(board("q"), { turn: "black" }).play("Qg2").assertGameOver("black", "checkmate");
      position(board("q--"), { turn: "black" }).play("Qg2").assertNotGameOver().play("Nxg2");
    });

    it("lets a pinned piece hit, as it doesn't move", () => {
      const game = position("k...r.../......../......../......../......../...q..../....B.../....K...");
      expect(moveTo(game, "e2", "d3").hit).toBe(2);
      expect(moveTo(game, "e2", "f3")).toBeUndefined();
      const taking = position("k...r.../......../......../......../......../...n..../....B.../....K...");
      expect(moveTo(taking, "e2", "d3")).toBeUndefined(); // taking would move it off the pin
    });
  });

  describe("pawns on the last rank", () => {
    const board = "...r..../....P.../k......./......../......../......../......../K.......";

    it("don't promote by damaging a piece there", () => {
      const game = position(board);
      expect(moveTo(game, "e7", "d8")).toEqual({ rank: 0, file: 3, hit: 1 });
      expect(game.engine.makeMove(1, 4, 0, 3, "queen")).toBeNull();
      game.play("exd8-1").assertBoard({ d8: "bR-1", e7: "wp" });
    });

    it("promote by taking one with 1 hit point left", () => {
      position(board.replace("r", "r--")).play("exd8=Q").assertBoard({ d8: "wQ", e7: null });
    });
  });

  it("keeps castling for a rook that hits, or is hit", () => {
    // (a new object each time, as the engine changes it)
    const castling = () => ({ white: { king: true, queen: false }, black: { king: false, queen: false } });
    position("k......q/......../......../......../......../......../......../....K..R", { castling: castling() })
      .play("Rxh8-3", "Kb7", "O-O")
      .assertBoard({ g1: "wK", f1: "wR", h8: "bQ-3" });
    position("k......./......../......../...b..../......../......../......../....K..R", {
      castling: castling(),
      turn: "black",
    })
      .play("Bxh1-2", "O-O")
      .assertBoard({ d5: "bB", g1: "wK", f1: "wR-2" });
  });

  it("gives every piece but the king hit points", () => {
    const { engine } = chess("damage");
    const backRank = engine.board[7].map((piece) => engine.hitPoints(piece));
    expect(backRank).toEqual([3, 2, 2, 4, null, 2, 2, 3]);
    expect(engine.hitPoints(engine.board[6][0])).toBe(1);
  });

  it("previews a hit without capturing anything", () => {
    const game = position("k......./......../......../...q..../......../......../......../K..R....");
    const hit = { fromRank: 7, fromFile: 3, toRank: 3, toFile: 3 };
    expect(game.engine.hitBy(hit)).toBe(3);
    expect(game.engine.pieceCapturedBy(hit)).toBeNull();
    game
      .preview("Rxd5")
      .assertPreviewCaptures({ white: [], black: [] })
      .assertPreviewMaterial(-4)
      .commitPreview()
      .assertLastMoves("Rxd5-3");
  });

  describe("draws", () => {
    it("starts the fifty-move count again, as damage can't be undone", () => {
      const game = position("k......./......../......../...q..../......../......../......../K..R....", {
        halfMoveClock: 99,
      });
      game.play("Rxd5-3").assertNotGameOver();
      expect(game.engine.halfMoveClock).toBe(0);
    });

    it("tells positions apart by the damage", () => {
      const hash = (queen) =>
        position(
          `k......./......../......../...${queen}..../......../......../......../K..R....`
        ).engine.getBoardHash();
      expect(new Set([hash("q"), hash("q-"), hash("q--")]).size).toBe(3);
    });
  });

  it("keeps the damage after saving and loading", () => {
    const { engine } = chess("damage").play("e4", "d5", "exd5", "Qxd5", "Nc3", "a6", "Nxd5-2");
    const loaded = new ChessEngine();
    loaded.deserialize(JSON.parse(JSON.stringify(engine.serialize())));
    expect(loaded.board).toEqual(engine.board);
    expect(loaded.getPiece(3, 3)).toEqual({ type: "queen", color: "black", damage: 2 });
  });

  it("shares and replays a game with hits, even by a pawn on the last rank", () => {
    const { engine } = chess("damage")
      .play("e4", "d5", "exd5", "c6", "dxc6", "a6", "cxb7", "a5", "bxa8-1", "a4", "bxa8-1", "Nc6", "bxa8=Q")
      .assertBoard({ a8: "wQ" });
    engine.gameOver = true;
    engine.result = "white";
    engine.resultReason = "resignation";
    const link = encodeReplay(engine, "damage");
    expect(link).toContain("b7a8a5a4b7a8b8c6b7a8Q");
    const replayed = new ChessEngine();
    decodeReplay(replayed, link);
    expect(replayed.board).toEqual(engine.board);
  });
});
