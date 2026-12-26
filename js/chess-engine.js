// Chess Engine - handles all game rules, move validation, and state

import { VARIANTS } from "./variants.js";

// One flag per variant, named after its id in js/variants.js. Where each
// variant's rule lives:
// - iceskate: sliding pieces must go as far as they can (getLegalMoves)
// - angry: pieces can capture their own, except the king (landing)
// - dark: enemies are hidden (the UI only: the rules are standard)
// - superchess: pawns may promote to an Amazon, a queen and knight in one (getPawnMoves)
// - risky: no check, kings can be captured, and the game ends with most points
//   winning (landing, getLegalMoves, getKingMoves, canCastle, makeMove)
// - guilty: a piece that captures becomes guilty (`piece.guilty`), and can't
//   capture or give check until a bishop absolves it (landing, doesPieceAttack,
//   updateGuilt)
// - greedy: a piece can become the piece it captures (addGreedyMoves). The move
//   has the new type as its `promotion`, like a pawn's, and `optional: true`
// - levelup: a piece that has captured before (`piece.captures`) can move up a
//   level when it captures (addLevelUpMoves, pieceAfterMove). The moves are like
//   Greedy Chess's
// - damage: a piece hitting one with more hit points left than it has damages it
//   (`piece.damage`) instead of taking it, and stays where it is (landing,
//   damageDone, makeMove). The move has the damage as its `hit`
// - gladiator: Level-Up and Damage Chess in one (levelsUp, dealsDamage). A piece
//   keeps its damage when it levels up (pieceAfterMove)
// - pawnstorm: a second row of pawns in front of the usual one (boardFromBackRank),
//   which can move two squares too (getPawnMoves). A pawn that steps up to where
//   they start has had its first move (`piece.moved`, set in makeMove)
const VARIANT_IDS = VARIANTS.map((variant) => variant.id);

const DIAGONALS = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const STRAIGHTS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
/** Points per piece: for the material advantage, and Risky Chess's scores (a king is 12). */
export const PIECE_VALUES = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, amazon: 13, king: 12 };

/** Level-Up Chess: what each piece can level up to. Kings and Amazons can't. */
const NEXT_LEVEL = {
  pawn: ["bishop", "knight"],
  knight: ["rook"],
  bishop: ["rook"],
  rook: ["queen"],
  queen: ["amazon"],
};

/**
 * Damage Chess: the hit points each piece starts with. The ones it has left are
 * also the damage it does. A king has none: it takes anything in one go.
 */
const HIT_POINTS = { pawn: 1, knight: 2, bishop: 2, rook: 3, queen: 4, amazon: 5 };

/** The directions each sliding piece moves in. */
const DIRECTIONS = { bishop: DIAGONALS, rook: STRAIGHTS, queen: [...DIAGONALS, ...STRAIGHTS] };

export class ChessEngine {
  /** `options` turns variants on, e.g. `{ risky: true }`. */
  constructor(options = {}) {
    this.setVariantFlags(options);
    this.reset();
  }

  /** Set every variant flag from `flags`, leaving out ones that aren't given. */
  setVariantFlags(flags) {
    for (const id of VARIANT_IDS) this[id] = Boolean(flags[id]);
  }

  /** Whether pieces level up by capturing: Level-Up and Gladiator Chess. */
  get levelsUp() {
    return this.levelup || this.gladiator;
  }

  /** Whether pieces have hit points: Damage and Gladiator Chess. */
  get dealsDamage() {
    return this.damage || this.gladiator;
  }

  /** The variant flags, e.g. `{ iceskate: false, risky: true, … }`. */
  variantFlags() {
    return Object.fromEntries(VARIANT_IDS.map((id) => [id, this[id]]));
  }

  reset(position = null) {
    this.board = position || this.getStartingPosition();
    this.startingBoard = this.board.map((row) => row.slice());
    this.turn = "white";
    this.castlingRights = { white: { king: true, queen: true }, black: { king: true, queen: true } };
    this.enPassantTarget = null; // square behind the pawn that just double-moved
    this.halfMoveClock = 0;
    this.fullMoveNumber = 1;
    this.moveHistory = [];
    this.capturedPieces = { white: [], black: [] };
    this.gameOver = false;
    this.result = null; // 'white', 'black', 'draw'
    this.resultReason = null;
    this.positionHistory = {};
    this.recordPosition();
  }

  getStartingPosition() {
    return this.boardFromBackRank(["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"]);
  }

  /** A starting board from both sides' back rank, a list of piece types from the a-file. */
  boardFromBackRank(backRank) {
    // Board is 8x8 array, [rank][file], rank 0 = rank 8 (black's back rank)
    // Each cell is null or { type, color }. Pieces are never changed in place:
    // copies of the board (startingBoard, wouldBeInCheck) share the piece
    // objects, so to change one, put a new object on its square.
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));

    for (let file = 0; file < 8; file++) {
      board[0][file] = { type: backRank[file], color: "black" };
      board[1][file] = { type: "pawn", color: "black" };
      board[6][file] = { type: "pawn", color: "white" };
      board[7][file] = { type: backRank[file], color: "white" };
      if (this.pawnstorm) {
        board[2][file] = { type: "pawn", color: "black" };
        board[5][file] = { type: "pawn", color: "white" };
      }
    }

    return board;
  }

  // Setup for Chess960 - randomized back rank
  setup960() {
    const backRank = this.generate960BackRank();
    const board = this.boardFromBackRank(backRank);

    this.board = board;
    this.startingBoard = board.map((row) => row.slice());
    this.turn = "white";
    this.castlingRights = { white: { king: true, queen: true }, black: { king: true, queen: true } };
    this.enPassantTarget = null;
    this.halfMoveClock = 0;
    this.fullMoveNumber = 1;
    this.moveHistory = [];
    this.capturedPieces = { white: [], black: [] };
    this.gameOver = false;
    this.result = null;
    this.resultReason = null;
    this.positionHistory = {};
    this.recordPosition();

    // Store original king/rook positions for 960 castling
    this.initialKingFile = backRank.indexOf("king");
    this.initialRookFiles = {
      queen: backRank.indexOf("rook"),
      king: backRank.lastIndexOf("rook"),
    };
  }

  generate960BackRank() {
    // Generate a valid Chess960 position
    const pieces = Array(8).fill(null);

    // 1. Place bishops on opposite colors
    const lightSquares = [0, 2, 4, 6];
    const darkSquares = [1, 3, 5, 7];
    const lightIdx = lightSquares[Math.floor(Math.random() * 4)];
    const darkIdx = darkSquares[Math.floor(Math.random() * 4)];
    pieces[lightIdx] = "bishop";
    pieces[darkIdx] = "bishop";

    // 2. Place queen on a random empty square
    let empty = pieces.map((p, i) => (p === null ? i : -1)).filter((i) => i >= 0);
    const queenIdx = empty[Math.floor(Math.random() * empty.length)];
    pieces[queenIdx] = "queen";

    // 3. Place knights on two random empty squares
    empty = pieces.map((p, i) => (p === null ? i : -1)).filter((i) => i >= 0);
    const knight1Idx = Math.floor(Math.random() * empty.length);
    pieces[empty[knight1Idx]] = "knight";
    empty.splice(knight1Idx, 1);
    const knight2Idx = Math.floor(Math.random() * empty.length);
    pieces[empty[knight2Idx]] = "knight";
    empty.splice(knight2Idx, 1);

    // 4. Place rook, king, rook in remaining squares (king between rooks)
    empty = pieces.map((p, i) => (p === null ? i : -1)).filter((i) => i >= 0);
    pieces[empty[0]] = "rook";
    pieces[empty[1]] = "king";
    pieces[empty[2]] = "rook";

    return pieces;
  }

  // Build a compact hash of the position for repetition detection.
  // Encodes: active color, all 64 squares, castling rights, en-passant file.
  getBoardHash() {
    let hash = this.turn[0]; // 'w' or 'b'
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (p) {
          const sym = p.type === "knight" ? "n" : p.type[0];
          hash += p.color === "white" ? sym.toUpperCase() : sym;
          // Level-Up Chess: how many captures doesn't matter, only that it can level up
          if (p.captures) hash += "+";
          if (p.damage) hash += `-${p.damage}`; // Damage Chess
          if (p.moved) hash += "'"; // Pawn Storm Chess
          if (p.guilty) hash += p.repenting ? `~${p.repenting === true ? "" : p.repenting}~` : "!";
        } else {
          hash += "_";
        }
      }
    }
    hash +=
      (this.castlingRights.white.king ? "K" : "-") +
      (this.castlingRights.white.queen ? "Q" : "-") +
      (this.castlingRights.black.king ? "k" : "-") +
      (this.castlingRights.black.queen ? "q" : "-");
    hash += this.enPassantTarget !== null ? String(this.enPassantTarget.file) : "-";
    return hash;
  }

  recordPosition() {
    const hash = this.getBoardHash();
    this.positionHistory[hash] = (this.positionHistory[hash] || 0) + 1;
    return this.positionHistory[hash];
  }

  // Returns true when neither side has sufficient material to deliver checkmate.
  // Covers: K-K, K+B-K, K+N-K, and K+B-K+B with same-colour bishops.
  hasInsufficientMaterial() {
    // Guilty Chess: with no bishop left, and no pawn to promote to one, nothing can
    // ever be absolved, so guilty pieces will never capture or give check again
    const neverAbsolved =
      this.guilty && !this.board.some((row) => row.some((p) => p?.type === "bishop" || p?.type === "pawn"));
    const pieces = { white: [], black: [] };
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (neverAbsolved && p?.guilty) continue;
        if (p && p.type !== "king") pieces[p.color].push({ ...p, rank: r, file: f });
      }
    }
    const w = pieces.white;
    const b = pieces.black;
    // K vs K
    if (w.length === 0 && b.length === 0) return true;
    // K+minor vs K (either side)
    if (w.length === 0 && b.length === 1 && (b[0].type === "bishop" || b[0].type === "knight")) return true;
    if (b.length === 0 && w.length === 1 && (w[0].type === "bishop" || w[0].type === "knight")) return true;
    // K+B vs K+B on same square colour. (Level-Up Chess: not if either has captured
    // before, as it could take the other and become a rook)
    if (w[0]?.captures || b[0]?.captures) return false;
    if (w.length === 1 && b.length === 1 && w[0].type === "bishop" && b[0].type === "bishop") {
      if ((w[0].rank + w[0].file) % 2 === (b[0].rank + b[0].file) % 2) return true;
    }
    return false;
  }

  // Risky Chess: K vs K is a deliberate house-rule draw — even though kings can capture kings,
  // two lone kings chasing each other indefinitely isn't meaningful play. Any other material
  // present can still lead to a king capture, so the game continues in those cases.
  hasOnlyKings() {
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (p && p.type !== "king") return false;
      }
    }
    return true;
  }

  /**
   * The piece a move would capture (en passant included, castling and Damage
   * Chess's hits never), or null. `move` has fromRank, fromFile, toRank, toFile, and optionally
   * enPassant and castling, like a pending move in the UI.
   */
  pieceCapturedBy(move) {
    if (move.castling || !this.getPiece(move.fromRank, move.fromFile)) return null;
    const captured = move.enPassant
      ? this.getPiece(move.fromRank, move.toFile)
      : this.getPiece(move.toRank, move.toFile);
    return this.hitBy(move) ? null : captured || null;
  }

  /**
   * Damage Chess: the damage a move would do instead of capturing, or 0 if it
   * isn't a hit. `move` is as for pieceCapturedBy.
   */
  hitBy(move) {
    if (move.castling || move.enPassant) return 0;
    return this.damageDone(this.getPiece(move.fromRank, move.fromFile), this.getPiece(move.toRank, move.toFile));
  }

  /**
   * Damage Chess: the hit points a piece has left, which are also the damage it does,
   * or null for a king, which has none. One hit of at least this much takes it.
   */
  hitPoints(piece) {
    if (piece.type === "king") return null;
    return HIT_POINTS[piece.type] - (piece.damage ?? 0);
  }

  /**
   * Damage Chess: the damage `mover` does to `target` without taking it: the hit
   * points it has left itself, if `target` has more. Otherwise 0: it takes it, as
   * a king always does.
   */
  damageDone(mover, target) {
    if (!this.dealsDamage || !mover || !target || mover.color === target.color) return 0;
    if (mover.type === "king" || target.type === "king") return 0;
    const damage = this.hitPoints(mover);
    return damage < this.hitPoints(target) ? damage : 0;
  }

  /** Damage Chess: what a piece is after a hit doing `hit` points of damage. */
  pieceAfterHit(piece, hit) {
    return { ...piece, damage: (piece.damage ?? 0) + hit };
  }

  /**
   * Each side's points on the board, `{ white, black }`, using PIECE_VALUES.
   * With `pending` (a move not made yet, as for pieceCapturedBy, plus
   * promotion), the points as they'd be after it.
   */
  materialScores(pending = null) {
    const scores = { white: 0, black: 0 };
    for (const row of this.board) {
      for (const p of row) {
        if (p) scores[p.color] += PIECE_VALUES[p.type] || 0;
      }
    }
    if (pending) {
      const captured = this.pieceCapturedBy(pending);
      if (captured) scores[captured.color] -= PIECE_VALUES[captured.type] || 0;
      const mover = this.getPiece(pending.fromRank, pending.fromFile);
      if (mover && pending.promotion) {
        scores[mover.color] += (PIECE_VALUES[pending.promotion] || 0) - (PIECE_VALUES[mover.type] || 0);
      }
    }
    return scores;
  }

  // Risky Chess: resolve a rule-based ending (50-move, repetition) by comparing
  // board material. The side with more remaining material wins; equal = draw.
  _resolveRiskyBoardPoints(moveData, reason) {
    const { white: whiteScore, black: blackScore } = this.materialScores();
    const diff = Math.abs(whiteScore - blackScore);
    if (whiteScore > blackScore) {
      this.result = "white";
      this.resultReason = `${reason} — ${diff} ${diff === 1 ? "point" : "points"} ahead`;
    } else if (blackScore > whiteScore) {
      this.result = "black";
      this.resultReason = `${reason} — ${diff} ${diff === 1 ? "point" : "points"} ahead`;
    } else {
      moveData.draw = true;
      this.result = "draw";
      this.resultReason = `${reason} — tied on points`;
    }
    moveData.ruleEnding = true;
  }

  getPiece(rank, file) {
    if (rank < 0 || rank > 7 || file < 0 || file > 7) return undefined;
    return this.board[rank][file];
  }

  // Get all legal moves for a piece at (rank, file)
  getLegalMoves(rank, file) {
    const piece = this.getPiece(rank, file);
    if (!piece || piece.color !== this.turn) return [];

    const pseudoMoves = this.getPseudoLegalMoves(rank, file, piece);

    // Filter out moves that leave the king in check.
    // Risky Chess: no check — any move is allowed, even exposing your own king.
    let legalMoves = this.risky
      ? pseudoMoves
      : pseudoMoves.filter((move) => {
          return !this.wouldBeInCheck(rank, file, move.rank, move.file, piece.color, move);
        });

    // Ice Skate: sliding pieces must go to the end of their path.
    // Exception: when the king is already in check, stopping at an intermediate
    // square to block is valid ("as far as you can go" to escape check).
    if (this.iceskate && ["bishop", "rook", "queen"].includes(piece.type) && !this.isInCheck(piece.color)) {
      const endpoints = this.getIceskateEndpointSet(rank, file, piece.color, piece.type);
      legalMoves = legalMoves.filter((m) => endpoints.has(`${m.rank},${m.file}`));
    }

    if (this.greedy) return this.addGreedyMoves(piece, legalMoves);
    if (this.levelsUp) return this.addLevelUpMoves(piece, legalMoves);
    return legalMoves;
  }

  /**
   * Greedy Chess: after each capture, add the same move with the piece becoming
   * the type it captures, if that's a different type (it can be worth less).
   * Kings stay kings, and a pawn reaching the last rank promotes as usual.
   * What a piece becomes can't expose its own king, so `moves` are already legal.
   */
  addGreedyMoves(piece, moves) {
    if (piece.type === "king") return moves;
    return moves.flatMap((move) => {
      const target = this.board[move.rank][move.file];
      if (!target || move.promotion || target.type === piece.type) return [move];
      return [move, { ...move, promotion: target.type, optional: true }];
    });
  }

  /**
   * Level-Up Chess: after each capture (en passant too) by a piece that has
   * captured before, add the same move with it becoming each piece of the next
   * level. A pawn reaching the last rank promotes as usual. As in Greedy Chess,
   * `moves` are already legal. (Gladiator Chess: a hit isn't a capture.)
   */
  addLevelUpMoves(piece, moves) {
    const levels = NEXT_LEVEL[piece.type];
    if (!piece.captures || !levels) return moves;
    return moves.flatMap((move) => {
      const captures = move.enPassant || (this.board[move.rank][move.file] && !move.hit);
      if (!captures || move.promotion) return [move];
      return [move, ...levels.map((type) => ({ ...move, promotion: type, optional: true }))];
    });
  }

  /**
   * What a piece is after a move, from what it `captured` (if anything) and its
   * `promotion` (if any). In Level-Up Chess, `captures` counts the captures it
   * has made since it became what it is, for pieces that can level up. In
   * Gladiator Chess, a piece that levels up keeps the damage it has taken.
   */
  pieceAfterMove(piece, captured, promotion) {
    if (promotion) {
      const { captures: _captures, ...rest } = piece; // a new piece starts counting again
      return { ...rest, type: promotion };
    }
    if (this.levelsUp && captured && NEXT_LEVEL[piece.type]) return { ...piece, captures: (piece.captures ?? 0) + 1 };
    return piece;
  }

  getIceskateEndpointSet(rank, file, color, pieceType) {
    const endpoints = new Set();
    for (const [dr, df] of DIRECTIONS[pieceType]) {
      let endRank = null,
        endFile = null;
      for (let dist = 1; dist <= 7; dist++) {
        const r = rank + dr * dist;
        const f = file + df * dist;
        if (r < 0 || r > 7 || f < 0 || f > 7) break;
        const target = this.board[r][f];
        if (!target) {
          endRank = r;
          endFile = f;
        } else {
          if (target.color !== color) {
            endRank = r;
            endFile = f;
          }
          break;
        }
      }
      if (endRank !== null) endpoints.add(`${endRank},${endFile}`);
    }
    return endpoints;
  }

  /**
   * What `mover` (a piece) moving onto a square holding `target` would do there:
   * "move" (it's empty), "capture", "friendly" (a capture of its own side's
   * piece, in Angry Chess), "hit" (it damages it and stays where it is, in
   * Damage Chess), or null when it can't go there.
   * Every piece's moves ask this, so a variant's capture rule goes here once.
   */
  landing(mover, target) {
    if (!target) return "move";
    if (this.guilty && mover.guilty) return null; // Guilty Chess: a guilty piece won't capture
    const { color } = mover;
    if (target.color === color) return this.angry && target.type !== "king" ? "friendly" : null;
    if (target.type === "king" && !this.risky) return null; // Only Risky Chess captures kings
    return this.damageDone(mover, target) ? "hit" : "capture";
  }

  /** A move onto a square, or null if `landing` doesn't allow it. */
  landingMove(mover, rank, file) {
    const target = this.board[rank][file];
    const kind = this.landing(mover, target);
    if (!kind) return null;
    if (kind === "hit") return { rank, file, hit: this.damageDone(mover, target) };
    return kind === "friendly" ? { rank, file, friendlyCapture: true } : { rank, file };
  }

  getPseudoLegalMoves(rank, file, piece) {
    switch (piece.type) {
      case "pawn":
        return this.getPawnMoves(rank, file, piece.color);
      case "knight":
        return this.getKnightMoves(rank, file);
      case "bishop":
        return this.getSlidingMoves(rank, file, "bishop");
      case "rook":
        return this.getSlidingMoves(rank, file, "rook");
      case "queen":
        return this.getSlidingMoves(rank, file, "queen");
      case "amazon":
        // Amazon = queen + knight moves
        return [...this.getSlidingMoves(rank, file, "queen"), ...this.getKnightMoves(rank, file)];
      case "king":
        return this.getKingMoves(rank, file, piece.color);
      default:
        return [];
    }
  }

  getPawnMoves(rank, file, color) {
    const moves = [];
    const direction = color === "white" ? -1 : 1;
    const startRank = color === "white" ? 6 : 1;
    const promotionRank = color === "white" ? 0 : 7;
    // Pawn Storm Chess: the front row of pawns starts a square further on
    const onStartSquare =
      rank === startRank || (this.pawnstorm && rank === startRank + direction && !this.board[rank][file].moved);

    // Determine promotion options
    const promotionOptions = ["queen", "rook", "bishop", "knight"];
    if (this.superchess) promotionOptions.unshift("amazon");

    // Forward one
    const oneAhead = rank + direction;
    if (oneAhead >= 0 && oneAhead <= 7 && !this.board[oneAhead][file]) {
      if (oneAhead === promotionRank) {
        for (const promo of promotionOptions) {
          moves.push({ rank: oneAhead, file, promotion: promo });
        }
      } else {
        moves.push({ rank: oneAhead, file });
      }

      // Forward two from starting position
      const twoAhead = rank + 2 * direction;
      if (onStartSquare && !this.board[twoAhead][file]) {
        moves.push({ rank: twoAhead, file });
      }
    }

    // Captures (including en passant)
    for (const df of [-1, 1]) {
      const captureFile = file + df;
      if (captureFile < 0 || captureFile > 7) continue;

      // A pawn only goes diagonally to capture
      const kind = this.landing(this.board[rank][file], this.board[oneAhead][captureFile]);
      const isFriendlyCapture = kind === "friendly";
      if (kind === "capture" || isFriendlyCapture) {
        if (oneAhead === promotionRank) {
          for (const promo of promotionOptions) {
            moves.push({
              rank: oneAhead,
              file: captureFile,
              promotion: promo,
              friendlyCapture: isFriendlyCapture || undefined,
            });
          }
        } else {
          moves.push({ rank: oneAhead, file: captureFile, friendlyCapture: isFriendlyCapture || undefined });
        }
      }

      // Damage Chess: it stays where it is, so it doesn't promote on the last rank
      if (kind === "hit") moves.push(this.landingMove(this.board[rank][file], oneAhead, captureFile));

      // En passant (not for a guilty pawn in Guilty Chess)
      if (
        !(this.guilty && this.board[rank][file].guilty) &&
        this.enPassantTarget &&
        this.enPassantTarget.rank === oneAhead &&
        this.enPassantTarget.file === captureFile
      ) {
        moves.push({ rank: oneAhead, file: captureFile, enPassant: true });
      }
    }

    return moves;
  }

  getKnightMoves(rank, file) {
    const moves = [];
    const offsets = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];

    for (const [dr, df] of offsets) {
      const r = rank + dr;
      const f = file + df;
      if (r < 0 || r > 7 || f < 0 || f > 7) continue;
      const move = this.landingMove(this.board[rank][file], r, f);
      if (move) moves.push(move);
    }

    return moves;
  }

  getSlidingMoves(rank, file, pieceType) {
    const moves = [];

    for (const [dr, df] of DIRECTIONS[pieceType]) {
      // Generate all squares along the path. The ice skate "endpoint only"
      // constraint is enforced in getLegalMoves (with a check-blocking exception).
      for (let dist = 1; dist <= 7; dist++) {
        const r = rank + dr * dist;
        const f = file + df * dist;
        if (r < 0 || r > 7 || f < 0 || f > 7) break;

        const move = this.landingMove(this.board[rank][file], r, f);
        if (move) moves.push(move);
        if (this.board[r][f]) break; // blocked
      }
    }

    return moves;
  }

  getKingMoves(rank, file, color) {
    const moves = [];
    const offsets = [
      [-1, -1],
      [-1, 0],
      [-1, 1],
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 0],
      [1, 1],
    ];

    for (const [dr, df] of offsets) {
      const r = rank + dr;
      const f = file + df;
      if (r < 0 || r > 7 || f < 0 || f > 7) continue;
      const move = this.landingMove(this.board[rank][file], r, f);
      if (move) moves.push(move);
    }

    // Castling
    const rights = this.castlingRights[color];
    const baseRank = color === "white" ? 7 : 0;

    // Risky Chess: no check concept, so castling is always allowed (no attacked-square checks)
    if (rank === baseRank && (this.risky || !this.isSquareAttacked(rank, file, color))) {
      // Kingside
      if (rights.king) {
        if (this.canCastle(color, "king")) {
          moves.push({ rank: baseRank, file: 6, castling: "king" });
        }
      }
      // Queenside
      if (rights.queen) {
        if (this.canCastle(color, "queen")) {
          moves.push({ rank: baseRank, file: 2, castling: "queen" });
        }
      }
    }

    return moves;
  }

  canCastle(color, side) {
    const baseRank = color === "white" ? 7 : 0;

    const kingFile = this.getInitialKingFile();
    const rookFile = this.getInitialRookFile(side);
    const kingDest = side === "king" ? 6 : 2;
    const rookDest = side === "king" ? 5 : 3;

    // Check rook is there
    const rook = this.board[baseRank][rookFile];
    if (!rook || rook.type !== "rook" || rook.color !== color) return false;

    // Check squares between king and destination are empty (excluding king and rook positions)
    const kingPath = this.getSquaresBetween(kingFile, kingDest);
    const rookPath = this.getSquaresBetween(rookFile, rookDest);
    const allSquares = new Set([...kingPath, ...rookPath, kingDest, rookDest]);
    allSquares.delete(kingFile);
    allSquares.delete(rookFile);

    for (const f of allSquares) {
      if (this.board[baseRank][f]) return false;
    }

    // Check king doesn't pass through or land on attacked square
    // Risky Chess: skip this check — no check concept
    if (!this.risky) {
      const kingTravel = this.getSquaresBetween(kingFile, kingDest);
      kingTravel.push(kingDest);
      for (const f of kingTravel) {
        if (this.isSquareAttacked(baseRank, f, color)) return false;
      }
    }

    return true;
  }

  getSquaresBetween(fileA, fileB) {
    const squares = [];
    if (fileA === fileB) return squares;
    const step = fileA < fileB ? 1 : -1;
    for (let f = fileA + step; f !== fileB; f += step) {
      squares.push(f);
    }
    return squares;
  }

  // Returns the file the king started on (4 for standard, varies for 960).
  getInitialKingFile() {
    return this.initialKingFile ?? 4;
  }

  // Returns the file the king-side or queen-side rook started on.
  getInitialRookFile(side) {
    return this.initialRookFiles?.[side] ?? (side === "king" ? 7 : 0);
  }

  isSquareAttacked(rank, file, byColor) {
    // Check if any opponent piece attacks this square
    const opponent = byColor === "white" ? "black" : "white";

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = this.board[r][f];
        if (!piece || piece.color !== opponent) continue;

        // Get attack squares (not full legal moves, just raw attacks)
        if (this.doesPieceAttack(r, f, piece, rank, file)) {
          return true;
        }
      }
    }
    return false;
  }

  doesPieceAttack(fromRank, fromFile, piece, targetRank, targetFile) {
    if (this.guilty && piece.guilty) return false; // Guilty Chess: it won't capture, so it doesn't threaten
    const dr = targetRank - fromRank;
    const df = targetFile - fromFile;
    const absDr = Math.abs(dr);
    const absDf = Math.abs(df);

    switch (piece.type) {
      case "pawn": {
        const direction = piece.color === "white" ? -1 : 1;
        return dr === direction && absDf === 1;
      }
      case "knight":
        return (absDr === 2 && absDf === 1) || (absDr === 1 && absDf === 2);
      case "king":
        return absDr <= 1 && absDf <= 1 && absDr + absDf > 0;
      case "bishop":
        if (absDr !== absDf || absDr === 0) return false;
        return this.isSlidingPathClear(fromRank, fromFile, targetRank, targetFile);
      case "rook":
        if (dr !== 0 && df !== 0) return false;
        return this.isSlidingPathClear(fromRank, fromFile, targetRank, targetFile);
      case "queen":
        if (dr !== 0 && df !== 0 && absDr !== absDf) return false;
        return this.isSlidingPathClear(fromRank, fromFile, targetRank, targetFile);
      case "amazon": {
        // Amazon attacks as both queen and knight
        // Queen part
        if ((dr === 0 || df === 0 || absDr === absDf) && (dr !== 0 || df !== 0)) {
          if (this.isSlidingPathClear(fromRank, fromFile, targetRank, targetFile)) return true;
        }
        // Knight part
        if ((absDr === 2 && absDf === 1) || (absDr === 1 && absDf === 2)) {
          return true;
        }
        return false;
      }
      default:
        return false;
    }
  }

  /**
   * Guilty Chess: update everyone's guilt after a `color` piece has moved to
   * (toRank, toFile), capturing or not. In order:
   *
   * 1. Each of the mover's guilty pieces that's still next to a bishop it was
   *    next to at the end of its side's last turn (`repenting`) is absolved. A
   *    bishop counts as next to itself, so a bishop that captures is absolved at
   *    the end of its side's next turn, wherever it goes. One that's next to a
   *    bishop, but not the same one, starts repenting again with the new one.
   * 2. A piece that captured becomes guilty.
   * 3. A bishop that moved absolves every guilty piece next to it, of either
   *    colour. A pawn promoting to a bishop counts: a bishop has arrived.
   * 4. A piece no longer next to any bishop it's repenting with (one moved away
   *    or was captured) stops repenting, so it has to start again.
   *
   * `repenting` is the squares of the bishops it's waiting by, such as "c4 e4".
   * A bishop that moves next to a guilty piece absolves it at once, so a bishop
   * a piece is waiting by never moves, and its square says which bishop it is.
   * `true` (saved before this was kept) means any bishop next to it.
   *
   * Pieces are replaced, never changed in place. Returns the squares absolved in step 3.
   */
  updateGuilt(color, toRank, toFile, captured) {
    const absolve = (r, f) => {
      const { guilty: _guilty, repenting: _repenting, ...innocent } = this.board[r][f];
      this.board[r][f] = innocent;
    };
    const stopRepenting = (r, f) => {
      const { repenting: _repenting, ...stillGuilty } = this.board[r][f];
      this.board[r][f] = stillGuilty;
    };

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (!p?.guilty || p.color !== color) continue;
        const bishops = this.bishopsNextTo(r, f);
        if (this.isBeingAbsolved(r, f)) {
          absolve(r, f);
        } else if (bishops.length > 0) {
          this.board[r][f] = { ...p, repenting: bishops.join(" ") };
        } else if (p.repenting) {
          stopRepenting(r, f);
        }
      }
    }

    const mover = this.board[toRank][toFile];
    if (captured) {
      this.board[toRank][toFile] = { ...mover, guilty: true };
      const bishops = this.bishopsNextTo(toRank, toFile);
      if (bishops.length > 0) this.board[toRank][toFile].repenting = bishops.join(" ");
    }

    const absolved = [];
    if (mover.type === "bishop") {
      for (const [dr, df] of DIRECTIONS.queen) {
        const r = toRank + dr;
        const f = toFile + df;
        if (this.getPiece(r, f)?.guilty) {
          absolve(r, f);
          absolved.push({ rank: r, file: f });
        }
      }
    }

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        if (this.board[r][f]?.repenting && !this.isBeingAbsolved(r, f)) stopRepenting(r, f);
      }
    }
    return absolved;
  }

  /**
   * Guilty Chess: whether the guilty piece on a square will be absolved at the
   * end of its side's next turn if it stays next to the same bishop. It was next
   * to a bishop at the end of its side's last turn (`repenting`) and still is:
   * that bishop hasn't moved away or been captured since. A repenting bishop is
   * always next to itself. It still can't capture on that turn, only on the one after.
   */
  isBeingAbsolved(rank, file) {
    const piece = this.board[rank][file];
    if (!piece?.guilty || !piece.repenting) return false;
    if (piece.type === "bishop") return true;
    const bishops = this.bishopsNextTo(rank, file);
    if (piece.repenting === true) return bishops.length > 0;
    const waitingBy = piece.repenting.split(" ");
    return bishops.some((square) => waitingBy.includes(square));
  }

  /**
   * Guilty Chess: the squares of the bishops, of either colour, next to a
   * square, such as ["c4", "e4"], including the square itself if it holds one.
   */
  bishopsNextTo(rank, file) {
    const squares = [];
    for (const [dr, df] of [[0, 0], ...DIRECTIONS.queen]) {
      const r = rank + dr;
      const f = file + df;
      if (this.getPiece(r, f)?.type === "bishop") squares.push("abcdefgh"[f] + (8 - r));
    }
    return squares;
  }

  isSlidingPathClear(fromRank, fromFile, toRank, toFile) {
    const dr = Math.sign(toRank - fromRank);
    const df = Math.sign(toFile - fromFile);
    let r = fromRank + dr;
    let f = fromFile + df;

    while (r !== toRank || f !== toFile) {
      if (this.board[r][f]) return false;
      r += dr;
      f += df;
    }
    return true;
  }

  wouldBeInCheck(fromRank, fromFile, toRank, toFile, color, move) {
    // Damage Chess: a hit moves nothing, so it can't stop a check or walk into one
    if (move.hit) return this.isInCheck(color);

    // Simulate the move and check if own king is in check
    const savedBoard = this.board.map((row) => row.slice());
    const savedEnPassant = this.enPassantTarget;

    // Make the move on the board
    const piece = this.board[fromRank][fromFile];
    this.board[toRank][toFile] = piece;
    this.board[fromRank][fromFile] = null;

    // Handle en passant capture
    if (move.enPassant) {
      const capturedRank = fromRank; // pawn is on the same rank
      this.board[capturedRank][toFile] = null;
    }

    // Handle castling - move the rook too
    if (move.castling) {
      const baseRank = color === "white" ? 7 : 0;
      const rookFromFile = this.getInitialRookFile(move.castling);
      const rookToFile = move.castling === "king" ? 5 : 3;
      // Read rook from the saved (pre-move) board to handle 960 overlap cases
      // where the rook's start square coincides with the king's destination.
      const rookPiece = savedBoard[baseRank][rookFromFile];
      this.board[baseRank][rookFromFile] = null;
      this.board[baseRank][toFile] = piece; // re-place king (handles rookFromFile === toFile)
      this.board[baseRank][rookToFile] = rookPiece;
    }

    // A promotion, and in Guilty Chess, who's guilty afterwards: a bishop
    // moving here could absolve an enemy piece that would then attack the king
    if (move.promotion) this.board[toRank][toFile] = { ...piece, type: move.promotion };
    if (this.guilty) {
      const captured = move.enPassant || (savedBoard[toRank][toFile] !== null && !move.castling);
      this.updateGuilt(color, toRank, toFile, captured);
    }

    // Find king position
    let kingRank, kingFile;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (p && p.type === "king" && p.color === color) {
          kingRank = r;
          kingFile = f;
        }
      }
    }

    const inCheck = this.isSquareAttacked(kingRank, kingFile, color);

    // Restore board
    this.board = savedBoard;
    this.enPassantTarget = savedEnPassant;

    return inCheck;
  }

  isInCheck(color) {
    // Find king
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (p && p.type === "king" && p.color === color) {
          return this.isSquareAttacked(r, f, color);
        }
      }
    }
    return false;
  }

  hasLegalMoves(color) {
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = this.board[r][f];
        if (!piece || piece.color !== color) continue;
        const savedTurn = this.turn;
        this.turn = color;
        const moves = this.getLegalMoves(r, f);
        this.turn = savedTurn;
        if (moves.length > 0) return true;
      }
    }
    return false;
  }

  // Count how many of a player's pieces of a given type have been genuinely
  // captured by the opponent, or in Greedy and Level-Up Chess, have become another type
  // (which puts them in the opponent's capture list too) (as opposed to entries in the capture list that
  // were self-credited from the opponent's own promotions).
  //
  // genuineCaptured = (pieces the player ever had) − (pieces still on board)
  //   where "ever had" = starting pieces + prior promotions to that type.
  //
  // IMPORTANT: call this BEFORE placing a newly promoted piece on the board so
  // that both makeMove() and UI preview callers see consistent counts.
  genuineCapturedCount(color, pieceType) {
    let startingCount = 0;
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        const p = this.startingBoard[r][f];
        if (p && p.color === color && p.type === pieceType) startingCount++;
      }
    let previousPromotions = 0;
    for (const m of this.moveHistory) {
      if (m.piece.color === color && m.promotion === pieceType) previousPromotions++;
    }
    let onBoard = 0;
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (p && p.color === color && p.type === pieceType) onBoard++;
      }
    return startingCount + previousPromotions - onBoard;
  }

  // Simulate a move and return { check, checkmate } for the opponent — without
  // permanently modifying game state. Used for move-preview indicators.
  previewMoveResult(fromRank, fromFile, toRank, toFile, promotion = null, castling = undefined) {
    const piece = this.board[fromRank][fromFile];
    if (!piece)
      return {
        check: false,
        checkmate: false,
        stalemate: false,
        draw: false,
        kingCapture: false,
        absolved: [],
        guilt: [],
        capturedPieces: null,
      };

    // Deep-copy the entire engine state, apply the move for real, read the result
    // flags (check/checkmate/stalemate/draw), then restore. This avoids brittle
    // manual hash re-computation and correctly handles all draw conditions.
    const savedState = JSON.parse(JSON.stringify(this.serialize()));
    const moveData = this.makeMove(fromRank, fromFile, toRank, toFile, promotion, castling);

    if (!moveData) {
      this.deserialize(savedState);
      return {
        check: false,
        checkmate: false,
        stalemate: false,
        draw: false,
        kingCapture: false,
        absolved: [],
        guilt: [],
        capturedPieces: null,
      };
    }
    const capturedPieces = { white: [...this.capturedPieces.white], black: [...this.capturedPieces.black] };
    // Guilty Chess: the guilty pieces after the move, and which are being absolved
    const guilt = [];
    if (this.guilty) {
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const p = this.board[r][f];
          if (p?.guilty)
            guilt.push({ rank: r, file: f, color: p.color, type: p.type, absolving: this.isBeingAbsolved(r, f) });
        }
      }
    }
    this.deserialize(savedState);
    return {
      check: !!moveData.check,
      checkmate: !!moveData.checkmate,
      stalemate: !!moveData.stalemate,
      draw: !!moveData.draw,
      kingCapture: !!moveData.kingCapture,
      absolved: moveData.absolved ?? [], // Guilty Chess: the squares a bishop absolved
      guilt,
      capturedPieces,
    };
  }

  // Make a move. Returns move data for sync, or null if illegal.
  makeMove(fromRank, fromFile, toRank, toFile, promotion = null, castling = undefined) {
    const piece = this.getPiece(fromRank, fromFile);
    if (!piece || piece.color !== this.turn) return null;

    const legalMoves = this.getLegalMoves(fromRank, fromFile);
    const matchingMove = legalMoves.find((m) => {
      if (m.rank !== toRank || m.file !== toFile) return false;
      // Greedy and Level-Up Chess: only become another piece when asked to, and only one that's offered
      if (m.optional) return m.promotion === promotion;
      if ((this.greedy || this.levelsUp || m.hit) && promotion && !m.promotion) return false;
      if (m.promotion && promotion) return m.promotion === promotion;
      if (m.promotion && !promotion) return m.promotion === "queen"; // default
      // Disambiguate castling when caller specifies a preference
      if (castling !== undefined) return (m.castling || null) === castling;
      return true;
    });

    if (!matchingMove) return null;

    const moveData = {
      from: { rank: fromRank, file: fromFile },
      to: { rank: toRank, file: toFile },
      piece: { ...piece },
      captured: null,
      promotion: matchingMove.promotion || null,
      castling: matchingMove.castling || null,
      enPassant: matchingMove.enPassant || false,
      friendlyCapture: matchingMove.friendlyCapture || false,
      check: false,
      checkmate: false,
      stalemate: false,
      disambiguation: this.computeDisambiguation(fromRank, fromFile, toRank, toFile, piece),
    };
    const { hit } = matchingMove; // Damage Chess: nothing moves and nothing's captured
    if (hit) moveData.hit = hit;

    // Capture
    // In Chess 960, castling is encoded as the king moving to the rook's square,
    // so the destination square holds a friendly rook — not a capture.
    const targetPiece = this.board[toRank][toFile];
    if (targetPiece && !matchingMove.castling && !hit) {
      moveData.captured = { ...targetPiece };
      // Friendly capture (angry chess): credit the opponent so display is correct
      if (targetPiece.color === piece.color) {
        const opponent = piece.color === "white" ? "black" : "white";
        this.capturedPieces[opponent].push(targetPiece.type);
      } else {
        this.capturedPieces[piece.color].push(targetPiece.type);
      }
    }

    // En passant capture
    if (matchingMove.enPassant) {
      const capturedRank = fromRank;
      moveData.captured = { ...this.board[capturedRank][toFile] };
      this.capturedPieces[piece.color].push("pawn");
      this.board[capturedRank][toFile] = null;
    }

    // Pre-save castling rook BEFORE the king moves (avoids 960 overlap issues
    // where the rook's start square coincides with the king's destination).
    let castleRookFromFile = null;
    let castleRookPiece = null;
    if (matchingMove.castling) {
      const baseRank = piece.color === "white" ? 7 : 0;
      castleRookFromFile = this.getInitialRookFile(matchingMove.castling);
      castleRookPiece = this.board[baseRank][castleRookFromFile];
    }

    // Move the piece
    if (!hit) {
      this.board[toRank][toFile] = piece;
      this.board[fromRank][fromFile] = null;
    }

    // Promotion — capture-pen accounting runs BEFORE the board is updated so
    // that genuineCapturedCount() sees the pre-promotion board (consistent with
    // the UI preview path which also reads the pre-move board).
    if (matchingMove.promotion) {
      const opponent = piece.color === "white" ? "black" : "white";
      const promoType = matchingMove.promotion;

      // The promoting pawn leaves the board → opponent "gains" a pawn.
      // (In Greedy and Level-Up Chess it can be any piece, becoming another.)
      this.capturedPieces[opponent].push(piece.type);

      // Determine whether the opponent genuinely captured one of the promoter's
      // pieces of this type. If so, the promoted piece "comes back" from their
      // captures; otherwise the promoting player is credited with a new one.
      const capturedFromPromoter = this.genuineCapturedCount(piece.color, promoType);
      if (capturedFromPromoter > 0) {
        const opponentIdx = this.capturedPieces[opponent].indexOf(promoType);
        if (opponentIdx !== -1) {
          this.capturedPieces[opponent].splice(opponentIdx, 1);
        } else {
          this.capturedPieces[piece.color].push(promoType);
        }
      } else {
        this.capturedPieces[piece.color].push(promoType);
      }
    }

    // Now place the promoted piece on the board, or count the capture (Level-Up Chess).
    // (A promoted piece is the same piece, so it keeps any guilt: Guilty Chess)
    this.board[toRank][toFile] = hit
      ? this.pieceAfterHit(targetPiece, hit)
      : this.pieceAfterMove(piece, moveData.captured, matchingMove.promotion);

    // Pawn Storm Chess: a pawn that steps up to where the front row starts has had
    // its first move. Anywhere else, its square says so, so it needs no mark.
    if (this.pawnstorm && piece.type === "pawn" && !matchingMove.promotion) {
      const { moved: _moved, ...pawn } = piece;
      const frontRow = piece.color === "white" ? 5 : 2;
      this.board[toRank][toFile] = toRank === frontRow ? { ...pawn, moved: true } : pawn;
    }

    // Castling - move the rook
    if (matchingMove.castling) {
      const baseRank = piece.color === "white" ? 7 : 0;
      const rookToFile = matchingMove.castling === "king" ? 5 : 3;
      this.board[baseRank][castleRookFromFile] = null;
      this.board[baseRank][toFile] = piece; // re-place king (handles 960 rookFromFile === toFile overlap)
      this.board[baseRank][rookToFile] = castleRookPiece;
    }

    // Guilty Chess: the capturer becomes guilty, and bishops absolve
    if (this.guilty) {
      const absolved = this.updateGuilt(piece.color, toRank, toFile, Boolean(moveData.captured));
      if (absolved.length) moveData.absolved = absolved;
    }

    // Update en passant target
    if (piece.type === "pawn" && Math.abs(toRank - fromRank) === 2) {
      this.enPassantTarget = {
        rank: (fromRank + toRank) / 2,
        file: fromFile,
      };
    } else {
      this.enPassantTarget = null;
    }

    // Update castling rights
    if (piece.type === "king") {
      this.castlingRights[piece.color].king = false;
      this.castlingRights[piece.color].queen = false;
    }
    if (piece.type === "rook" && !hit) {
      const baseRank = piece.color === "white" ? 7 : 0;
      if (fromRank === baseRank && fromFile === this.getInitialRookFile("queen"))
        this.castlingRights[piece.color].queen = false;
      if (fromRank === baseRank && fromFile === this.getInitialRookFile("king"))
        this.castlingRights[piece.color].king = false;
    }
    // If a rook is captured, remove that side's castling rights
    if (moveData.captured && moveData.captured.type === "rook") {
      const capturedColor = moveData.captured.color;
      const capturedBaseRank = capturedColor === "white" ? 7 : 0;
      if (toRank === capturedBaseRank && toFile === this.getInitialRookFile("queen"))
        this.castlingRights[capturedColor].queen = false;
      if (toRank === capturedBaseRank && toFile === this.getInitialRookFile("king"))
        this.castlingRights[capturedColor].king = false;
    }

    // Update half-move clock (damage can't be undone, so a hit counts like a capture)
    if (piece.type === "pawn" || moveData.captured || hit) {
      this.halfMoveClock = 0;
    } else {
      this.halfMoveClock++;
    }

    // Switch turn
    if (this.turn === "black") this.fullMoveNumber++;
    this.turn = this.turn === "white" ? "black" : "white";

    // Risky Chess: king capture ends the game — winner by total capture points
    if (this.risky && moveData.captured && moveData.captured.type === "king") {
      moveData.kingCapture = true;
      this.gameOver = true;
      const RISKY_TIE_IS_DRAW = true;
      let whiteScore = 0,
        blackScore = 0;
      for (const t of this.capturedPieces.white) whiteScore += PIECE_VALUES[t] || 0;
      for (const t of this.capturedPieces.black) blackScore += PIECE_VALUES[t] || 0;
      const diff = Math.abs(whiteScore - blackScore);
      if (whiteScore > blackScore) {
        this.result = "white";
        this.resultReason = `king captured — ${diff} ${diff === 1 ? "point" : "points"} ahead`;
        if (piece.color !== "white") moveData.kingCaptureLoss = true;
      } else if (blackScore > whiteScore) {
        this.result = "black";
        this.resultReason = `king captured — ${diff} ${diff === 1 ? "point" : "points"} ahead`;
        if (piece.color !== "black") moveData.kingCaptureLoss = true;
      } else {
        if (RISKY_TIE_IS_DRAW) {
          moveData.draw = true;
          this.result = "draw";
          this.resultReason = "king captured — tied on points";
        } else {
          this.result = piece.color;
          this.resultReason = "king captured — tiebreaker";
        }
      }
    }

    // Check for check/checkmate/stalemate (skip in Risky Chess — no check concept)
    if (!this.risky) {
      if (this.isInCheck(this.turn)) {
        moveData.check = true;
        if (!this.hasLegalMoves(this.turn)) {
          moveData.checkmate = true;
          this.gameOver = true;
          this.result = piece.color;
          this.resultReason = "checkmate";
        }
      } else if (!this.hasLegalMoves(this.turn)) {
        moveData.stalemate = true;
        this.gameOver = true;
        this.result = "draw";
        this.resultReason = "stalemate";
      }
    }

    // 50-move rule
    if (!this.gameOver && this.halfMoveClock >= 100) {
      this.gameOver = true;
      if (this.risky) {
        this._resolveRiskyBoardPoints(moveData, "fifty-move rule");
      } else {
        moveData.draw = true;
        this.result = "draw";
        this.resultReason = "fifty-move rule";
      }
    }

    // Threefold repetition
    if (!this.gameOver && this.recordPosition() >= 3) {
      this.gameOver = true;
      if (this.risky) {
        this._resolveRiskyBoardPoints(moveData, "repetition");
      } else {
        moveData.draw = true;
        this.result = "draw";
        this.resultReason = "repetition";
      }
    }

    // Insufficient material
    // Risky Chess: K vs K is a house-rule draw (kings can technically capture each other,
    // but it's an intentional dead-position rule). Any other material keeps the game alive.
    // Standard: K vs K, K+minor vs K, K+B vs K+B (same colour bishops).
    if (!this.gameOver && (this.risky ? this.hasOnlyKings() : this.hasInsufficientMaterial())) {
      moveData.draw = true;
      this.gameOver = true;
      this.result = "draw";
      this.resultReason = "insufficient material";
    }

    this.moveHistory.push(moveData);
    return moveData;
  }

  // Serialize the game state for Firebase
  serialize() {
    return {
      board: this.board,
      turn: this.turn,
      castlingRights: this.castlingRights,
      enPassantTarget: this.enPassantTarget,
      halfMoveClock: this.halfMoveClock,
      fullMoveNumber: this.fullMoveNumber,
      moveHistory: this.moveHistory,
      capturedPieces: this.capturedPieces,
      gameOver: this.gameOver,
      result: this.result,
      resultReason: this.resultReason,
      ...this.variantFlags(),
      positionHistory: this.positionHistory,
      startingBoard: this.startingBoard,
      initialKingFile: this.initialKingFile ?? null,
      initialRookFiles: this.initialRookFiles ?? null,
    };
  }

  // Restore from serialized state
  deserialize(state) {
    // Firebase strips null values from arrays/objects, so we must rebuild
    // the board as a proper 8x8 array, replacing any missing entries with null.
    this.board = Array.from({ length: 8 }, (_, r) => {
      const row = state.board ? state.board[r] : null;
      return Array.from({ length: 8 }, (_, f) => {
        if (!row) return null;
        return row[f] || null;
      });
    });

    this.turn = state.turn || "white";
    this.castlingRights = state.castlingRights || {
      white: { king: true, queen: true },
      black: { king: true, queen: true },
    };
    this.enPassantTarget = state.enPassantTarget || null;
    this.halfMoveClock = state.halfMoveClock || 0;
    this.fullMoveNumber = state.fullMoveNumber || 1;
    // Firebase may convert arrays to objects with numeric keys — normalize both
    this.moveHistory = state.moveHistory ? Object.values(state.moveHistory) : [];
    // Always rebuild capturedPieces as proper arrays.
    // Firebase strips empty arrays entirely, so .white/.black may be absent or
    // come back as a numeric-keyed object when non-empty.
    const cp = state.capturedPieces || {};
    this.capturedPieces = {
      white: Array.isArray(cp.white) ? [...cp.white] : cp.white ? Object.values(cp.white) : [],
      black: Array.isArray(cp.black) ? [...cp.black] : cp.black ? Object.values(cp.black) : [],
    };
    this.gameOver = state.gameOver || false;
    this.result = state.result || null;
    this.resultReason = state.resultReason || null;
    this.setVariantFlags(state);
    this.positionHistory = state.positionHistory
      ? typeof state.positionHistory === "object"
        ? { ...state.positionHistory }
        : {}
      : {};
    this.startingBoard = state.startingBoard
      ? Array.from({ length: 8 }, (_, r) => {
          const row = state.startingBoard[r] || null;
          return Array.from({ length: 8 }, (_, f) => (row ? row[f] || null : null));
        })
      : this.getStartingPosition();

    // Restore 960 initial positions (serialized directly, or inferred from startingBoard
    // for backward compatibility with states saved before this field was added).
    this.initialKingFile = state.initialKingFile ?? null;
    this.initialRookFiles = state.initialRookFiles ?? null;
    if (this.initialKingFile === null && this.startingBoard) {
      const backRank = this.startingBoard[7];
      const rooks = [];
      for (let f = 0; f < 8; f++) {
        const p = backRank[f];
        if (!p) continue;
        if (p.type === "king") this.initialKingFile = f;
        if (p.type === "rook") rooks.push(f);
      }
      if (rooks.length >= 2) {
        this.initialRookFiles = { queen: rooks[0], king: rooks[1] };
      }
    }
  }

  // Find disambiguation string for a piece moving from (fromRank,fromFile) to (toRank,toFile).
  // Must be called before the move is applied to the board.
  computeDisambiguation(fromRank, fromFile, toRank, toFile, piece) {
    if (piece.type === "pawn" || piece.type === "king") return "";

    const ambiguous = [];
    const savedTurn = this.turn;
    const savedIceskate = this.iceskate;
    this.turn = piece.color;
    // Disable ice skate for disambiguation so notation is valid for standard
    // engines — they don't know about the ice skate stopping restriction.
    this.iceskate = false;

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        if (r === fromRank && f === fromFile) continue;
        const p = this.board[r][f];
        if (!p || p.type !== piece.type || p.color !== piece.color) continue;
        const moves = this.getLegalMoves(r, f);
        if (moves.some((m) => m.rank === toRank && m.file === toFile)) {
          ambiguous.push({ rank: r, file: f });
        }
      }
    }

    this.turn = savedTurn;
    this.iceskate = savedIceskate;

    if (ambiguous.length === 0) return "";

    const files = "abcdefgh";
    const ranks = "87654321";
    const fileUnique = ambiguous.every((p) => p.file !== fromFile);
    const rankUnique = ambiguous.every((p) => p.rank !== fromRank);

    if (fileUnique) return files[fromFile];
    if (rankUnique) return ranks[fromRank];
    return files[fromFile] + ranks[fromRank];
  }

  // Get algebraic notation for a move
  getMoveNotation(moveData) {
    if (moveData.castling === "king" || moveData.castling === "queen") {
      let notation = moveData.castling === "king" ? "O-O" : "O-O-O";
      if (moveData.checkmate) notation += "#";
      else if (moveData.check) notation += "+";
      else if (moveData.stalemate || moveData.draw || moveData.ruleEnding) notation += "$";
      return notation;
    }

    const files = "abcdefgh";
    const ranks = "87654321";
    let notation = "";

    if (moveData.piece.type !== "pawn") {
      const symbols = { king: "K", queen: "Q", rook: "R", bishop: "B", knight: "N", amazon: "A" };
      notation += symbols[moveData.piece.type] || "?";
      if (moveData.disambiguation) notation += moveData.disambiguation;
    }

    if (moveData.captured || moveData.hit) {
      if (moveData.piece.type === "pawn") {
        notation += files[moveData.from.file];
      }
      notation += "x";
    }

    notation += files[moveData.to.file] + ranks[moveData.to.rank];

    if (moveData.promotion) {
      // (Greedy Chess: a piece can become a pawn it captures)
      const symbols = { queen: "Q", rook: "R", bishop: "B", knight: "N", amazon: "A", pawn: "P" };
      notation += "=" + (symbols[moveData.promotion] || "?");
    }

    if (moveData.hit) notation += `-${moveData.hit}`; // Damage Chess: the damage done, "Nxd8-2"
    if (moveData.friendlyCapture) notation += "*";
    if (moveData.kingCaptureLoss) notation += "@";
    else if (moveData.checkmate || (moveData.kingCapture && !moveData.draw)) notation += "#";
    else if (moveData.check) notation += "+";
    else if (moveData.stalemate || moveData.draw || moveData.ruleEnding) notation += "$";

    return notation;
  }
}
