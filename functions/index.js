const { onValueWritten } = require("firebase-functions/v2/database");
const { initializeApp } = require("firebase-admin/app");
const { getMessaging } = require("firebase-admin/messaging");
const { getDatabase } = require("firebase-admin/database");

initializeApp();

// Fires whenever a move is made (lastMoveAt is written by sendGameState()).
// Looks up whose turn it now is, finds their FCM token, and sends a push.
exports.notifyPlayerTurn = onValueWritten(
  {
    ref: "games/{gameId}/lastMoveAt",
    // Must match the region your Realtime Database is in.
    region: "europe-west1",
    instance: "ice-skate-chess-default-rtdb",
  },
  async (event) => {
    // Ignore deletions
    if (!event.data.after.exists()) return;

    const gameId = event.params.gameId;
    const db = getDatabase();
    const gameSnap = await db.ref(`games/${gameId}`).get();
    const game = gameSnap.val();

    if (!game?.state) return;

    const notifTitle = game.variantName ?? oldVariantName(game.variant ?? "iceskate");

    if (game.state.gameOver) {
      // Game is over — notify both players with a win/loss/draw message.
      const result = game.state.result; // 'white', 'black', or 'draw'
      const resultReason = game.state.resultReason || "";
      const reasonLabel = resultReason ? ` by ${resultReason}` : "";

      const sends = [];
      for (const color of ["white", "black"]) {
        const token = game.players?.[color]?.fcmToken;
        const gameUrl = game.players?.[color]?.gameUrl || "";
        if (!token) continue;

        let body;
        if (result === "draw") {
          body = `Draw${reasonLabel}`;
        } else if (result === color) {
          body = `You won${reasonLabel}!`;
        } else {
          body = `You lost${reasonLabel}`;
        }

        sends.push(
          getMessaging()
            .send({
              token,
              data: {
                title: notifTitle,
                body,
                url: gameUrl,
                tag: "game-over",
              },
              webpush: {
                headers: { Urgency: "high" },
              },
            })
            .catch((err) => console.error(`Failed to send game-over notification to ${color}:`, err.message))
        );
      }
      await Promise.all(sends);
      return;
    }

    const currentTurn = game.state.turn; // 'white' or 'black'
    const token = game.players?.[currentTurn]?.fcmToken;
    const gameUrl = game.players?.[currentTurn]?.gameUrl || "";

    if (!token) return;

    try {
      await getMessaging().send({
        token,
        // Send as data-only so our sw.js push handler displays the notification
        // (avoids the browser auto-displaying it with no click URL).
        data: {
          title: notifTitle,
          body: "It's your turn!",
          url: gameUrl,
        },
        webpush: {
          headers: { Urgency: "high" },
        },
      });
    } catch (err) {
      // Log but don't throw — a bad/expired token shouldn't crash the function.
      console.error("Failed to send push notification:", err.message);
    }
  }
);

// The display name for games made before they saved their own (variantName).
function oldVariantName(variant) {
  const is960 = variant.endsWith("960");
  const names = {
    iceskate: "Ice Skate Chess",
    angry: "Angry Chess",
    risky: "Risky Chess",
    dark: "Dark Chess",
    superchess: "Superchess",
  };
  const name = Object.entries(names).find(([id]) => variant.startsWith(id))?.[1] ?? "Chess";
  return is960 ? `${name}960` : name;
}
