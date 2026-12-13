import { describe, expect, it } from "vitest";

import { ChessEngine } from "../js/chess-engine.js";
import { chess, chessFromPosition } from "./harness.js";

/**
 * A board for chessFromPosition from the pieces on it, so positions read as
 * squares: { e1: "K", a5: "b~" } (FEN letters, "!" guilty, "~" guilty and repenting by any bishop next to it).
 */
function position(pieces) {
  return [8, 7, 6, 5, 4, 3, 2, 1]
    .map((rank) => [..."abcdefgh"].map((file) => pieces[`${file}${rank}`] ?? ".").join(""))
    .join("/");
}

const TYPES = { pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q", king: "k" };
const letter = (type, color) => (color === "white" ? TYPES[type].toUpperCase() : TYPES[type]);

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

  // Each of these would be check, but the piece is a pacifist
  it.each([
    ["queen", { e1: "Q!" }, "e7"],
    ["rook", { e1: "R!" }, "e7"],
    ["bishop", { b5: "B!" }, "d7"],
    ["knight", { d6: "N!" }, "f7"],
    ["pawn", { d7: "P!" }, "f7"],
  ])("doesn't let a guilty %s give check", (type, pieces, intoItsPath) => {
    chessFromPosition(position({ e8: "k", a1: "K", ...pieces }), { variant: "guilty", turn: "black" })
      .assertCheck(false)
      .assertLegalMovesInclude("e8", intoItsPath); // the king can step into its line too
  });

  it("lets a king stand next to a guilty king", () => {
    chessFromPosition(position({ e8: "k", e6: "K!" }), { variant: "guilty", turn: "black" }).assertLegalMovesInclude(
      "e8",
      "d7",
      "e7",
      "f7"
    );
  });

  it("lets two guilty kings stand next to each other", () => {
    chessFromPosition(position({ e8: "k!", e6: "K!", a2: "P" }), {
      variant: "guilty",
      turn: "black",
    }).assertLegalMovesInclude("e8", "d7", "e7", "f7");
  });

  it("doesn't let a guilty king step next to an innocent king, which still attacks", () => {
    chessFromPosition(position({ e8: "k!", e6: "K", a2: "P" }), { variant: "guilty", turn: "black" }).assertLegalMoves(
      "e8",
      "d8",
      "f8"
    );
  });

  it("gives check when an innocent king steps next to a guilty king", () => {
    chessFromPosition(position({ e8: "k", e6: "K!", a2: "P" }), { variant: "guilty", turn: "black" })
      .play("Kd7")
      .assertCheck(true)
      .assertLegalMovesExclude("e6", "d6", "e7"); // it can't stay next to the king
  });

  it("isn't checkmate when the mating piece is guilty", () => {
    chessFromPosition(position({ h8: "k", g7: "p", h7: "p", a1: "R!", g1: "K" }), { variant: "guilty" })
      .play("Ra8") // a back-rank mate, if the rook weren't guilty
      .assertCheck(false)
      .assertNotGameOver();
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

  // Every bishop absolves every guilty piece: either colour, any type. The
  // bishop moves b1–d3, next to the guilty piece on e4.
  describe.each(["white", "black"])("a %s bishop", (bishopColor) => {
    it.each(["white", "black"].flatMap((color) => Object.keys(TYPES).map((type) => [color, type])))(
      "absolves a guilty %s %s",
      (color, type) => {
        const kings = { a1: "K", h5: "k" };
        if (type === "king") delete kings[color === "white" ? "a1" : "h5"];
        chessFromPosition(position({ ...kings, b1: letter("bishop", bishopColor), e4: `${letter(type, color)}!` }), {
          variant: "guilty",
          turn: bishopColor,
        })
          .play("Bbd3") // (from b1: a guilty bishop on e4 could go to d3 too)
          .assertInnocent("e4");
      }
    );
  });

  it("counts a pawn promoting to a bishop as a bishop arriving: it absolves its neighbours", () => {
    chessFromPosition(position({ b7: "P", c8: "r!", a7: "N!", e1: "K", h6: "k" }), { variant: "guilty" })
      .play("b8=B")
      .assertInnocent("c8", "a7");
  });

  it("makes a pawn that captures as it promotes to a bishop start absolving itself", () => {
    chessFromPosition(position({ b7: "P", a8: "r", e1: "K", h6: "k" }), { variant: "guilty" })
      .play("bxa8=B")
      .assertBoard({ a8: "wB~" });
  });

  it("doesn't allow a bishop move that absolves an enemy piece checking your king", () => {
    chessFromPosition("....r!..k/......../......../.B....../......../......../......../....K...", {
      variant: "guilty",
    })
      .assertLegalMovesExclude("b5", "d7")
      .assertLegalMovesInclude("b5", "c6");
  });

  it("doesn't allow a bishop move that absolves the enemy king next to your king", () => {
    // Both kings are guilty, so they can stand side by side. A bishop on d6 is
    // next to the black king only: absolved, it would attack the white king.
    chessFromPosition(position({ e4: "K!", e5: "k!", b8: "B", a2: "P" }), { variant: "guilty" })
      .assertLegalMovesExclude("b8", "d6")
      .assertLegalMovesInclude("b8", "c7");
  });

  it("allows a bishop move that absolves your own king next to the enemy king, which is check", () => {
    // A bishop on f3 is next to the white king only: absolved, it attacks the black king
    chessFromPosition(position({ e4: "K!", e5: "k!", h1: "B", a2: "P" }), { variant: "guilty" })
      .play("Bf3")
      .assertInnocent("e4")
      .assertCheck(true);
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

  it.each(["white", "black"])("absolves a piece that captures and lands next to a %s bishop", (bishopColor) => {
    chessFromPosition(position({ h8: "k", d4: "p", e3: letter("bishop", bishopColor), f3: "N", h1: "K" }), {
      variant: "guilty",
    })
      .play("Nxd4")
      .assertBoard({ d4: "wN~" })
      .play("Kg8")
      .assertGuilty("d4")
      .play("Kh2")
      .assertInnocent("d4");
  });

  it.each(["white", "black"])("absolves a piece that just stands next to a %s bishop for a turn", (bishopColor) => {
    chessFromPosition(position({ h8: "k", d5: letter("bishop", bishopColor), b2: "N!", a1: "K" }), {
      variant: "guilty",
    })
      .play("Nc4") // no capture: it only moves next to the bishop
      .assertBoard({ c4: "wN~" })
      .play("Kh7")
      .assertGuilty("c4")
      .play("Kb1")
      .assertInnocent("c4");
  });

  it("says a piece is being absolved only while the bishop is still next to it", () => {
    const game = chessFromPosition(position({ h8: "k", d4: "p", e3: "b", f3: "N", h1: "K" }), { variant: "guilty" })
      .play("Nxd4")
      .assertBoard({ d4: "wN~" });
    expect(game.engine.isBeingAbsolved(4, 3)).toBe(true); // d4
    game.play("Bh6").assertBoard({ d4: "wN!" }); // the black bishop leaves: it has to start again
    expect(game.engine.isBeingAbsolved(4, 3)).toBe(false);
    game.play("Kh2").assertGuilty("d4"); // and it isn't absolved
  });

  it("counts a position the same once the bishop has left as if it had never been there", () => {
    const game = chessFromPosition(position({ h8: "k", d4: "p", e3: "b", f3: "N", h1: "K" }), {
      variant: "guilty",
    }).play("Nxd4", "Bh6");
    const same = chessFromPosition(position({ h8: "k", d4: "N!", h6: "b", h1: "K" }), { variant: "guilty" });
    expect(game.engine.getBoardHash()).toBe(same.engine.getBoardHash());
  });

  it("keeps a piece guilty if it moves away from the bishop", () => {
    chessFromPosition(".......k/......../......../......../...p..../....BN../......../.......K", {
      variant: "guilty",
    })
      .play("Nxd4", "Kg8", "Nf5")
      .assertBoard({ f5: "wN!" });
  });

  it("absolves a piece that moves to another square next to the same bishop", () => {
    chessFromPosition(position({ h8: "k", d5: "b", b4: "R!", a1: "K" }), { variant: "guilty" })
      .play("Rc4")
      .assertBoard({ c4: "wR~" })
      .play("Kh7", "Rc6") // still next to the bishop on d5
      .assertInnocent("c6");
  });

  it("starts again when a piece moves from one bishop to another", () => {
    const game = chessFromPosition(position({ h8: "k", d5: "b", d2: "b", b4: "R!", a1: "K" }), { variant: "guilty" })
      .play("Rc4") // next to the bishop on d5
      .assertBoard({ c4: "wR~" })
      .play("Kh7", "Rc3") // next to the bishop on d2 instead
      .assertBoard({ c3: "wR~" });
    expect(game.engine.board[5][2].repenting).toBe("d2"); // c3
    game.play("Kh8").assertGuilty("c3").play("Kb1").assertInnocent("c3");
  });

  it("absolves a piece that leaves one of two bishops but stays next to the other", () => {
    chessFromPosition(position({ h8: "k", d5: "b", d3: "b", b4: "R!", a1: "K" }), { variant: "guilty" })
      .play("Rc4") // next to both bishops
      .assertBoard({ c4: "wR~" })
      .play("Kh7", "Rc2") // still next to the bishop on d3
      .assertInnocent("c2");
  });

  it("absolves a bishop that captures at the end of its side's next turn, even if it moves", () => {
    chessFromPosition("k......./......../.......p/......n./......../......../...B..../.......K", {
      variant: "guilty",
    })
      .play("Bxg5")
      .assertBoard({ g5: "wB~" })
      .play("Ka7", "Bf4")
      .assertInnocent("f4");
  });

  it("still absolves a piece saved as repenting before it was kept which bishop", () => {
    const game = chessFromPosition(position({ h8: "k", d5: "b", c4: "R~", a1: "K" }), { variant: "guilty" });
    expect(game.engine.board[4][2].repenting).toBe(true); // c4, as an old saved game has it
    game.play("Rc6").assertInnocent("c6");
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

  // ── Check that comes back ──────────────────────────────────────────

  it("lets a king move into a guilty piece's line, which is check once a bishop moves to absolve it", () => {
    chessFromPosition(position({ e1: "K", a2: "r!", d5: "b", h8: "k" }), { variant: "guilty" })
      .assertLegalMovesInclude("e1", "e2")
      .play("Ke2")
      .assertCheck(false)
      .play("Bb3") // next to the rook: it's absolved, and attacks along the 2nd rank
      .assertInnocent("a2")
      .assertCheck(true);
  });

  it("lets a king move into a guilty piece's line, which is check once it's stood by a bishop for a turn", () => {
    chessFromPosition(position({ e1: "K", a2: "r~", b3: "b", h8: "k" }), { variant: "guilty" })
      .play("Ke2")
      .assertCheck(false)
      .play("Kg8") // the end of black's turn: the rook has stood by the bishop long enough
      .assertInnocent("a2")
      .assertCheck(true);
  });

  it("gives check a turn after a bishop captures, once its conscience is clean", () => {
    chessFromPosition(position({ c1: "B", f4: "n", h6: "k", a7: "p", a1: "K" }), { variant: "guilty" })
      .play("Bxf4") // the bishop now lines up on the king, but it's guilty
      .assertCheck(false)
      .assertLegalMovesInclude("h6", "g5") // the king can even step into its line
      .play("a6")
      .assertCheck(false)
      .play("Ka2") // any move: at the end of white's turn the bishop absolves itself
      .assertInnocent("f4")
      .assertCheck(true);
  });

  it("gives triple check: a rook check, a discovered queen check, and a bishop absolving itself", () => {
    // The black bishop captured last turn, so it's absolved at the end of black's next one
    const game = chessFromPosition(position({ a5: "b~", h4: "q", g3: "r", f1: "K", h8: "k" }), {
      variant: "guilty",
    })
      .play("Ke1") // into the guilty bishop's line, which isn't check
      .assertCheck(false)
      .play("Re3") // the rook checks, uncovers the queen, and the bishop's conscience is clean
      .assertInnocent("a5")
      .assertCheck(true)
      .assertLegalMoves("e1", "d1", "f1"); // only the king can answer three checks

    const checkers = [];
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = game.engine.getPiece(r, f);
        if (piece?.color === "black" && game.engine.doesPieceAttack(r, f, piece, 7, 4)) checkers.push(piece.type);
      }
    }
    expect(checkers.toSorted()).toEqual(["bishop", "queen", "rook"]);
  });

  // ── Previewing a move ──────────────────────────────────────────────
  // The chips show what a move would do while it waits for confirmation

  it("previews a piece becoming guilty when it captures", () => {
    chess("guilty").play("e4", "d5").preview("exd5").assertPreviewGuilt("d5").cancelPreview().assertInnocent("e4");
  });

  it("previews a capturing bishop starting to absolve itself", () => {
    chessFromPosition(position({ a8: "k", g5: "n", d2: "B", h1: "K" }), { variant: "guilty" })
      .preview("Bxg5")
      .assertPreviewGuilt("g5~");
  });

  it("previews a bishop absolving the guilty pieces it moves next to", () => {
    chessFromPosition(position({ h8: "k", c4: "p!", d4: "N!", a7: "R!", f1: "B", h1: "K" }), { variant: "guilty" })
      .preview("Bd3")
      .assertPreviewGuilt("a7")
      .cancelPreview()
      .assertGuilty("c4", "d4", "a7");
  });

  it("previews a piece moving next to a bishop, to be absolved", () => {
    chessFromPosition(position({ h8: "k", d5: "b", b2: "N!", a1: "K" }), { variant: "guilty" })
      .preview("Nc4")
      .assertPreviewGuilt("c4~");
  });

  it("previews a piece absolved as its side's turn ends next to a bishop", () => {
    chessFromPosition(position({ h8: "k", d4: "N~", e3: "B", h1: "K" }), { variant: "guilty" })
      .preview("Kg1")
      .assertPreviewGuilt();
  });

  it("previews a bishop moving away, so a piece stops being absolved", () => {
    chessFromPosition(position({ h8: "k", d4: "N~", e3: "b", h1: "K" }), { variant: "guilty", turn: "black" })
      .preview("Bh6")
      .assertPreviewGuilt("d4");
  });

  it("previews a guilty piece being captured", () => {
    chessFromPosition(position({ h8: "k", d5: "n!", d1: "R", h1: "K" }), { variant: "guilty" })
      .preview("Rxd5")
      .assertPreviewGuilt("d5");
  });

  // ── Draws ──────────────────────────────────────────────────────────

  it("is a draw when guilty pieces can never be absolved: no bishops, and no pawns to promote to one", () => {
    chessFromPosition(position({ a1: "K", d4: "Q!", h8: "k" }), { variant: "guilty" })
      .play("Qd5")
      .assertDraw("insufficient material");
  });

  it.each([
    ["a bishop", { c1: "b" }],
    ["a pawn that could promote to one", { a2: "P" }],
  ])("isn't a draw while there's %s", (what, pieces) => {
    chessFromPosition(position({ a1: "K", d4: "Q!", h8: "k", ...pieces }), { variant: "guilty" })
      .play("Qd5")
      .assertNotGameOver();
  });

  // ── Saving ─────────────────────────────────────────────────────────

  it("counts guilt in repeated positions", () => {
    const engine = new ChessEngine({ guilty: true });
    const innocent = engine.getBoardHash();
    engine.board[7][3] = { ...engine.board[7][3], guilty: true };
    expect(engine.getBoardHash()).not.toBe(innocent);
  });
});
