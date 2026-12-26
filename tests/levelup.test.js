import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import { decodeReplay, encodeReplay } from "../js/replay.js";
import { chess, chessFromPosition } from "./harness.js";

/** What the piece on a square can be after moving to another: null is staying as it is. */
function choices(game, from, to) {
  const at = (name) => [8 - Number(name[1]), "abcdefgh".indexOf(name[0])];
  const [rank, file] = at(to);
  return game.engine
    .getLegalMoves(...at(from))
    .filter((m) => m.rank === rank && m.file === file)
    .map((m) => m.promotion ?? null);
}

/** A Level-Up Chess game from a board. Each "+" after a piece is a capture it has made. */
const position = (fen, opts = {}) => chessFromPosition(fen, { variant: "levelup", ...opts });

describe("Level-Up Chess", () => {
  describe("counting captures", () => {
    it("marks a piece's first capture, with no choice yet", () => {
      const game = chess("levelup").play("e4", "d5");
      expect(choices(game, "e4", "d5")).toEqual([null]);
      game.play("exd5").assertBoard({ d5: "wp+1" });
    });

    it("counts on when it doesn't level up, and can level up on a later capture", () => {
      const game = position("k......./...r..../..r...../.p....../P......./......../......../K.......")
        .play("axb5", "Kb8", "bxc6", "Kc8")
        .assertBoard({ c6: "wp+2" });
      expect(choices(game, "c6", "d7")).toEqual([null, "bishop", "knight"]);
      game.play("cxd7").assertBoard({ d7: "wp+3" });
    });

    it("keeps the count when it moves without capturing", () => {
      position("k......./......../......../......../......../......../......../K..R+....")
        .play("Rd5")
        .assertBoard({ d5: "wR+1" });
    });

    it("counts en passant", () => {
      chess("levelup").play("e4", "a6", "e5", "d5", "exd6").assertBoard({ d6: "wp+1", d5: null });
    });

    it("doesn't count for a king or an Amazon, which can't level up", () => {
      position("k......./......../......../...pp.../...KA.../......../......../........")
        .play("Kxd5", "Kb8", "Axe5")
        .assertBoard({ d5: "wK", e5: "wA" });
    });

    it("isn't counted in standard chess", () => {
      chess("standard").play("e4", "d5", "exd5").assertBoard({ d5: "wp" });
    });
  });

  describe("levelling up", () => {
    it.each([
      ["P", "pawn", ["bishop", "knight"]],
      ["N", "knight", ["rook"]],
      ["B", "bishop", ["rook"]],
      ["R", "rook", ["queen"]],
      ["Q", "queen", ["amazon"]],
      ["A", "amazon", []],
      ["K", "king", []],
    ])("offers %s (%s) the next level: %j", (letter, _type, next) => {
      // The knight takes on b5, the rest on e5 or d5
      const target = { N: "b5", P: "e5", B: "e5" }[letter] ?? "d5";
      const king = letter === "K" ? "........" : ".......K";
      const game = position(`k......./......../......../.p.pp.../...${letter}+..../......../......../${king}`);
      expect(choices(game, "d4", target)).toEqual([null, ...next]);
    });

    it("starts the count again", () => {
      const game = position("k......./...p..../..p...../...P+..../......../......../......../K.......")
        .play("dxc6=B", "Kb8")
        .assertBoard({ c6: "wB" });
      expect(choices(game, "c6", "d7")).toEqual([null]);
      game.play("Bxd7").assertBoard({ d7: "wB+1" });
    });

    it("moves and gives check as the new piece", () => {
      position("k......./......../......../..p...../......../.N+....../......../K.......")
        .play("Nxc5=R", "Kb8")
        .assertLegalMovesInclude("c5", "c8", "h5", "a5", "c1");
      position("..k...../......../......../..p...../......../.N+....../......../K.......").play("Nxc5=R").assertCheck();
    });

    it("can happen en passant", () => {
      const game = position("k......./......../......../...pP+.../......../......../......../K.......", {
        enPassant: "d6",
      });
      expect(choices(game, "e5", "d6")).toEqual([null, "bishop", "knight"]);
      const captures = { white: ["pawn", "bishop"], black: ["pawn"] };
      game.preview("exd6=B").assertPreviewCaptures(captures).assertPreviewMaterial(3);
      game.commitPreview().assertBoard({ d6: "wB", d5: null }).assertCaptures(captures).assertMaterial(3);
    });

    it("isn't offered for a move that doesn't capture", () => {
      const game = position("k......./......../......../......../......../......../......../K..R+....");
      expect(choices(game, "d1", "d5")).toEqual([null]);
    });

    it("refuses any other piece, and stays as it is unless asked", () => {
      const { engine } = position("k......./......../......../....r.../...P+..../......../......../K.......");
      expect(engine.makeMove(4, 3, 3, 4, "queen")).toBeNull();
      expect(engine.makeMove(4, 3, 3, 4)).toMatchObject({ promotion: null });
      expect(engine.getPiece(3, 4)).toEqual({ type: "pawn", color: "white", captures: 2 });
    });
  });

  describe("promotion", () => {
    it("is as usual, without an Amazon, even for a pawn that takes while promoting", () => {
      const game = position("...rk.../....P+.../......../......../......../......../......../K.......");
      expect(choices(game, "e7", "d8")).toEqual(["queen", "rook", "bishop", "knight"]);
    });

    it("starts the count again, even when the pawn takes", () => {
      position("...r...k/....P+.../......../......../......../......../......../K.......")
        .play("exd8=Q")
        .assertBoard({ d8: "wQ" });
    });
  });

  it("previews the marker a move would leave", () => {
    const { engine } = position("k......./......../......../....r.../...P+..../......../......../K.......");
    const pawn = engine.getPiece(4, 3);
    const rook = engine.getPiece(3, 4);
    expect(engine.pieceAfterMove(pawn, rook, null)).toMatchObject({ type: "pawn", captures: 2 });
    expect(engine.pieceAfterMove(pawn, rook, "bishop")).toEqual({ type: "bishop", color: "white" });
    expect(engine.pieceAfterMove(pawn, null, null)).toBe(pawn);
    expect(pawn.captures).toBe(1); // never changed in place
  });

  it("keeps the captures and material right through a capture that levels up", () => {
    const captures = { white: ["pawn", "pawn", "bishop"], black: ["pawn"] };
    chess("levelup")
      .play("e4", "d5", "exd5", "c6")
      .preview("dxc6=B")
      .assertPreviewCaptures(captures)
      .assertPreviewMaterial(4)
      .commitPreview()
      .assertCaptures(captures)
      .assertMaterial(4)
      .assertLastMoves("dxc6=B+");
  });

  describe("draws", () => {
    it("tells positions apart when a different knight can level up", () => {
      const a = position("k......./......../......../......../......../......../......../K..N+.N..").engine;
      const b = position("k......./......../......../......../......../......../......../K..N.N+..").engine;
      const c = position("k......./......../......../......../......../......../......../K..N++.N..").engine;
      expect(a.getBoardHash()).not.toBe(b.getBoardHash());
      expect(a.getBoardHash()).toBe(c.getBoardHash()); // both can level up on their next capture
    });

    it("isn't a draw with same-colour bishops if one could take the other and become a rook", () => {
      const bishops = (white) => `k......./......../......../......../......../b......./......../K.${white}.....`;
      expect(position(bishops("B")).engine.hasInsufficientMaterial()).toBe(true);
      expect(position(bishops("B+")).engine.hasInsufficientMaterial()).toBe(false);
    });
  });

  it("keeps the counts after saving and loading", () => {
    const { engine } = chess("levelup").play("e4", "d5", "exd5");
    const loaded = new ChessEngine();
    loaded.deserialize(JSON.parse(JSON.stringify(engine.serialize())));
    expect(loaded.board).toEqual(engine.board);
  });

  it("shares and replays a game with the choices made", () => {
    const { engine } = chess("levelup").play("e4", "d5", "exd5", "c6", "dxc6=N", "bxc6");
    engine.gameOver = true;
    engine.result = "white";
    engine.resultReason = "resignation";
    const link = encodeReplay(engine, "levelup");
    expect(link).toContain("d5c6Nb7c6");
    const replayed = new ChessEngine();
    decodeReplay(replayed, link);
    expect(replayed.board).toEqual(engine.board);
  });
});
