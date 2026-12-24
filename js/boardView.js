const PIECE_UNICODE = {
  w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
};

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

export function createBoardView(elements, handlers) {
  let selectedSquare = null;
  let highlightedSquares = new Set();

  function indexToSquare(row, col) {
    return `${FILES[col]}${8 - row}`;
  }

  function clearSelection() {
    selectedSquare = null;
  }

  function setHighlightedSquares(squares = []) {
    highlightedSquares = new Set(squares);
  }

  function renderBoard(boardMatrix) {
    elements.board.innerHTML = "";

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const squareName = indexToSquare(row, col);
        const piece = boardMatrix[row][col];
        const isLight = (row + col) % 2 === 0;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `square ${isLight ? "light" : "dark"}`;
        btn.dataset.square = squareName;
        btn.setAttribute("aria-label", squareName);

        if (selectedSquare === squareName) {
          btn.classList.add("selected");
        }
        if (highlightedSquares.has(squareName)) {
          btn.classList.add("hint");
        }

        if (piece) {
          btn.textContent = PIECE_UNICODE[piece.color]?.[piece.type] || "";
        }

        btn.addEventListener("click", () => handleSquareClick(squareName, piece));
        elements.board.appendChild(btn);
      }
    }
  }

  function handleSquareClick(squareName, piece) {
    if (!selectedSquare) {
      if (piece && piece.color === "w") {
        selectedSquare = squareName;
        handlers.onSelectionChange?.(selectedSquare);
      }
      return;
    }

    if (selectedSquare === squareName) {
      selectedSquare = null;
      handlers.onSelectionChange?.(null);
      return;
    }

    // Si clica otra pieza blanca propia, cambia la selección
    if (piece && piece.color === "w") {
      selectedSquare = squareName;
      handlers.onSelectionChange?.(selectedSquare);
      return;
    }

    const from = selectedSquare;
    const to = squareName;
    selectedSquare = null;
    handlers.onMoveAttempt?.({ from, to, promotion: "q" });
  }

  function setStatus(message, type = "normal") {
    elements.statusMessage.textContent = message;
    elements.statusMessage.classList.remove("error", "info");
    if (type === "error" || type === "info") {
      elements.statusMessage.classList.add(type);
    }
  }

  function setHintText(text) {
    if (!text) {
      elements.hintBox.textContent = "";
      elements.hintBox.classList.add("hidden");
      return;
    }
    elements.hintBox.textContent = text;
    elements.hintBox.classList.remove("hidden");
  }

  function renderHistory(historySan) {
    elements.movesList.innerHTML = "";
    for (let i = 0; i < historySan.length; i += 2) {
      const moveNum = Math.floor(i / 2) + 1;
      const whiteMove = historySan[i] || "";
      const blackMove = historySan[i + 1] || "";
      const li = document.createElement("li");
      li.textContent = `${moveNum}. ${whiteMove}${blackMove ? `  ${blackMove}` : ""}`;
      elements.movesList.appendChild(li);
    }
  }

  function renderCompatibleOpenings(compatibleOpenings) {
    elements.compatibleCount.textContent = `${compatibleOpenings.length} aperturas activas`;
    elements.compatibleList.innerHTML = "";

    if (compatibleOpenings.length === 0) {
      const li = document.createElement("li");
      li.textContent = "Ninguna apertura compatible";
      elements.compatibleList.appendChild(li);
      return;
    }

    for (const op of compatibleOpenings) {
      const li = document.createElement("li");
      li.textContent = op.nombre;
      elements.compatibleList.appendChild(li);
    }
  }

  return {
    renderBoard,
    clearSelection,
    setHighlightedSquares,
    setStatus,
    setHintText,
    renderHistory,
    renderCompatibleOpenings
  };
}