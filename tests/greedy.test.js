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

/** A Greedy Chess game from a board. */
const position = (fen, turn = "white") => chessFromPosition(fen, { variant: "greedy", turn });

describe("Greedy Chess", () => {
  describe("becoming the captured piece", () => {
    it("lets a piece become the one it takes", () => {
      chess("greedy")
        .play("e4", "d5", "exd5", "Qxd5", "Nc3", "Nf6", "Nxd5=Q")
        .assertBoard({ d5: "wQ", c3: null, d1: "wQ" })
        .assertLastMoves("Nxd5=Q");
    });

    it("lets a piece stay as it is", () => {
      chess("greedy")
        .play("e4", "d5", "exd5", "Qxd5", "Nc3", "Nf6", "Nxd5")
        .assertBoard({ d5: "wN" })
        .assertLastMoves("Nxd5");
    });

    it("lets the piece that takes back become a queen too", () => {
      chess("greedy")
        .play("e4", "d5", "exd5", "Qxd5", "Nc3", "Nf6", "Nxd5=Q", "Nxd5=Q")
        .assertBoard({ d5: "bQ", f6: null })
        .assertMaterial(0); // each side has a queen, and has lost a pawn and a knight
    });

    it("gives check as the new piece", () => {
      position("....k.../......../......../....q.../...P..../......../......../K.......").play("dxe5=Q").assertCheck();
    });

    it("moves as the new piece from then on", () => {
      position("k......./......../......../....r.../...P..../......../......../K.......")
        .play("dxe5=R", "Kb8")
        .assertLegalMovesInclude("e5", "e8", "h5", "a5", "e1");
    });

    it("lets a piece become a pawn, which can then promote", () => {
      position("k......./...p..../......../......../......../......../......../K..R....")
        .play("Rxd7=P", "Kb7")
        .assertBoard({ d7: "wp", d1: null })
        .play("d8=Q")
        .assertBoard({ d8: "wQ", d7: null });
    });
  });

  describe("when there's a choice", () => {
    it("is offered for a piece worth more", () => {
      const game = position("k......./......../......../....r.../...P..../......../......../K.......");
      expect(choices(game, "d4", "e5")).toEqual([null, "rook"]);
    });

    it("is offered between a knight and a bishop, which are worth the same", () => {
      const game = position("k......./......../..b...../......../...N..../......../......../K.......");
      expect(choices(game, "d4", "c6")).toEqual([null, "bishop"]);
    });

    it("is offered for a piece worth less", () => {
      const game = position("k......./......../......../...p..../...Q..../......../......../K.......");
      expect(choices(game, "d4", "d5")).toEqual([null, "pawn"]);
    });

    it("isn't offered for the same type of piece", () => {
      const game = position("k......./......../......../...q..../...Q..../......../......../K.......");
      expect(choices(game, "d4", "d5")).toEqual([null]);
    });

    it("isn't offered to a king", () => {
      const game = position("k......./......../......../...q..../...K..../......../......../........");
      expect(choices(game, "d4", "d5")).toEqual([null]);
    });

    it("isn't offered for moves that don't capture, or en passant", () => {
      const game = chess("greedy").play("e4", "a6", "e5", "d5");
      expect(choices(game, "e5", "d6")).toEqual([null]);
      expect(choices(game, "g1", "f3")).toEqual([null]);
    });

    it("isn't added to a pawn's usual promotion", () => {
      const game = position("...rk.../....P.../......../......../......../......../......../K.......");
      expect(choices(game, "e7", "d8")).toEqual(["queen", "rook", "bishop", "knight"]);
    });

    it("isn't offered in standard chess", () => {
      const game = chess("standard").play("e4", "d5", "exd5", "Qxd5", "Nc3", "Nf6");
      expect(choices(game, "c3", "d5")).toEqual([null]);
    });
  });

  it("refuses to become anything else, and stays as it is unless asked", () => {
    const { engine } = position("k......./......../......../....r.../...P..../......../......../K.......");
    expect(engine.makeMove(4, 3, 3, 4, "queen")).toBeNull();
    expect(engine.makeMove(4, 3, 3, 4)).toMatchObject({ promotion: null });
    expect(engine.getPiece(3, 4)).toMatchObject({ type: "pawn", color: "white" });
  });

  it("can't make a capture that exposes its own king, whatever it becomes", () => {
    position("k...r.../......../......../...q..../......../....N.../......../....K...").assertLegalMoves("e3");
  });

  describe("captures and material", () => {
    it("puts the piece that changed in the other side's captures", () => {
      const game = chess("greedy").play("e4", "d5", "exd5", "Qxd5", "Nc3", "Nf6").preview("Nxd5=Q");
      const captures = { white: ["pawn", "queen", "queen"], black: ["pawn", "knight"] };
      game.assertPreviewCaptures(captures).assertPreviewMaterial(15);
      game.commitPreview().assertCaptures(captures).assertMaterial(15);
    });

    it("counts a piece becoming one worth less", () => {
      const game = chess("greedy").play("e4", "d5", "exd5").preview("Qxd5=P");
      // The new pawn is the one white had taken, coming back
      const captures = { white: ["queen"], black: ["pawn"] };
      game.assertPreviewCaptures(captures).assertPreviewMaterial(8);
      game.commitPreview().assertCaptures(captures).assertMaterial(8);
    });

    it("keeps the captures and the board agreeing through a run of changes", () => {
      const { engine } = chess("greedy").play(
        "e4",
        "d5",
        "exd5",
        "Qxd5",
        "Nc3",
        "Nf6",
        "Nxd5=Q",
        "Nxd5=Q",
        "Qf3",
        "Qxf3"
      );
      const values = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };
      const pen = (color) => engine.capturedPieces[color].reduce((sum, type) => sum + values[type], 0);
      const { white, black } = engine.materialScores();
      expect(pen("white") - pen("black")).toBe(white - black);
    });
  });

  it("shares and replays a game with the choices made", () => {
    const { engine } = chess("greedy").play("e4", "d5", "exd5", "Qxd5", "Nc3", "Nf6", "Nxd5=Q", "Nxd5");
    engine.gameOver = true;
    engine.result = "white";
    engine.resultReason = "resignation";
    const link = encodeReplay(engine, "greedy");
    expect(link).toContain("c3d5Qf6d5");
    const replayed = new ChessEngine();
    decodeReplay(replayed, link);
    expect(replayed.board).toEqual(engine.board);
  });

  it("writes and shares a piece becoming a pawn", () => {
    const game = chess("greedy").play("e4", "d5", "exd5", "Qxd5=P").assertLastMoves("Qxd5=P");
    const { engine } = game;
    engine.gameOver = true;
    engine.result = "white";
    engine.resultReason = "resignation";
    const link = encodeReplay(engine, "greedy");
    expect(link).toContain("d8d5P");
    const replayed = new ChessEngine();
    decodeReplay(replayed, link);
    expect(replayed.board).toEqual(engine.board);
  });
});
