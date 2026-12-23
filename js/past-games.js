// Your past games: the last few finished games played in this browser, listed on
// past-games.html. Each one keeps its replay (see js/replay.js), so it can be
// watched again and shared without the database, bot games included.
//
// They're saved in local storage under one key, as { games, removed, seen }:
// - games: the newest MAX_PAST_GAMES, newest first
// - removed: the ids of games removed from the list, so they don't come back
// - seen: the ids past-games.html has looked up and needn't again (finished,
//   but too old to keep, or gone), as it looks for games it hasn't saved yet

import { encodeReplay } from "./replay.js";

const STORAGE_KEY = "chess-past-games";
export const MAX_PAST_GAMES = 10;
// Enough to remember every game you might remove or have played, without
// growing for ever
const MAX_REMOVED = 100;
const MAX_SEEN = 200;

function read(storage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    return {
      games: Array.isArray(saved?.games) ? saved.games : [],
      removed: Array.isArray(saved?.removed) ? saved.removed : [],
      seen: Array.isArray(saved?.seen) ? saved.seen : [],
    };
  } catch {
    return { games: [], removed: [], seen: [] };
  }
}

function write(storage, saved) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage is full or blocked: the game just isn't kept
  }
}

/**
 * A past game, from the engine holding its finished game. `id` is the game's
 * code, or "bot-<code>" for a bot game; `against` is "bot" or "friend".
 */
export function pastGame(engine, { id, variant, colour, against, endedAt }) {
  return {
    id,
    variant,
    colour,
    against,
    result: engine.result,
    resultReason: engine.resultReason,
    // 0 if it's not known (some old bot games), which sorts it last
    endedAt: Number.isFinite(endedAt) ? endedAt : 0,
    replay: encodeReplay(engine, variant),
  };
}

/** Your past games, newest first. */
export function pastGames(storage = localStorage) {
  return read(storage).games;
}

/** Whether a game is in the list, was removed from it, or was looked up already. */
export function knowsPastGame(id, storage = localStorage) {
  const { games, removed, seen } = read(storage);
  return removed.includes(id) || seen.includes(id) || games.some((game) => game.id === id);
}

/** Remember that a game was looked up and needn't be again: finished, or gone. */
export function sawPastGame(id, storage = localStorage) {
  const saved = read(storage);
  if (saved.seen.includes(id)) return;
  saved.seen = [id, ...saved.seen].slice(0, MAX_SEEN);
  write(storage, saved);
}

/**
 * Keep a finished game, unless it's already kept or you removed it. Only the
 * newest MAX_PAST_GAMES are kept, so an older one may not stay.
 */
export function rememberPastGame(game, storage = localStorage) {
  const saved = read(storage);
  if (saved.removed.includes(game.id) || saved.games.some(({ id }) => id === game.id)) return;
  saved.games = [...saved.games, game].sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0)).slice(0, MAX_PAST_GAMES);
  write(storage, saved);
}

/** Take a game off the list, for good. */
export function forgetPastGame(id, storage = localStorage) {
  const saved = read(storage);
  saved.games = saved.games.filter((game) => game.id !== id);
  saved.removed = [id, ...saved.removed.filter((removed) => removed !== id)].slice(0, MAX_REMOVED);
  write(storage, saved);
}

/** How it went for you: "won", "lost" or "drew", and in words, e.g. "Won by checkmate". */
export function describeResult({ result, resultReason, colour }) {
  const outcome = result === "draw" ? "drew" : result === colour ? "won" : "lost";
  let reason = resultReason ?? "";
  // Risky Chess's reasons are the winner's: "king captured — 3 points ahead"
  if (outcome === "lost")
    reason = reason.replace("points ahead", "points behind").replace("point ahead", "point behind");
  const words = { won: "Won", lost: "Lost", drew: "Draw" }[outcome];
  return { outcome, text: reason ? `${words} by ${reason}` : words };
}
