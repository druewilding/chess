// Chess UI - renders the board, handles piece selection and move highlights

export class ChessUI {
  constructor(boardElement, engine, options = {}) {
    this.boardEl = boardElement;
    this.engine = engine;
    this.flipped = options.flipped || false;
    this.interactive = options.interactive !== undefined ? options.interactive : true;
    this.onMove = options.onMove || null;
    this.onPromotionChoice = options.onPromotionChoice || null;

    this.selectedSquare = null;
    this.legalMoves = [];
    this.lastMove = null;
    this.pendingPromotion = null;
    this.choiceDialog = null; // the open promotion, greedy, level-up or castling dialog
    this.confirmMove = options.confirmMove !== undefined ? options.confirmMove : true;
    this.pendingMoveConfirm = null;
    this.onPendingMoveChange = options.onPendingMoveChange || null;

    // Dark Chess: hide enemy pieces unless a selected piece illuminates them
    this.dark = options.dark || false;
    this.playerColor = options.playerColor || "white";
    this.darkRevealed = false;

    // Map for image filenames
    this.pieceImagePaths = {
      white: {
        king: "assets/pieces/white/king.webp",
        queen: "assets/pieces/white/queen.webp",
        rook: "assets/pieces/white/rook.webp",
        bishop: "assets/pieces/white/bishop.webp",
        knight: "assets/pieces/white/knight.webp",
        pawn: "assets/pieces/white/pawn.webp",
        amazon: "assets/pieces/white/amazon.webp",
      },
      black: {
        king: "assets/pieces/black/king.webp",
        queen: "assets/pieces/black/queen.webp",
        rook: "assets/pieces/black/rook.webp",
        bishop: "assets/pieces/black/bishop.webp",
        knight: "assets/pieces/black/knight.webp",
        pawn: "assets/pieces/black/pawn.webp",
        amazon: "assets/pieces/black/amazon.webp",
      },
    };

    this.buildBoard();
  }

  buildBoard() {
    this.boardEl.innerHTML = "";
    this.boardEl.classList.add("chess-board");

    this.squares = [];

    for (let displayRank = 0; displayRank < 8; displayRank++) {
      const row = [];
      for (let displayFile = 0; displayFile < 8; displayFile++) {
        const rank = this.flipped ? 7 - displayRank : displayRank;
        const file = this.flipped ? 7 - displayFile : displayFile;

        const square = document.createElement("div");
        square.className = "square";
        square.classList.add((rank + file) % 2 === 0 ? "light" : "dark");
        square.dataset.rank = rank;
        square.dataset.file = file;

        // Coordinate labels
        if (displayFile === 0) {
          const rankLabel = document.createElement("span");
          rankLabel.className = "coord coord-rank";
          rankLabel.textContent = 8 - rank;
          square.appendChild(rankLabel);
        }
        if (displayRank === 7) {
          const fileLabel = document.createElement("span");
          fileLabel.className = "coord coord-file";
          fileLabel.textContent = "abcdefgh"[file];
          square.appendChild(fileLabel);
        }

        square.addEventListener("click", () => this.handleSquareClick(rank, file));

        this.boardEl.appendChild(square);
        row.push(square);
      }
      this.squares.push(row);
    }

    this.render();
  }

  setFlipped(flipped) {
    this.flipped = flipped;
    this.buildBoard();
  }

  // Returns the piece that should be visually displayed at (rank, file),
  // accounting for a pending-confirm move (shows the piece at its destination).
  getVisualPiece(rank, file) {
    if (this.pendingMoveConfirm) {
      const { fromRank, fromFile, toRank, toFile, promotion, castling, enPassant } = this.pendingMoveConfirm;

      // Damage Chess: a hit moves nothing, but damages the piece it hits
      const hit = this.engine.hitBy(this.pendingMoveConfirm);
      if (hit) {
        const piece = this.engine.getPiece(rank, file);
        return rank === toRank && file === toFile ? this.engine.pieceAfterHit(piece, hit) : piece;
      }

      if (castling) {
        // Castling is always on the back rank (fromRank === toRank)
        const rookFromFile = this.engine.initialRookFiles
          ? castling === "king"
            ? this.engine.initialRookFiles.king
            : this.engine.initialRookFiles.queen
          : castling === "king"
            ? 7
            : 0;
        const kingToFile = toFile;
        const rookToFile = castling === "king" ? 5 : 3;

        if (rank !== fromRank) return this.engine.getPiece(rank, file);
        // Check destinations first, then sources — order matters for 960 overlaps
        if (file === kingToFile) return this.engine.getPiece(fromRank, fromFile);
        if (file === rookToFile) return this.engine.getPiece(fromRank, rookFromFile);
        if (file === fromFile) return null; // king vacated
        if (file === rookFromFile) return null; // rook vacated
        return this.engine.getPiece(rank, file);
      }

      if (rank === fromRank && file === fromFile) return null;
      // En passant: hide the captured pawn (same rank as moving pawn, destination file)
      if (enPassant && rank === fromRank && file === toFile) return null;
      if (rank === toRank && file === toFile) {
        const piece = this.engine.getPiece(fromRank, fromFile);
        return (
          piece && this.engine.pieceAfterMove(piece, this.engine.pieceCapturedBy(this.pendingMoveConfirm), promotion)
        );
      }
    }
    return this.engine.getPiece(rank, file);
  }

  // While a move waits for confirmation, where the piece on a square is shown
  // (null if it's captured)
  pendingSquare(rank, file) {
    const { fromRank, fromFile, toRank, toFile, castling, enPassant } = this.pendingMoveConfirm;
    if (rank === fromRank && file === fromFile) return { rank: toRank, file: toFile };
    if (castling) {
      if (rank === fromRank && file === this.engine.getInitialRookFile(castling)) {
        return { rank, file: castling === "king" ? 5 : 3 };
      }
      return { rank, file };
    }
    if (rank === toRank && file === toFile) return null;
    if (enPassant && rank === fromRank && file === toFile) return null;
    return { rank, file };
  }

  /**
   * Guilty Chess: the chip under each guilty piece. A chip is an element of its
   * own that stays put between renders, so it can fade: in when a piece becomes
   * guilty (to full, then dimming if it's already being absolved), out when it's
   * absolved, and dim while it will be absolved at the end of its side's next
   * turn (isBeingAbsolved). A guilty piece's chip goes with it when it moves.
   * When a guilty piece is captured, its chip goes with it at once, and the
   * capturer's fades in.
   *
   * While a move waits for confirmation, the chips show what the move would do
   * (from the engine's preview, `preview.guilt`), as the board shows a check.
   * Cancelling puts them back as they were, and confirming keeps them.
   */
  updateGuiltTokens(preview = null) {
    if (!this.guiltTokens) this.guiltTokens = new Map(); // "rank,file" → { el, color, type }
    if (!this.engine.guilty && !this.guiltTokens.size && !this.guiltPreview) return;
    const squareFor = (rank, file) => this.squares[this.flipped ? 7 - rank : rank][this.flipped ? 7 - file : file];

    const fadeOut = (token) => {
      token.el.classList.remove("guilt-token--shown");
      token.el.addEventListener("transitionend", () => token.el.remove(), { once: true });
      setTimeout(() => token.el.remove(), 2000); // (no transitionend with reduced motion)
    };

    const fadeIn = (rank, file) => {
      const el = document.createElement("span");
      el.className = "guilt-token";
      squareFor(rank, file).prepend(el);
      el.getBoundingClientRect(); // start from transparent, so it fades in
      el.classList.add("guilt-token--shown");
      // A new chip shows at full before it can dim: a bishop that captures is
      // seen to be guilty, then to start absolving itself
      const dimFrom = Date.now() + parseFloat(getComputedStyle(el).transitionDuration) * 1000;
      return { el, dimFrom };
    };

    // Dimmed only while it really will be absolved
    const setDim = (token, dim) => {
      token.dim = dim;
      const wait = (token.dimFrom ?? 0) - Date.now();
      if (wait <= 0) {
        token.el.classList.toggle("guilt-token--repenting", token.dim);
      } else if (!token.dimTimer) {
        token.dimTimer = setTimeout(() => {
          token.dimTimer = null;
          token.el.classList.toggle("guilt-token--repenting", token.dim);
        }, wait);
      }
    };

    // Each previewed chip on its square (again, if the board was rebuilt)
    const placePreview = (plan) => {
      for (const { token, rank, file } of plan.places) {
        const square = squareFor(rank, file);
        if (token.el.parentElement !== square) square.prepend(token.el);
      }
    };

    // ── A move waiting for confirmation: show what it would do ──
    const pending = this.pendingMoveConfirm;
    if (pending && preview) {
      if (this.guiltPreview?.pending === pending) {
        placePreview(this.guiltPreview); // already showing it
        return;
      }
      this.restoreGuiltPreview();

      const after = new Map(preview.guilt.map((g) => [`${g.rank},${g.file}`, g]));
      const moveCount = this.engine.moveHistory.length;
      const plan = { pending, moveCount, tokens: new Map(), places: [], hidden: [], absolved: [], added: [] };

      for (const [key, token] of this.guiltTokens) {
        const [rank, file] = key.split(",").map(Number);
        const to = this.pendingSquare(rank, file);
        if (!to) {
          token.el.hidden = true; // captured
          plan.hidden.push(token);
          continue;
        }
        plan.places.push({ token, ...to });
        const toKey = `${to.rank},${to.file}`;
        const still = after.get(toKey);
        if (still?.color === token.color) {
          plan.tokens.set(toKey, { token, type: still.type });
          setDim(token, still.absolving);
        } else {
          token.el.classList.remove("guilt-token--shown"); // absolved
          plan.absolved.push(token);
        }
      }

      for (const [key, g] of after) {
        if (plan.tokens.has(key)) continue;
        const token = { ...fadeIn(g.rank, g.file), color: g.color, type: g.type };
        setDim(token, g.absolving);
        plan.tokens.set(key, { token, type: g.type });
        plan.places.push({ token, rank: g.rank, file: g.file });
        plan.added.push(token);
      }

      this.guiltPreview = plan;
      placePreview(plan);
      return;
    }

    // ── A previewed move: in flight, made, or cancelled ──
    if (this.guiltPreview) {
      const plan = this.guiltPreview;
      const made =
        this.engine.moveHistory.length === plan.moveCount + 1 &&
        this.lastMove?.from.rank === plan.pending.fromRank &&
        this.lastMove?.from.file === plan.pending.fromFile &&
        this.lastMove?.to.rank === plan.pending.toRank &&
        this.lastMove?.to.file === plan.pending.toFile;
      if (made) {
        // The chips are already where the move left them
        this.guiltPreview = null;
        for (const token of plan.hidden) token.el.remove();
        for (const token of plan.absolved) fadeOut(token);
        this.guiltTokens = new Map();
        for (const [key, { token, type }] of plan.tokens) {
          token.type = type; // (a pawn may have promoted)
          this.guiltTokens.set(key, token);
        }
      } else if (this.moveInFlight && this.engine.moveHistory.length === plan.moveCount) {
        placePreview(plan); // the piece is on its way: keep showing where it's going
        return;
      } else {
        this.restoreGuiltPreview();
      }
    }

    // Where the chips should be now
    const wanted = new Map();
    if (this.engine.guilty) {
      for (let rank = 0; rank < 8; rank++) {
        for (let file = 0; file < 8; file++) {
          const piece = this.engine.getPiece(rank, file);
          if (piece?.guilty) wanted.set(`${rank},${file}`, { rank, file, piece });
        }
      }
    }

    // The move just made: a guilty piece that made it takes its chip along, and
    // when castling, so does a guilty rook
    const move = this.lastMove;
    const journeys = new Map(); // from "rank,file" → to { rank, file }
    if (move) {
      journeys.set(`${move.from.rank},${move.from.file}`, move.to);
      if (move.castling) {
        const rookFile = this.engine.getInitialRookFile(move.castling);
        journeys.set(`${move.from.rank},${rookFile}`, {
          rank: move.from.rank,
          file: move.castling === "king" ? 5 : 3,
        });
      }
    }
    const travelling = new Map(); // to "rank,file" → { token, to }

    // Chips that no longer belong where they are
    for (const [key, token] of this.guiltTokens) {
      token.el.hidden = false;
      const want = wanted.get(key);
      if (want && want.piece.color === token.color && want.piece.type === token.type) continue;
      this.guiltTokens.delete(key);
      const [rank, file] = key.split(",").map(Number);
      const now = this.engine.getPiece(rank, file);
      const to = journeys.get(key);
      if (!want && now?.color === token.color && now.type === token.type) {
        fadeOut(token); // absolved where it stands
      } else if (to && (!now || now.color !== token.color || now.type !== token.type)) {
        // Its piece just moved (in Chess960 castling, the other piece may have landed here)
        travelling.set(`${to.rank},${to.file}`, { token, to });
      } else {
        token.el.remove(); // captured (or the position jumped, in history review)
      }
    }

    for (const [key, { rank, file, piece }] of wanted) {
      let token = this.guiltTokens.get(key);
      if (!token) {
        const trip = travelling.get(key);
        if (trip?.token.color === piece.color) {
          token = trip.token; // (a pawn may have promoted on the way)
          travelling.delete(key);
        } else {
          token = fadeIn(rank, file);
        }
        token.color = piece.color;
        token.type = piece.type;
        this.guiltTokens.set(key, token);
      }
      const square = squareFor(rank, file);
      if (token.el.parentElement !== square) square.prepend(token.el);
      setDim(token, this.engine.isBeingAbsolved(rank, file));
    }

    // A piece that moved and was absolved on arrival: its chip goes with it, then fades
    for (const { token, to } of travelling.values()) {
      const arrived = this.engine.getPiece(to.rank, to.file);
      if (arrived?.color === token.color) {
        squareFor(to.rank, to.file).prepend(token.el);
        token.el.getBoundingClientRect(); // lay it out in its new square, or it won't fade
        fadeOut(token);
      } else {
        token.el.remove();
      }
    }
  }

  // Guilty Chess: undo a move preview's chips (the move was cancelled). The
  // chips it added go, and the rest go back to how they were: the caller puts
  // them back on their squares and dims them again.
  restoreGuiltPreview() {
    const plan = this.guiltPreview;
    if (!plan) return;
    this.guiltPreview = null;
    for (const token of plan.added) {
      clearTimeout(token.dimTimer);
      token.el.remove();
    }
    for (const token of plan.hidden) token.el.hidden = false;
    for (const token of plan.absolved) token.el.classList.add("guilt-token--shown");
  }

  render() {
    // Dark Chess: pre-compute which squares are illuminated (torch mechanic)
    const isDark = this.dark && !this.darkRevealed;
    let illuminatedSquares = null;
    if (isDark) {
      illuminatedSquares = new Set();
      if (this.selectedSquare) {
        illuminatedSquares.add(`${this.selectedSquare.rank},${this.selectedSquare.file}`);
      }
      for (const m of this.legalMoves) {
        illuminatedSquares.add(`${m.rank},${m.file}`);
      }
    }

    // Pre-compute whether the pending move results in check/checkmate/stalemate
    let previewCheckKing = null; // { rank, file }
    let previewIsCheckmate = false;
    let previewIsStalemate = false;
    let previewIsDraw = false;
    let previewResult = null;
    if (this.pendingMoveConfirm) {
      const { fromRank, fromFile, toRank, toFile, promotion, castling } = this.pendingMoveConfirm;
      const result = this.engine.previewMoveResult(fromRank, fromFile, toRank, toFile, promotion || null, castling);
      previewResult = result;
      previewIsDraw = result.draw;
      if (!this.engine.risky && (result.check || result.checkmate || result.stalemate)) {
        const movingPiece = this.engine.getPiece(fromRank, fromFile);
        if (movingPiece) {
          const opponent = movingPiece.color === "white" ? "black" : "white";
          outer: for (let r = 0; r < 8; r++) {
            for (let f = 0; f < 8; f++) {
              const p = this.engine.getPiece(r, f);
              if (p && p.type === "king" && p.color === opponent) {
                previewCheckKing = { rank: r, file: f };
                break outer;
              }
            }
          }
          previewIsCheckmate = result.checkmate;
          previewIsStalemate = result.stalemate;
        }
      }
    }

    // Dim board on any draw (live game-over or pending-move preview)
    const inStalemate = (this.engine.gameOver && this.engine.result === "draw") || previewIsStalemate || previewIsDraw;
    this.boardEl.classList.toggle("board-stalemated", inStalemate);

    for (let displayRank = 0; displayRank < 8; displayRank++) {
      for (let displayFile = 0; displayFile < 8; displayFile++) {
        const rank = this.flipped ? 7 - displayRank : displayRank;
        const file = this.flipped ? 7 - displayFile : displayFile;
        const square = this.squares[displayRank][displayFile];
        const piece = this.getVisualPiece(rank, file);

        // Remove old piece, and its markers
        for (const el of square.querySelectorAll(".piece, .level-marker, .damage-marker")) el.remove();

        // Remove state classes
        square.classList.remove(
          "selected",
          "legal-move",
          "legal-capture",
          "legal-hit",
          "legal-friendly",
          "last-move",
          "in-check",
          "in-checkmate",
          "in-stalemate",
          "pending-from",
          "pending-to",
          "preview-check",
          "preview-checkmate",
          "preview-stalemate",
          "dark-shrouded",
          "dark-illuminated"
        );

        // Dark Chess: determine if this piece is hidden in darkness
        const hidePiece =
          isDark &&
          piece &&
          piece.color !== this.playerColor &&
          !(illuminatedSquares && illuminatedSquares.has(`${rank},${file}`));

        if (piece && !hidePiece) {
          const pieceEl = document.createElement("img");
          pieceEl.className = `piece piece-${piece.color}`;
          pieceEl.src = this.pieceImagePaths[piece.color][piece.type];
          pieceEl.alt = `${piece.color} ${piece.type}`;
          pieceEl.draggable = false;
          square.appendChild(pieceEl);

          // Level-Up Chess: its captures so far, so its next one can level it up
          if (piece.captures) {
            const marker = document.createElement("span");
            marker.className = "level-marker";
            marker.textContent = `★${piece.captures}`;
            square.appendChild(marker);
          }

          // Damage Chess: the hit points it has left (kings have none), in a heart
          // that drains as it's damaged
          const hitPoints = this.engine.dealsDamage ? this.engine.hitPoints(piece) : null;
          if (hitPoints) {
            const marker = document.createElement("span");
            marker.className = "damage-marker";
            marker.textContent = hitPoints;
            marker.style.setProperty("--left", hitPoints / this.engine.hitPoints({ type: piece.type }));
            square.appendChild(marker);
          }
        }

        // Dark Chess: apply darkness / illumination classes
        if (isDark) {
          const isOwnPiece = piece && piece.color === this.playerColor;
          const isIlluminated = illuminatedSquares && illuminatedSquares.has(`${rank},${file}`);
          if (!isOwnPiece && !isIlluminated) {
            square.classList.add("dark-shrouded");
          } else if (isIlluminated) {
            square.classList.add("dark-illuminated");
          }
        }

        // Highlight last move (suppress in dark mode for opponent's move squares)
        if (this.lastMove) {
          const lastMoveIsOpponent = isDark && this.lastMove.piece.color !== this.playerColor;
          if (!lastMoveIsOpponent) {
            if (
              (rank === this.lastMove.from.rank && file === this.lastMove.from.file) ||
              (rank === this.lastMove.to.rank && file === this.lastMove.to.file)
            ) {
              square.classList.add("last-move");
            }
          }
        }

        // Highlight selected square (suppressed while confirming a pending move)
        if (
          !this.pendingMoveConfirm &&
          this.selectedSquare &&
          rank === this.selectedSquare.rank &&
          file === this.selectedSquare.file
        ) {
          square.classList.add("selected");
        }

        // Highlight legal moves (suppressed while confirming a pending move)
        if (!this.pendingMoveConfirm) {
          const isLegalTarget = this.legalMoves.some((m) => m.rank === rank && m.file === file);
          if (isLegalTarget) {
            const targetPiece = this.engine.getPiece(rank, file);
            // Also check en passant
            const isEnPassant = this.legalMoves.some((m) => m.rank === rank && m.file === file && m.enPassant);
            const isCastlingTarget = this.legalMoves.some((m) => m.rank === rank && m.file === file && m.castling);
            if (isCastlingTarget) {
              square.classList.add("legal-friendly");
            } else if (this.legalMoves.some((m) => m.rank === rank && m.file === file && m.hit)) {
              square.classList.add("legal-hit");
            } else if (targetPiece || isEnPassant) {
              square.classList.add("legal-capture");
            } else {
              square.classList.add("legal-move");
            }
          }
        }

        // Highlight pending move squares
        if (this.pendingMoveConfirm) {
          if (rank === this.pendingMoveConfirm.fromRank && file === this.pendingMoveConfirm.fromFile) {
            square.classList.add("pending-from");
          }
          if (rank === this.pendingMoveConfirm.toRank && file === this.pendingMoveConfirm.toFile) {
            square.classList.add("pending-to");
          }
        }

        // Highlight king in check, checkmate, or stalemate
        // Suppress during pending move preview — any legal pending move resolves check
        // Suppress entirely in Risky Chess (no check concept)
        if (
          !this.engine.risky &&
          !this.pendingMoveConfirm &&
          piece &&
          piece.type === "king" &&
          piece.color === this.engine.turn
        ) {
          if (this.engine.gameOver && this.engine.resultReason === "checkmate") {
            square.classList.add("in-checkmate");
          } else if (this.engine.gameOver && this.engine.resultReason === "stalemate") {
            square.classList.add("in-stalemate");
          } else if (this.engine.isInCheck(this.engine.turn)) {
            square.classList.add("in-check");
          }
        }

        // Highlight opponent king that would be in check/checkmate/stalemate from pending move
        if (previewCheckKing && rank === previewCheckKing.rank && file === previewCheckKing.file) {
          if (previewIsCheckmate) square.classList.add("preview-checkmate");
          else if (previewIsStalemate) square.classList.add("preview-stalemate");
          else square.classList.add("preview-check");
        }
      }
    }

    this.updateGuiltTokens(previewResult);
  }

  handleSquareClick(rank, file) {
    if (!this.interactive || this.engine.gameOver) return;

    // If we have a pending promotion, ignore board clicks
    if (this.pendingPromotion) return;

    // If a pending move is awaiting confirmation, any board click cancels it
    if (this.pendingMoveConfirm) {
      this.pendingMoveConfirm = null;
      this.selectedSquare = null;
      this.legalMoves = [];
      if (this.onPendingMoveChange) this.onPendingMoveChange(null);
      this.render();
      return;
    }

    const piece = this.engine.getPiece(rank, file);

    // If a piece is selected and we clicked on a legal target
    if (this.selectedSquare) {
      const isLegalTarget = this.legalMoves.some((m) => m.rank === rank && m.file === file);

      if (isLegalTarget) {
        // Check if this is a promotion move, or the piece could become another (Greedy and Level-Up Chess)
        const promotionMove = this.legalMoves.find((m) => m.rank === rank && m.file === file && m.promotion);
        if (promotionMove) {
          this.showPromotionDialog(rank, file);
          return;
        }

        // Check for castling ambiguity (Chess 960: king move and castle land on same square)
        const movesToSquare = this.legalMoves.filter((m) => m.rank === rank && m.file === file);
        const castlingCandidate = movesToSquare.find((m) => m.castling);
        const regularCandidate = movesToSquare.find((m) => !m.castling);
        if (castlingCandidate && regularCandidate) {
          this.showCastlingDisambiguationDialog(rank, file, castlingCandidate, regularCandidate);
          return;
        }

        // Stage for confirmation instead of executing immediately
        if (this.confirmMove) {
          const legalMove = this.legalMoves.find((m) => m.rank === rank && m.file === file);
          this.pendingMoveConfirm = {
            fromRank: this.selectedSquare.rank,
            fromFile: this.selectedSquare.file,
            toRank: rank,
            toFile: file,
            castling: legalMove ? legalMove.castling : null,
            enPassant: legalMove ? legalMove.enPassant || false : false,
          };
          if (this.onPendingMoveChange) this.onPendingMoveChange(this.pendingMoveConfirm);
          this.render();
          return;
        }

        this.executeMove(this.selectedSquare.rank, this.selectedSquare.file, rank, file);
        return;
      }

      // Clicked on own piece - reselect
      if (piece && piece.color === this.engine.turn) {
        this.selectPiece(rank, file);
        return;
      }

      // Clicked elsewhere - deselect
      this.clearSelection();
      return;
    }

    // No piece selected - select if it's the current player's piece
    if (piece && piece.color === this.engine.turn) {
      this.selectPiece(rank, file);
    }
  }

  selectPiece(rank, file) {
    this.selectedSquare = { rank, file };
    this.legalMoves = this.engine.getLegalMoves(rank, file);
    this.render();
  }

  clearSelection() {
    this.selectedSquare = null;
    this.legalMoves = [];
    this.render();
  }

  getSquareEl(rank, file) {
    const displayRank = this.flipped ? 7 - rank : rank;
    const displayFile = this.flipped ? 7 - file : file;
    return this.squares[displayRank][displayFile];
  }

  // Animate a piece sliding from one square to another, then call onComplete.
  // With `hit` (Damage Chess), it bumps into the piece there and goes back.
  animateMove(fromRank, fromFile, toRank, toFile, pieceType, pieceColor, onComplete, hit = 0) {
    const fromEl = this.getSquareEl(fromRank, fromFile);
    const toEl = this.getSquareEl(toRank, toFile);

    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();

    // Hide the real piece at source (and destination, for remote moves where
    // the piece is already rendered at the target), with any markers. A piece that's hit stays in view
    const hidden = (hit ? [fromEl] : [fromEl, toEl]).flatMap((el) => [
      ...el.querySelectorAll(".piece, .level-marker, .damage-marker"),
    ]);
    for (const el of hidden) el.style.visibility = "hidden";

    // Create a flying piece fixed-positioned over the source square

    const flyer = document.createElement("img");
    flyer.className = `piece piece-${pieceColor}`;
    flyer.src = this.pieceImagePaths[pieceColor][pieceType];
    flyer.alt = `${pieceColor} ${pieceType}`;
    Object.assign(flyer.style, {
      position: "fixed",
      left: fromRect.left + "px",
      top: fromRect.top + "px",
      width: fromRect.width + "px",
      height: fromRect.height + "px",
      pointerEvents: "none",
      zIndex: "1000",
      margin: "0",
      padding: "0",
      transition: hit ? "none" : "left 160ms ease, top 160ms ease",
    });
    document.body.appendChild(flyer);

    // Force reflow so the starting position is painted before we transition
    flyer.getBoundingClientRect();

    const DURATION = hit ? 280 : 160; // ms
    if (hit) {
      // Stop half a square short of the piece it hits, then go back
      const dx = toRect.left - fromRect.left;
      const dy = toRect.top - fromRect.top;
      const reach = 1 - (0.5 * fromRect.width) / Math.hypot(dx, dy);
      const bump = `translate(${dx * reach}px, ${dy * reach}px)`;
      flyer.animate([{ transform: "none" }, { transform: bump }, { transform: "none" }], {
        duration: DURATION,
        easing: "ease-in-out",
      });
    } else {
      flyer.style.left = toRect.left + "px";
      flyer.style.top = toRect.top + "px";
    }

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      flyer.remove();
      for (const el of hidden) el.style.visibility = "";
      onComplete();
    };

    flyer.addEventListener("transitionend", finish, { once: true });
    setTimeout(finish, DURATION + 80); // safety fallback
  }

  executeMove(fromRank, fromFile, toRank, toFile, promotion = null, castling = undefined) {
    const piece = this.engine.getPiece(fromRank, fromFile);
    if (!piece) return;
    // Clear selection highlights and lock interaction for the duration of the animation
    this.selectedSquare = null;
    this.legalMoves = [];
    this.interactive = false;
    this.moveInFlight = true; // (Guilty Chess: a previewed move's chips stay as they were previewed)
    this.render(); // board shows piece at source, no highlights

    const hit = this.engine.hitBy({ fromRank, fromFile, toRank, toFile, castling });
    const finishMove = () => {
      const moveData = this.engine.makeMove(fromRank, fromFile, toRank, toFile, promotion, castling);
      this.moveInFlight = false;
      if (!moveData) {
        this.render();
        return;
      }

      this.lastMove = moveData;
      this.render();

      if (this.onMove) {
        this.onMove(moveData); // game.html sets ui.interactive based on whose turn it is
      }
    };
    this.animateMove(fromRank, fromFile, toRank, toFile, piece.type, piece.color, finishMove, hit);
  }

  confirmPendingMove() {
    if (!this.pendingMoveConfirm) return;
    const { fromRank, fromFile, toRank, toFile, promotion, castling } = this.pendingMoveConfirm;
    this.pendingMoveConfirm = null;
    if (this.onPendingMoveChange) this.onPendingMoveChange(null);
    this.executeMove(
      fromRank,
      fromFile,
      toRank,
      toFile,
      promotion || null,
      castling !== undefined ? castling : undefined
    );
  }

  cancelPendingMove() {
    if (!this.pendingMoveConfirm) return;
    this.pendingMoveConfirm = null;
    this.selectedSquare = null;
    this.legalMoves = [];
    this.render();
    if (this.onPendingMoveChange) this.onPendingMoveChange(null);
  }

  // Show a dialog asking what a move should be: a promotion, a greedy capture, levelling up, or castling
  // It can be cancelled with its ×, a click outside it, or Esc (handled in game.html)
  openChoiceDialog(overlay) {
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "dialog-close choice-cancel";
    cancel.textContent = "✕";
    cancel.title = "Cancel move";
    cancel.setAttribute("aria-label", "Cancel move");
    cancel.addEventListener("click", () => this.cancelChoice());
    overlay.firstElementChild.appendChild(cancel);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) this.cancelChoice();
    });

    this.choiceDialog = overlay;
    this.boardEl.parentElement.appendChild(overlay);
  }

  // Give up the move it's asking about: nothing moves, and the piece is deselected
  cancelChoice() {
    if (!this.choiceDialog) return;
    this.closeChoiceDialog();
    this.clearSelection();
  }

  // Close it without moving. Also needed whenever the position changes behind it:
  // its choices are only for the position it was opened on.
  closeChoiceDialog() {
    this.choiceDialog?.remove();
    this.choiceDialog = null;
    this.pendingPromotion = null;
  }

  showCastlingDisambiguationDialog(toRank, toFile, castlingMove, regularMove) {
    const fromRank = this.selectedSquare.rank;
    const fromFile = this.selectedSquare.file;
    const isFriendlyCapture = regularMove.friendlyCapture;

    const overlay = document.createElement("div");
    overlay.className = "promotion-overlay";

    const dialog = document.createElement("div");
    dialog.className = "promotion-dialog castling-disambiguation-dialog";

    const label = document.createElement("div");
    label.className = "castling-disambiguation-label";
    label.textContent = isFriendlyCapture ? "Capture rook or castle?" : "Move king or castle?";
    dialog.appendChild(label);

    const choices = [
      { text: isFriendlyCapture ? "Capture" : "Move king", move: regularMove },
      { text: "Castle", move: castlingMove },
    ];

    for (const { text, move } of choices) {
      const btn = document.createElement("button");
      btn.className = "promotion-choice castling-choice";
      btn.textContent = text;
      btn.addEventListener("click", () => {
        this.closeChoiceDialog();
        if (this.confirmMove) {
          this.pendingMoveConfirm = {
            fromRank,
            fromFile,
            toRank,
            toFile,
            castling: move.castling || null,
            enPassant: move.enPassant || false,
          };
          if (this.onPendingMoveChange) this.onPendingMoveChange(this.pendingMoveConfirm);
          this.render();
        } else {
          this.executeMove(fromRank, fromFile, toRank, toFile, null, move.castling || null);
        }
      });
      dialog.appendChild(btn);
    }

    overlay.appendChild(dialog);
    this.openChoiceDialog(overlay);
  }

  showPromotionDialog(toRank, toFile) {
    const fromRank = this.selectedSquare.rank;
    const fromFile = this.selectedSquare.file;
    const color = this.engine.turn;

    this.pendingPromotion = { fromRank, fromFile, toRank, toFile };

    // Create promotion overlay
    const overlay = document.createElement("div");
    overlay.className = "promotion-overlay";

    const dialog = document.createElement("div");
    dialog.className = `promotion-dialog${color === "black" ? " promotion-dialog--black" : ""}`;

    // What the piece can be after the move: the promotions, or in Greedy Chess,
    // what it is now (no promotion) or the piece it's capturing, and in Level-Up
    // Chess, what it is now or a piece of the next level
    const mover = this.engine.getPiece(fromRank, fromFile);
    const moves = this.legalMoves.filter((m) => m.rank === toRank && m.file === toFile);
    const enPassant = moves.some((m) => m.enPassant); // (a pawn can level up with it)
    const promotions = moves.map((m) => m.promotion || null);
    if (promotions.includes(null)) {
      dialog.classList.add("become-dialog");
      const label = document.createElement("div");
      label.className = "castling-disambiguation-label";
      label.textContent = this.engine.levelsUp
        ? `Stay a ${mover.type} or level up?`
        : `Stay a ${mover.type} or become a ${promotions.find(Boolean)}?`;
      dialog.appendChild(label);
    }
    for (const promotion of promotions) {
      const pieceType = promotion ?? mover.type;
      const btn = document.createElement("button");
      btn.className = "promotion-choice";
      const img = document.createElement("img");
      img.src = this.pieceImagePaths[color][pieceType];
      img.alt = `${color} ${pieceType}`;
      img.draggable = false;
      img.style.width = "100%";
      img.style.height = "100%";
      btn.appendChild(img);
      btn.addEventListener("click", () => {
        this.closeChoiceDialog();
        if (this.confirmMove) {
          this.pendingMoveConfirm = { fromRank, fromFile, toRank, toFile, promotion, enPassant };
          if (this.onPendingMoveChange) this.onPendingMoveChange(this.pendingMoveConfirm);
          this.render();
        } else {
          this.executeMove(fromRank, fromFile, toRank, toFile, promotion);
        }
      });
      dialog.appendChild(btn);
    }

    overlay.appendChild(dialog);
    this.openChoiceDialog(overlay);
  }

  // Apply a move from remote (already validated)
  applyRemoteMove(moveData) {
    this.lastMove = moveData;
    this.clearSelection();
  }

  // Set the last move highlight without clearing selection
  setLastMove(moveData) {
    this.lastMove = moveData;
  }

  updateCapturedPieces(capturedDisplayWhite, capturedDisplayBlack) {
    const typeOrder = ["pawn", "knight", "bishop", "rook", "queen", "amazon", "king"];
    // The confirm-move preview's move, if any, and what it would capture
    const pending = this.pendingMoveConfirm;
    const pendingCapture = pending ? this.engine.pieceCapturedBy(pending) : null;
    const now = this.engine.materialScores();
    const after = this.engine.materialScores(pending);

    const render = (el, pieces, previewPieceType, color, advantage, isAdvantagePreview) => {
      if (!el) return;
      el.innerHTML = "";
      el.dataset.pieceColor = color;
      const counts = {};
      for (const type of pieces) counts[type] = (counts[type] || 0) + 1;
      for (const type of typeOrder) {
        const normalCount = counts[type] || 0;
        const hasPreview = previewPieceType === type;
        if (!normalCount && !hasPreview) continue;
        const group = document.createElement("span");
        group.className = "captured-group";
        for (let i = 0; i < normalCount; i++) {
          const img = document.createElement("img");
          img.className = `captured-piece piece-${color}`;
          img.src = this.pieceImagePaths[color][type];
          img.alt = type;
          group.appendChild(img);
        }
        if (hasPreview) {
          const img = document.createElement("img");
          img.className = `captured-piece piece-${color} captured-piece--preview`;
          img.src = this.pieceImagePaths[color][type];
          img.alt = type;
          group.appendChild(img);
        }
        el.appendChild(group);
      }
      // Place advantage label as a sibling outside the captured-pieces container
      const parent = el.parentElement;
      if (parent) {
        let pts = parent.querySelector(".captured-advantage");
        if (advantage > 0) {
          if (!pts) {
            pts = document.createElement("span");
            pts.className = "captured-advantage";
            parent.appendChild(pts);
          }
          pts.textContent = `+${advantage}`;
          pts.classList.toggle("captured-advantage--preview", isAdvantagePreview);
        } else if (pts) {
          pts.remove();
        }
      }
    };

    const previewWhiteAdv = Math.max(0, after.white - after.black);
    const previewBlackAdv = Math.max(0, after.black - after.white);
    const currentWhiteAdv = Math.max(0, now.white - now.black);
    const currentBlackAdv = Math.max(0, now.black - now.white);

    // A captured piece goes in the other side's pen: the capturer's, or for a
    // capture of one's own piece (Angry Chess), the opponent's
    let whitePreviewType = null;
    let blackPreviewType = null;
    if (pendingCapture?.color === "black") whitePreviewType = pendingCapture.type;
    if (pendingCapture?.color === "white") blackPreviewType = pendingCapture.type;

    // For a pending promotion, compute adjusted capture lists so the displayed
    // piece icons match what they'll look like after confirmation.
    let whiteCaptures = this.engine.capturedPieces.white;
    let blackCaptures = this.engine.capturedPieces.black;
    if (this.pendingMoveConfirm?.promotion) {
      const { fromRank, fromFile, promotion } = this.pendingMoveConfirm;
      const movingPiece = this.engine.getPiece(fromRank, fromFile);
      if (movingPiece) {
        const promoterColor = movingPiece.color;
        const opponentColor = promoterColor === "white" ? "black" : "white";
        // Work on copies so we don't mutate engine state
        whiteCaptures = [...this.engine.capturedPieces.white];
        blackCaptures = [...this.engine.capturedPieces.black];
        const opponentCaptures = opponentColor === "white" ? whiteCaptures : blackCaptures;
        const promoterCaptures = promoterColor === "white" ? whiteCaptures : blackCaptures;
        // Opponent gains the promoting pawn (or in Greedy and Level-Up Chess, the piece that's changing)
        opponentCaptures.push(movingPiece.type);
        // Determine whether the opponent genuinely captured one of the promoter's
        // pieces of this type (uses the shared engine helper so engine and UI
        // never drift apart).
        const capturedFromPromoter = this.engine.genuineCapturedCount(promoterColor, promotion);
        if (capturedFromPromoter > 0) {
          const idx = opponentCaptures.indexOf(promotion);
          if (idx !== -1) {
            opponentCaptures.splice(idx, 1);
          } else {
            promoterCaptures.push(promotion);
          }
        } else {
          promoterCaptures.push(promotion);
        }
      }
    }

    // capturedDisplayWhite shows pieces captured BY white (i.e. black pieces)
    render(
      capturedDisplayWhite,
      whiteCaptures,
      whitePreviewType,
      "black",
      previewWhiteAdv,
      previewWhiteAdv !== currentWhiteAdv
    );
    render(
      capturedDisplayBlack,
      blackCaptures,
      blackPreviewType,
      "white",
      previewBlackAdv,
      previewBlackAdv !== currentBlackAdv
    );
  }
}
