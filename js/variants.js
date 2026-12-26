// Every variant, described once. The home page, the game page and the bot all
// read from this list, so adding a variant means: the rule in chess-engine.js,
// one entry here, and a screenshot in assets/images.
//
// Each entry's `id` is also the name of the ChessEngine flag that turns the
// variant on (e.g. `new ChessEngine({ risky: true })`).
//
// A game's variant key is the id, plus "-960" for Chess960: "risky-960".

export const VARIANTS = [
  {
    id: "iceskate",
    name: "Ice Skate Chess",
    tagline: "Sliding pieces can't stop until they hit something",
    // Who made the variant up, shown as a "by Luna" badge
    by: "Luna",
    // Light and dark versions of the variant's colour
    colour: ["#1f6fc5", "#6aaaf5"],
    rules: `Like regular chess, except sliding pieces (bishops, rooks, and queens) <strong>cannot stop early</strong>.
      They must travel as far as possible in their chosen direction, stopping only when they hit the edge of the
      board or a friendly piece, or capture an enemy piece. They <em>may</em> stop at an intermediate square to block
      check, as this is the furthest they can go in this situation.`,
    screenshot: "assets/images/ice-skate-chess.webp",
    // A 3×3 corner of a board showing one move, for the list of variants.
    // Made with the screenshots and icons by `npm run screenshots`.
    icon: "assets/images/icons/iceskate.webp",
  },
  {
    id: "angry",
    name: "Angry Chess",
    tagline: "You can capture your own pieces",
    colour: ["#c2362c", "#f07a70"],
    rules: `Like regular chess, except you can <strong>capture your own pieces</strong>! Every piece is a valid target,
      except your own king. Be careful: sacrificing your own material can open lines, but it can also backfire
      spectacularly.`,
    screenshot: "assets/images/angry-chess.webp",
    icon: "assets/images/icons/angry.webp",
  },
  {
    id: "risky",
    name: "Risky Chess",
    tagline: "No check, kings can be captured, most points wins",
    by: "Luna",
    colour: ["#b0670a", "#f0a742"],
    rules: `Like regular chess, except there is <strong>no check or checkmate</strong>. You can threaten the
      opponent's king, but they are free to ignore it, or might not even notice. You can even move your own king into
      danger! The game ends when a king is <strong>captured</strong>, but the capturer doesn't necessarily win. The
      winner is whoever has the <strong>most points</strong> from captured pieces (king = 12 pts). If the points are
      equal, the game is a draw.`,
    screenshot: "assets/images/risky-chess.webp",
    icon: "assets/images/icons/risky.webp",
  },
  {
    id: "dark",
    name: "Dark Chess",
    tagline: "Enemies stay hidden until your pieces light them up",
    colour: ["#6a43b8", "#a888ea"],
    rules: `Standard chess, but the board is <strong>shrouded in darkness</strong>. You can always see your own
      pieces, but enemy pieces are completely hidden. Tap one of your pieces to <strong>shine a torch</strong>: its
      legal moves light up, revealing any enemies lurking in the path.`,
    screenshot: "assets/images/dark-chess.webp",
    icon: "assets/images/icons/dark.webp",
  },
  {
    id: "superchess",
    name: "Superchess",
    tagline: "Promote to an Amazon: a queen and a knight in one",
    colour: ["#23824a", "#5cc98a"],
    rules: `The same as standard chess, until you get to promotion, at which point you can claim an
      <strong>Amazon</strong>, a powerful piece combining the abilities of both a queen and a knight.`,
    screenshot: "assets/images/superchess.webp",
    icon: "assets/images/icons/superchess.webp",
  },
  {
    id: "guilty",
    name: "Guilty Chess",
    tagline: "A piece that captures can't capture again until a bishop absolves it",
    // Whose idea it builds on, shown as an "inspired by" badge, linked in the rules
    inspiredBy: { name: "Bardelo Bardalini", url: "https://www.instagram.com/reels/DfyHL-VRv8s/" },
    colour: ["#a3326b", "#ee86b8"],
    rules: `Like regular chess, except a piece that makes a capture becomes <strong>guilty</strong>, marked with a
      red-and-white chip. A guilty piece can't capture anything, so it can't give check either, but it still moves as
      usual. <strong>Bishops absolve</strong> guilty pieces of either colour: moving a bishop next to them absolves them
      at once; if a guilty piece moves next to a bishop, it will be absolved if it stays next to the same bishop throughout
      its side's next turn. (Its chip dims while it waits.) A bishop that captures clears its own conscience the same way, after
      its side's next turn. A king can legally move into the path of an opposing guilty piece, but absolving the piece
      will cause a check.`,
    screenshot: "assets/images/guilty-chess.webp",
    icon: "assets/images/icons/guilty.webp",
  },
  {
    id: "greedy",
    name: "Greedy Chess",
    tagline: "A piece can become the piece it captures",
    by: "Luna",
    colour: ["#0b7a80", "#4fc7cc"],
    rules: `Like regular chess, except when a piece captures, it can <strong>become the piece it took</strong>. If your
      pawn takes a queen, you can have a queen there straight away! You choose each time: stay as you are, or be greedy.
      You can even become something worth less, if you think it'll help. Kings can capture, but they always stay kings,
      and a pawn that captures its way to the last rank promotes as usual. Watch out: if your new queen gets taken, the piece that took it can become a queen too.`,
    screenshot: "assets/images/greedy-chess.webp",
    icon: "assets/images/icons/greedy.webp",
  },
  {
    id: "levelup",
    name: "Level-Up Chess",
    tagline: "A piece that captures twice can upgrade",
    by: "Luna",
    colour: ["#4d6b0c", "#a9cf4a"],
    rules: `Like regular chess, except pieces can <strong>level up</strong> by capturing. A piece's first capture earns it
      a <strong>★1</strong> marker, and when it captures again, it can move up a level: a pawn becomes a bishop or a
      knight, then a rook, then a queen, and finally an <strong>Amazon</strong>, a queen and a knight in one. You choose
      each time: if you don't level up, the marker goes up to ★2 and so on, and you can level up on a later capture. A
      piece that levels up starts counting again from nothing. Pawns promote as usual on the last rank, and start again
      too. Kings can capture, but never level up.`,
    screenshot: "assets/images/level-up-chess.webp",
    icon: "assets/images/icons/levelup.webp",
  },
  {
    id: "damage",
    name: "Damage Chess",
    tagline: "Stronger pieces take more than one hit",
    by: "Luna",
    colour: ["#52606d", "#a3b4c4"],
    rules: `Like regular chess, except stronger pieces can survive an attack. The red heart on each piece shows its
      hit points, which are also the damage it does: a pawn has <strong>1</strong>, a knight or a bishop
      <strong>2</strong>, a rook <strong>3</strong> and a queen <strong>4</strong>. If your piece attacks one with
      more hit points than it has, it <strong>stays where it is</strong> and damages it instead of taking it.
      Otherwise, it takes it as usual. A damaged piece's heart drains, and it hits more weakly too: a queen with 1 hit
      point left only does 1 damage. Kings take anything in one go, and check and checkmate work as normal, but you
      can't get out of check by only damaging the piece that's giving it. A pawn only promotes if it gets to the last
      rank, not by damaging a piece there.`,
    screenshot: "assets/images/damage-chess.webp",
    icon: "assets/images/icons/damage.webp",
  },
  {
    id: "gladiator",
    name: "Gladiator Chess",
    tagline: "Pieces take damage, and win upgrades by capturing",
    by: "Luna",
    colour: ["#7a5230", "#cfa67e"],
    rules: `Level-Up Chess and Damage Chess in one. The red heart on each piece shows its hit points, which are also the
      damage it does: a pawn has <strong>1</strong>, a knight or a bishop <strong>2</strong>, a rook
      <strong>3</strong>, a queen <strong>4</strong> and an Amazon <strong>5</strong>. If your piece attacks one with
      more hit points than it has, it <strong>stays where it is</strong> and damages it. Otherwise, it takes it and
      earns a <strong>★</strong>. A piece that already has a ★ can <strong>level up</strong> when it takes another: a
      pawn becomes a bishop or a knight, then a rook, then a queen, and finally an Amazon, a queen and a knight in one.
      Levelling up uses up its ★s, and it <strong>keeps any damage</strong> it has taken: a queen with 1 hit point left
      becomes an Amazon with 2. Only taking a piece earns a ★, not damaging one. Kings take anything in one go, but never level up. You
      can't get out of check by only damaging the piece that's giving it, and pawns promote as usual if they get to the
      last rank.`,
    screenshot: "assets/images/gladiator-chess.webp",
    icon: "assets/images/icons/gladiator.webp",
  },
  {
    id: "pawnstorm",
    name: "Pawn Storm Chess",
    tagline: "Two rows of pawns each, and a bloodbath in between",
    colour: ["#7d6600", "#e3c63c"],
    rules: `Like regular chess, except each side starts with <strong>16 pawns</strong>: a second row in front of the
      usual one. That leaves only two empty rows between the armies, so pawns start taking each other almost at once.
      Any pawn can move <strong>two squares on its first move</strong>, from either row, if there's space. A pawn that
      steps up from the back row to the front one has had its first move, so it only goes one square at a time after
      that. En passant works from both rows, and everything else is as usual, but your other pieces are boxed in until
      the pawns make some room.`,
    screenshot: "assets/images/pawn-storm-chess.webp",
    icon: "assets/images/icons/pawnstorm.webp",
  },
];

export const CHESS960_RULES = `Also known as <strong>Fischer Random Chess</strong>. The back rank pieces are shuffled
  into one of 960 possible starting positions, so opening theory goes out the window. Castling still works: the king
  and rook end up on their usual squares, regardless of where they started.`;

/** Split a variant key like "risky-960" into its variant and whether it's Chess960. */
export function parseVariantKey(key) {
  const is960 = key.endsWith("-960");
  const id = is960 ? key.slice(0, -4) : key;
  const variant = VARIANTS.find((v) => v.id === id);
  if (!variant) throw new Error(`Unknown variant: "${key}"`);
  return { variant, is960 };
}

/** Build a variant key from an id and the Chess960 setting. */
export function variantKey(id, is960) {
  return is960 ? `${id}-960` : id;
}

/** The display name for a variant key, e.g. "Risky Chess960". */
export function variantName(key) {
  const { variant, is960 } = parseVariantKey(key);
  return is960 ? `${variant.name}960` : variant.name;
}

/** The engine options that turn on a variant: one flag per variant, only one of them true. */
export function engineFlags(id) {
  return Object.fromEntries(VARIANTS.map((v) => [v.id, v.id === id]));
}

/** The engine flags currently set on an engine. */
export function currentEngineFlags(engine) {
  return Object.fromEntries(VARIANTS.map((v) => [v.id, Boolean(engine[v.id])]));
}

/** Set an engine up for a variant key and put the pieces on their starting squares. */
export function setUpEngine(engine, key) {
  const { variant, is960 } = parseVariantKey(key);
  Object.assign(engine, engineFlags(variant.id));
  if (is960) {
    engine.setup960();
  } else {
    engine.reset();
  }
}

/** Give an element the variant's colour as `--variant`, for light and dark. */
export function applyVariantColour(element, variant) {
  const [light, dark] = variant.colour;
  element.style.setProperty("--variant", `light-dark(${light}, ${dark})`);
}

/**
 * A "by Luna" badge for a variant someone made up, an "inspired by" badge for
 * one built on someone's idea, or null. With `link`, an "inspired by" badge
 * links to the idea (not in the list of variants, where it's inside a label).
 */
export function creditBadge(variant, { link = false } = {}) {
  const credit = variant.by ? `by ${variant.by}` : variant.inspiredBy ? `inspired by ${variant.inspiredBy.name}` : null;
  if (!credit) return null;
  const linked = link && variant.inspiredBy;
  const badge = document.createElement(linked ? "a" : "span");
  badge.className = "klods-badge credit-badge";
  badge.textContent = credit;
  if (linked) {
    badge.href = variant.inspiredBy.url;
    badge.target = "_blank";
    badge.rel = "noopener";
  }
  return badge;
}

/** The variant's icon, as an element. */
export function variantIcon(variant) {
  const icon = document.createElement("img");
  icon.className = "variant-icon";
  icon.src = variant.icon;
  icon.alt = "";
  applyVariantColour(icon, variant);
  return icon;
}
