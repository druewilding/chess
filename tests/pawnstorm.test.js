import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import { decodeReplay, encodeReplay } from "../js/replay.js";
import { setUpEngine } from "../js/variants.js";
import { chess, chessFromPosition } from "./harness.js";

const START = "rnbqkbnr/pppppppp/pppppppp/......../......../PPPPPPPP/PPPPPPPP/RNBQKBNR";

/** The same game after saving and loading it, as Firebase and bot games do. */
function reloaded(engine) {
  const loaded = new ChessEngine();
  loaded.deserialize(JSON.parse(JSON.stringify(engine.serialize())));
  return loaded;
}

describe("Pawn Storm Chess", () => {
  it("starts with two rows of pawns each", () => {
    chess("pawnstorm").assertBoardFEN(START).assertMaterial(0).assertNotGameOver();
  });

  it("only gives the other variants one row", () => {
    const engine = new ChessEngine({ pawnstorm: true });
    setUpEngine(engine, "guilty");
    expect(engine.board[5].every((piece) => piece === null)).toBe(true);
    expect(engine.board[2].every((piece) => piece === null)).toBe(true);
  });

  it("only lets the front row move at first", () => {
    const game = chess("pawnstorm");
    for (const file of "abcdefgh") {
      game.assertLegalMoves(`${file}3`, `${file}4`, `${file}5`);
      game.assertLegalMoves(`${file}2`);
      game.assertLegalMoves(`${file}1`);
    }
  });

  describe("a pawn's first move", () => {
    it("can be two squares from the front row, for both sides", () => {
      chess("pawnstorm").play("e5", "a4").assertBoard({ e5: "wp", e3: null, a4: "bp", a6: null });
    });

    it("can be two squares from the back row, once there's space", () => {
      chess("pawnstorm")
        .play("e5", "a4")
        .assertLegalMoves("e2", "e3", "e4")
        .play("e4")
        .assertLegalMoves("a7", "a6", "a5");
    });

    it("needs both squares to be empty", () => {
      chess("pawnstorm")
        .play("e4", "d4")
        .assertLegalMoves("e2", "e3") // its own pawn is on e4
        .assertLegalMoves("d3"); // a black pawn is right in front
      chess("pawnstorm").play("a4", "e5").assertLegalMoves("e3", "e4");
    });

    it("is used up by stepping from the back row to the front", () => {
      // The pawns in front capture out of the way, so both squares ahead are empty
      chess("pawnstorm")
        .play("e5", "a4", "exd6", "axb3", "e3", "a6")
        .assertEmpty("e4", "e5", "a5", "a4")
        .assertLegalMoves("e3", "e4")
        .play("h4")
        .assertLegalMoves("a6", "a5");
    });

    it("is used up by capturing onto the front row", () => {
      // White's d-pawn takes on e3, where a front-row pawn would still have its first move
      const game = chessFromPosition("....k.../......../......../......../......../P...p.../...P..../....K...", {
        variant: "pawnstorm",
      });
      game.play("dxe3", "Kd8").assertLegalMoves("e3", "e4").assertLegalMoves("a3", "a4", "a5");
    });

    it("isn't given back by saving, or by looking at a preview", () => {
      const game = chess("pawnstorm").play("e5", "a4", "exd6", "h5", "e3", "h4");
      const ranks = (engine) => engine.getLegalMoves(5, 4).map((move) => move.rank);
      expect(ranks(reloaded(game.engine))).toEqual([4]);
      game.preview("e4").assertPreviewResult({ check: false }).cancelPreview().assertLegalMoves("e3", "e4");
    });

    it("only marks a pawn while it's on the front row's rank", () => {
      const game = chess("pawnstorm").play("e5", "a4", "e3");
      expect(game.engine.getPiece(5, 4)).toEqual({ type: "pawn", color: "white", moved: true });
      expect(game.engine.getPiece(5, 0)).toEqual({ type: "pawn", color: "white" });
      game.play("h5", "e4");
      expect(game.engine.getPiece(4, 4)).toEqual({ type: "pawn", color: "white" });
    });

    it("is part of the position, for repetition", () => {
      const { engine } = chess("pawnstorm").play("e5", "a4", "e3");
      const before = engine.getBoardHash();
      const { moved: _moved, ...unmoved } = engine.getPiece(5, 4);
      engine.board[5][4] = unmoved;
      expect(engine.getBoardHash()).not.toBe(before);
    });
  });

  describe("en passant", () => {
    it("takes a pawn that moved two squares from the front row", () => {
      // From e3 to e5 it passes e4, which black's pawn on d5 attacks
      chess("pawnstorm")
        .play("a4", "d5", "e5", "dxe4")
        .assertBoard({ e4: "bp", e5: null, d5: null })
        .assertCaptures({ white: [], black: ["pawn"] });
    });

    it("takes a pawn that moved two squares from the back row", () => {
      chess("pawnstorm")
        .play("e5", "d4", "a4", "h5", "e4", "dxe3")
        .assertBoard({ e3: "bp", e4: null, d4: null, e5: "wp" })
        .assertCaptures({ white: [], black: ["pawn"] });
    });

    it("works for white too", () => {
      chess("pawnstorm")
        .play("e4", "a5", "h4", "d4")
        .play("exd5")
        .assertBoard({ d5: "wp", d4: null, e4: null })
        .assertCaptures({ white: ["pawn"], black: [] });
    });

    it("is only possible straight away", () => {
      chess("pawnstorm").play("a4", "d5", "e5", "h5", "b4").assertLegalMoves("d5", "d4");
    });
  });

  it("has both rows in Chess960, and keeps them when the game's shared", () => {
    const engine = new ChessEngine();
    setUpEngine(engine, "pawnstorm-960");
    for (const rank of [1, 2, 5, 6]) {
      expect(engine.board[rank].map((piece) => piece.type)).toEqual(Array(8).fill("pawn"));
    }
    engine.makeMove(5, 4, 3, 4); // e3-e5
    engine.makeMove(2, 0, 4, 0); // a6-a4
    engine.makeMove(6, 4, 5, 4); // e2-e3
    Object.assign(engine, { gameOver: true, result: "white", resultReason: "resignation" });

    const watched = new ChessEngine();
    expect(decodeReplay(watched, encodeReplay(engine, "pawnstorm-960"))).toBe("pawnstorm-960");
    expect(watched.board).toEqual(engine.board);
    expect(watched.startingBoard).toEqual(engine.startingBoard);
  });

  it("can be shared and watched", () => {
    const { engine } = chess("pawnstorm").play("e5", "dxe5", "d5", "exd5", "e4", "dxe4");
    Object.assign(engine, { gameOver: true, result: "black", resultReason: "resignation" });
    const text = encodeReplay(engine, "pawnstorm");
    const watched = new ChessEngine();
    decodeReplay(watched, text);
    expect(watched.board).toEqual(engine.board);
    expect(watched.capturedPieces).toEqual(engine.capturedPieces);
  });
});
