import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import { chess, chessFromPosition } from "./harness.js";

describe("Guilty Chess", () => {
  // ── Becoming guilty ────────────────────────────────────────────────

  it("makes a piece guilty when it captures", () => {
    chess("guilty")
      .play("e4", "d5", "exd5")
      .assertGuilty("d5")
      .assertInnocent("d1", "d8")
      .play("Qxd5")
      .assertGuilty("d5")
      .goToMove(3) // and it's remembered in the game's history
      .assertBoard({ d5: "wp!" })
      .goToLive()
      .assertBoard({ d5: "bQ!" });
  });

  it("counts en passant as a capture", () => {
    chessFromPosition("....k.../......../......../...pP.../......../......../......../....K...", {
      variant: "guilty",
      enPassant: "d6",
    })
      .play("exd6")
      .assertGuilty("d6");
  });

  it("keeps a guilty pawn guilty when it promotes", () => {
    chessFromPosition("r......k/.P!...../......../......../......../......../......../.......K", {
      variant: "guilty",
    })
      .play("b8=Q")
      .assertGuilty("b8");
  });

  it("makes a pawn that captures as it promotes guilty", () => {
    chessFromPosition("r......k/.P....../......../......../......../......../......../.......K", {
      variant: "guilty",
    })
      .play("bxa8=Q")
      .assertGuilty("a8");
  });

  // ── What a guilty piece can't do ───────────────────────────────────

  it("stops a guilty piece capturing, but not moving", () => {
    chess("guilty").play("e4", "d5", "exd5", "c6").assertLegalMoves("d5", "d6");
  });

  it("stops a guilty pawn capturing en passant", () => {
    chessFromPosition("....k.../......../......../...pP!.../......../......../......../....K...", {
      variant: "guilty",
      enPassant: "d6",
    }).assertLegalMoves("e5", "e6");
  });

  it("doesn't let a guilty piece give check", () => {
    chessFromPosition("....k.../......../......../......../......../......../......../....R!..K", {
      variant: "guilty",
      turn: "black",
    })
      .assertCheck(false)
      .assertLegalMovesInclude("e8", "e7"); // the king can step onto the rook's file
  });

  // ── Absolving ──────────────────────────────────────────────────────

  it("absolves guilty pieces of either colour when a bishop moves next to them", () => {
    chessFromPosition(".......k/......../......../......../..p!N!.../......../......../.....B.K", {
      variant: "guilty",
    })
      .play("Bd3")
      .assertInnocent("d4", "c4");
  });

  it("doesn't allow a bishop move that absolves an enemy piece checking your king", () => {
    chessFromPosition("....r!..k/......../......../.B....../......../......../......../....K...", {
      variant: "guilty",
    })
      .assertLegalMovesExclude("b5", "d7")
      .assertLegalMovesInclude("b5", "c6");
  });

  it("absolves a piece that stays next to a bishop until the end of its side's next turn", () => {
    chessFromPosition(".......k/......../......../......../...p..../....BN../......../.......K", {
      variant: "guilty",
    })
      .play("Nxd4")
      .assertBoard({ d4: "wN~" }) // guilty, with the bishop absolving it
      .play("Kg8")
      .assertGuilty("d4") // still guilty for this turn
      .play("Kg1")
      .assertInnocent("d4");
  });

  it("keeps a piece guilty if it moves away from the bishop", () => {
    chessFromPosition(".......k/......../......../......../...p..../....BN../......../.......K", {
      variant: "guilty",
    })
      .play("Nxd4", "Kg8", "Nf5")
      .assertBoard({ f5: "wN!" });
  });

  it("absolves a bishop that captures at the end of its side's next turn", () => {
    chessFromPosition("k......./......../.......p/......n./......../......../...B..../.......K", {
      variant: "guilty",
    })
      .play("Bxg5")
      .assertBoard({ g5: "wB~" })
      .play("Ka7")
      .assertLegalMovesExclude("g5", "h6") // still guilty for this turn
      .play("Kg1")
      .assertInnocent("g5")
      .play("Ka8")
      .assertLegalMovesInclude("g5", "h6");
  });

  // ── Saving ─────────────────────────────────────────────────────────

  it("counts guilt in repeated positions", () => {
    const engine = new ChessEngine({ guilty: true });
    const innocent = engine.getBoardHash();
    engine.board[7][3] = { ...engine.board[7][3], guilty: true };
    expect(engine.getBoardHash()).not.toBe(innocent);
  });
});
