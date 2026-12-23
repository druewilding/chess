import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import { decodeReplay, encodeReplay, isReplayCode, replayCode, replayLink } from "../js/replay.js";
import { chess } from "./harness.js";

/** Play a shared game from the part of its link after "#replay:". */
function decode(text) {
  const engine = new ChessEngine();
  const variant = decodeReplay(engine, text);
  return { engine, variant };
}

function pieceAt(engine, name) {
  return engine.getPiece("87654321".indexOf(name[1]), "abcdefgh".indexOf(name[0]));
}

function notations(engine) {
  return engine.moveHistory.map((move) => engine.getMoveNotation(move));
}

describe("sharing a finished game", () => {
  it("puts a game ending in checkmate in a link, and plays it back", () => {
    const game = chess("dark").play("e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#");
    const text = encodeReplay(game.engine, "dark");
    expect(text).toBe("dark:-:e2e4e7e5f1c4b8c6d1h5g8f6h5f7:-");

    const { engine, variant } = decode(text);
    expect(variant).toBe("dark");
    expect(engine.dark).toBe(true);
    expect(engine.result).toBe("white");
    expect(engine.resultReason).toBe("checkmate");
    expect(notations(engine)).toEqual(notations(game.engine));
    expect(engine.board).toEqual(game.engine.board);
    expect(engine.capturedPieces).toEqual(game.engine.capturedPieces);
  });

  it("keeps a resignation", () => {
    const game = chess("guilty").play("e4", "e5");
    Object.assign(game.engine, { gameOver: true, result: "black", resultReason: "resignation" });
    const text = encodeReplay(game.engine, "guilty");
    expect(text).toBe("guilty:-:e2e4e7e5:white-resigned");

    const { engine } = decode(text);
    expect(engine).toMatchObject({ guilty: true, gameOver: true, result: "black", resultReason: "resignation" });
    expect(engine.moveHistory).toHaveLength(2);
  });

  it("keeps an agreed draw, even with no moves", () => {
    const engine = new ChessEngine({ risky: true });
    Object.assign(engine, { gameOver: true, result: "draw", resultReason: "agreement" });
    expect(encodeReplay(engine, "risky")).toBe("risky:-::draw-agreed");
    expect(decode("risky:-::draw-agreed").engine).toMatchObject({
      risky: true,
      result: "draw",
      resultReason: "agreement",
    });
  });

  it("keeps which piece a pawn promoted to", () => {
    const text = "superchess:-:a2a4b7b5a4b5a7a6b5a6c8b7a6b7b8c6b7a8A:black-resigned";
    const { engine } = decode(text);
    expect(pieceAt(engine, "a8")).toEqual({ type: "amazon", color: "white" });
    expect(encodeReplay(engine, "superchess")).toBe(text);
  });

  it("keeps a Chess960 starting position, and tells castling from a king move to the same square", () => {
    // The king starts on f1 next to its rook on h1, so Kg1 could be castling or not
    const castled = decode("angry-960:RNBBQKNR:g1f3g8f6f1g1k:white-resigned").engine;
    expect(pieceAt(castled, "g1")).toEqual({ type: "king", color: "white" });
    expect(pieceAt(castled, "f1")).toEqual({ type: "rook", color: "white" });
    expect(pieceAt(castled, "h1")).toBeNull();
    expect(pieceAt(castled, "a8")).toEqual({ type: "rook", color: "black" });
    expect(encodeReplay(castled, "angry-960")).toBe("angry-960:RNBBQKNR:g1f3g8f6f1g1k:white-resigned");

    const walked = decode("angry-960:RNBBQKNR:g1f3g8f6f1g1:white-resigned").engine;
    expect(pieceAt(walked, "g1")).toEqual({ type: "king", color: "white" });
    expect(pieceAt(walked, "h1")).toEqual({ type: "rook", color: "white" });
    expect(encodeReplay(walked, "angry-960")).toBe("angry-960:RNBBQKNR:g1f3g8f6f1g1:white-resigned");
  });

  it("makes a link to the game page, replacing the page's own game", () => {
    const game = chess("iceskate").play("f3", "e5", "g4", "Qh4#");
    expect(replayLink(game.engine, "iceskate", "https://example.com/chess/game.html#k3x9qd2a")).toBe(
      "https://example.com/chess/game.html#replay:iceskate:-:f2f3e7e5g2g4d8h4:-"
    );
  });

  it.each([
    ["a variant that doesn't exist", "knightmare:-:e2e4:white-resigned"],
    ["missing parts", "dark:-:e2e4"],
    ["a move that can't be played", "dark:-:e2e5:white-resigned"],
    ["moves it can't read", "dark:-:e2e4x:white-resigned"],
    ["a promotion with no piece", "superchess:-:a2a4b7b5a4b5a7a6b5a6c8b7a6b7b8c6b7a8:black-resigned"],
    ["a game that isn't over", "dark:-:e2e4e7e5:-"],
    ["an ending that doesn't exist", "dark:-:e2e4:white-fainted"],
    ["a resignation after checkmate", "dark:-:f2f3e7e5g2g4d8h4:white-resigned"],
    ["a move after checkmate", "dark:-:f2f3e7e5g2g4d8h4a2a3:-"],
    ["a back rank for a game that isn't Chess960", "dark:RNBBQKNR:e2e4:white-resigned"],
    ["a king outside its rooks", "dark-960:KRNBBQNR:e2e4:white-resigned"],
    ["a back rank with the wrong pieces", "dark-960:RNBQQKNR:e2e4:white-resigned"],
  ])("refuses %s", (_, text) => {
    expect(() => decode(text)).toThrow("This link to a game doesn't work");
  });

  it("gives a game a short code, the same each time, and different for a different game", async () => {
    const code = await replayCode("dark:-:e2e4e7e5f1c4b8c6d1h5g8f6h5f7:-");
    expect(isReplayCode(code)).toBe(true);
    expect(await replayCode("dark:-:e2e4e7e5f1c4b8c6d1h5g8f6h5f7:-")).toBe(code);
    expect(await replayCode("guilty:-:e2e4e7e5f1c4b8c6d1h5g8f6h5f7:-")).not.toBe(code);
  });

  it.each(["abc.def1", "abcdefg", "abcdefghj", "abc/defg", "abcdefg1", "ABCDEFGH", ""])(
    "doesn't take %j for a code",
    (text) => {
      expect(isReplayCode(text)).toBe(false);
    }
  );
});
