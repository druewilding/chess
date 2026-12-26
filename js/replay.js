// Sharing finished games. The whole game goes in the link, so anyone can watch it
// without the database, and bot games (which only live in one browser) can be
// shared too:
//
//   game#replay:<variant key>:<back rank>:<moves>:<ending>
//
// - variant key: as in js/variants.js, e.g. "guilty" or "risky-960"
// - back rank: white's back rank for Chess960, e.g. "RKNBBQNR", or "-"
// - moves: each move's from and to squares, then a promotion (Q, R, B, N, A,
//   or in Greedy and Level-Up Chess, the piece any piece became, which in Greedy
//   Chess can be a pawn, P) or castling (k or q, for the king's or queen's side), e.g. "e2e4e7e5e1g1ke7e8Q".
//   Neither is a file letter, so the moves need nothing between them
// - ending: how the game ended, if it wasn't a move: "white-resigned",
//   "black-resigned" or "draw-agreed", or "-"
//
// Castling is marked, rather than worked out from the squares, because in Angry
// Chess960 a king moving onto its own rook can be castling or a friendly capture.
//
// Those links are long, so "Share game" saves the game in Firebase too, under a
// short code made from it, and shares that instead: game#watch:<code>. The
// long link is the fallback when Firebase can't be reached, and past games use
// it, so they work offline.

import { engineFlags, parseVariantKey, setUpEngine } from "./variants.js";

export const REPLAY_PREFIX = "replay:";
export const WATCH_PREFIX = "watch:";

const FILES = "abcdefgh";
const RANKS = "87654321"; // rank 0 on the board is the 8th rank
const PIECE_LETTERS = { king: "K", queen: "Q", rook: "R", bishop: "B", knight: "N" };
const PROMOTION_LETTERS = { queen: "Q", rook: "R", bishop: "B", knight: "N", amazon: "A", pawn: "P" };
const CASTLING_LETTERS = { king: "k", queen: "q" };
const MOVE_PATTERN = /([a-h][1-8])([a-h][1-8])([QRBNAPkq]?)/y;

class BrokenLinkError extends Error {
  constructor(detail) {
    super("This link to a game doesn't work");
    this.detail = detail;
  }
}

function squareName({ rank, file }) {
  return FILES[file] + RANKS[rank];
}

function square(name) {
  return { rank: RANKS.indexOf(name[1]), file: FILES.indexOf(name[0]) };
}

function invert(letters) {
  return Object.fromEntries(Object.entries(letters).map(([name, letter]) => [letter, name]));
}

/** The part of a link after "#replay:" for a finished game, from its live engine. */
export function encodeReplay(engine, variant) {
  const { is960 } = parseVariantKey(variant);
  const backRank = is960 ? engine.startingBoard[7].map((piece) => PIECE_LETTERS[piece.type]).join("") : "-";

  const moves = engine.moveHistory
    .map((move) => {
      const suffix = move.castling
        ? CASTLING_LETTERS[move.castling]
        : move.promotion
          ? PROMOTION_LETTERS[move.promotion]
          : "";
      return squareName(move.from) + squareName(move.to) + suffix;
    })
    .join("");

  // Endings that weren't a move: replaying the moves can't find these
  let ending = "-";
  if (engine.resultReason === "resignation") {
    ending = `${engine.result === "white" ? "black" : "white"}-resigned`;
  } else if (engine.resultReason === "agreement") {
    ending = "draw-agreed";
  }

  return [variant, backRank, moves, ending].join(":");
}

/** A Chess960 starting board from white's back rank, e.g. "RKNBBQNR". */
function board960(backRank) {
  const pieces = [...backRank].map((letter) => invert(PIECE_LETTERS)[letter]);
  const kingFile = pieces.indexOf("king");
  const rookFiles = [pieces.indexOf("rook"), pieces.lastIndexOf("rook")];
  const valid =
    pieces.length === 8 &&
    pieces.toSorted().join() === "bishop,bishop,king,knight,knight,queen,rook,rook" &&
    rookFiles[0] < kingFile &&
    kingFile < rookFiles[1];
  if (!valid) throw new BrokenLinkError(`Not a Chess960 back rank: "${backRank}"`);

  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let file = 0; file < 8; file++) {
    board[0][file] = { type: pieces[file], color: "black" };
    board[1][file] = { type: "pawn", color: "black" };
    board[6][file] = { type: "pawn", color: "white" };
    board[7][file] = { type: pieces[file], color: "white" };
  }
  return { board, kingFile, rookFiles };
}

/**
 * Play a shared game onto `engine`, from the part of its link after "#replay:",
 * and return its variant key. Throws if the link is broken or the game isn't over.
 */
export function decodeReplay(engine, text) {
  const parts = text.split(":");
  if (parts.length !== 4) throw new BrokenLinkError(`Expected 4 parts, found ${parts.length}`);
  const [variant, backRank, moves, ending] = parts;

  let is960;
  try {
    ({ is960 } = parseVariantKey(variant));
  } catch (err) {
    throw new BrokenLinkError(err.message);
  }

  if (is960) {
    const { board, kingFile, rookFiles } = board960(backRank);
    engine.setVariantFlags(engineFlags(parseVariantKey(variant).variant.id));
    engine.reset(board);
    engine.initialKingFile = kingFile;
    engine.initialRookFiles = { queen: rookFiles[0], king: rookFiles[1] };
  } else {
    if (backRank !== "-") throw new BrokenLinkError("A back rank for a game that isn't Chess960");
    setUpEngine(engine, variant);
  }

  MOVE_PATTERN.lastIndex = 0;
  while (MOVE_PATTERN.lastIndex < moves.length) {
    const at = MOVE_PATTERN.lastIndex;
    const match = MOVE_PATTERN.exec(moves);
    if (!match) throw new BrokenLinkError(`Can't read the moves from "${moves.slice(at)}"`);
    const [, fromName, toName, suffix] = match;
    const from = square(fromName);
    const to = square(toName);
    const castling = invert(CASTLING_LETTERS)[suffix] ?? null;
    const promotion = invert(PROMOTION_LETTERS)[suffix] ?? null;
    const piece = engine.getPiece(from.rank, from.file);
    // makeMove quietly plays a queen for a promotion with no piece named
    // (Damage Chess: a pawn that only damages a piece there stays put, so it doesn't promote)
    const hit = engine.hitBy({ fromRank: from.rank, fromFile: from.file, toRank: to.rank, toFile: to.file, castling });
    if (piece?.type === "pawn" && (to.rank === 0 || to.rank === 7) && !promotion && !hit) {
      throw new BrokenLinkError(`No promotion for ${fromName}${toName}`);
    }
    if (engine.gameOver || !engine.makeMove(from.rank, from.file, to.rank, to.file, promotion, castling)) {
      throw new BrokenLinkError(`Move ${engine.moveHistory.length + 1}, ${match[0]}, can't be played`);
    }
  }

  if (ending !== "-") {
    if (engine.gameOver) throw new BrokenLinkError(`The game was already over before "${ending}"`);
    const resigned = ending.match(/^(white|black)-resigned$/);
    if (resigned) {
      engine.result = resigned[1] === "white" ? "black" : "white";
      engine.resultReason = "resignation";
    } else if (ending === "draw-agreed") {
      engine.result = "draw";
      engine.resultReason = "agreement";
    } else {
      throw new BrokenLinkError(`Unknown ending: "${ending}"`);
    }
    engine.gameOver = true;
  }

  if (!engine.gameOver) throw new BrokenLinkError("The game isn't over");
  return variant;
}

/** A link to watch a finished game, on the game page at `pageUrl`. */
export function replayLink(engine, variant, pageUrl) {
  return `${pageUrl.replace(/#.*$/, "")}#${REPLAY_PREFIX}${encodeReplay(engine, variant)}`;
}

// The letters of game codes, which leave out ones that look alike (i, l, o, 0, 1)
const CODE_LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

/** Whether text could be a replay's code, so a broken link isn't looked up (or read as a path). */
export function isReplayCode(text) {
  return /^[a-hjkmnp-z2-9]{8}$/.test(text);
}

/**
 * The short code a game is saved under in Firebase (replays/<code>), from the
 * part of its link after "#replay:". It comes from a SHA-256 of the game, so
 * the same game always gets the same code: sharing it again, or both players
 * sharing it, gives the same link.
 */
export async function replayCode(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...digest.slice(0, 8)].map((byte) => CODE_LETTERS[byte % CODE_LETTERS.length]).join("");
}
