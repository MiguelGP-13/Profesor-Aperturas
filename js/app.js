import { createGameState } from "./gameState.js";
import {
  getCompatibleOpenings,
  getSuggestedMoves,
  normalizeOpeningColor,
  pickRandomNextMove,
  validateOpeningsData
} from "./openings.js";
import {
  fetchOpeningsFromServer,
  loadGameHistoryFromStorage,
  loadOpeningsFromStorage,
  loadPlayerColorFromStorage,
  saveGameHistoryToStorage,
  saveOpeningsToStorage,
  savePlayerColorToStorage
} from "./storage.js";

const PIECE_UNICODE = {
  w: { k: "â™”", q: "â™•", r: "â™–", b: "â™—", n: "â™˜", p: "â™™" },
  b: { k: "â™š", q: "â™›", r: "â™œ", b: "â™", n: "â™ž", p: "â™Ÿ" }
};
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

const elements = {
  boardTitle: document.getElementById("board-title"),
  btnColorW: document.getElementById("btn-color-w"),
  btnColorB: document.getElementById("btn-color-b"),
  board: document.getElementById("board"),
  statusMessage: document.getElementById("status-message"),
  hintBox: document.getElementById("hint-box"),
  btnHint: document.getElementById("btn-hint"),
  btnReset: document.getElementById("btn-reset"),
  activeCountBadge: document.getElementById("active-count-badge"),
  movesList: document.getElementById("moves-list"),
  compatibleList: document.getElementById("compatible-list")
};

const game = createGameState();
let openings = [];
let playerColor = loadPlayerColorFromStorage();
let selectedSquare = null;
let hintSquares = new Set();

function getOpponentColor() {
  return playerColor === "w" ? "b" : "w";
}

function getColorName(color) {
  return color === "b" ? "Negras" : "Blancas";
}

function setStatus(text, type = "normal") {
  elements.statusMessage.textContent = text;
  elements.statusMessage.classList.remove("error", "info");
  if (type === "error" || type === "info") {
    elements.statusMessage.classList.add(type);
  }
}

function clearHint() {
  hintSquares = new Set();
  elements.hintBox.classList.add("hidden");
  elements.hintBox.textContent = "";
}

function updateColorControls() {
  const isWhite = playerColor === "w";
  elements.btnColorW.classList.toggle("btn-primary", isWhite);
  elements.btnColorW.classList.toggle("btn-secondary", !isWhite);
  elements.btnColorB.classList.toggle("btn-primary", !isWhite);
  elements.btnColorB.classList.toggle("btn-secondary", isWhite);
  elements.boardTitle.textContent = `Entrenar con ${getColorName(playerColor)}`;
}

function getCompatibleForPlayer(historySan = game.getHistorySan()) {
  return getCompatibleOpenings(openings, historySan, playerColor);
}

function renderBoard() {
  const matrix = game.getBoardMatrix();
  elements.board.innerHTML = "";

  const isFlipped = playerColor === "b";
  const rows = isFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  for (const row of rows) {
    const cols = isFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    for (const col of cols) {
      const squareName = `${FILES[col]}${8 - row}`;
      const piece = matrix[row][col];
      const isLight = (row + col) % 2 === 0;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `square ${isLight ? "light" : "dark"}`;
      btn.setAttribute("aria-label", squareName);

      if (selectedSquare === squareName) {
        btn.classList.add("selected");
      }
      if (hintSquares.has(squareName)) {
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

function renderMovesHistory() {
  const history = game.getHistorySan();
  elements.movesList.innerHTML = "";

  for (let i = 0; i < history.length; i += 2) {
    const li = document.createElement("li");
    const moveNum = Math.floor(i / 2) + 1;
    const whiteMove = history[i] || "";
    const blackMove = history[i + 1] || "";
    li.textContent = blackMove ? `${moveNum}. ${whiteMove}  ${blackMove}` : `${moveNum}. ${whiteMove}`;
    elements.movesList.appendChild(li);
  }
}

function renderCompatibleOpenings(compatible) {
  elements.compatibleList.innerHTML = "";
  const colorOpeningsCount = openings.filter(
    (op) => op.activa !== false && normalizeOpeningColor(op.color) === playerColor
  ).length;

  elements.activeCountBadge.textContent =
    `${getColorName(playerColor)}: ${compatible.length} compatibles / ${colorOpeningsCount} activas`;

  if (!compatible.length) {
    const li = document.createElement("li");
    li.className = "muted-text";
    li.textContent = `No hay aperturas activas de ${getColorName(playerColor).toLowerCase()} compatibles con esta posiciÃ³n.`;
    elements.compatibleList.appendChild(li);
    return;
  }

  for (const op of compatible) {
    const li = document.createElement("li");
    li.textContent = `${op.nombre} (${op.moves.join(" ")})`;
    elements.compatibleList.appendChild(li);
  }
}

function maybePlayOpponentMove() {
  const turn = game.getTurn();
  const opponent = getOpponentColor();
  if (turn !== opponent) return null;

  const compatible = getCompatibleForPlayer();
  if (!compatible.length) return null;

  const nextMove = pickRandomNextMove(compatible, game.getHistorySan());
  if (!nextMove) return null;

  const moved = game.tryMove(nextMove);
  if (!moved) return null;

  saveGameHistoryToStorage(game.getHistorySan());
  return moved.san;
}

function handleSquareClick(squareName, piece) {
  const turn = game.getTurn();
  if (turn !== playerColor) {
    setStatus(`Ahora le toca a ${getColorName(turn)}.`, "info");
    return;
  }

  const compatibleBefore = getCompatibleForPlayer();
  if (!compatibleBefore.length) {
    setStatus(
      `Ya no quedan aperturas activas de ${getColorName(playerColor).toLowerCase()} compatibles. Pulsa Reiniciar.`,
      "info"
    );
    return;
  }

  if (!selectedSquare) {
    if (piece && piece.color === playerColor) {
      selectedSquare = squareName;
      renderBoard();
    }
    return;
  }

  if (selectedSquare === squareName) {
    selectedSquare = null;
    renderBoard();
    return;
  }

  if (piece && piece.color === playerColor) {
    selectedSquare = squareName;
    renderBoard();
    return;
  }

  const from = selectedSquare;
  selectedSquare = null;
  const moved = game.tryMove({ from, to: squareName, promotion: "q" });

  if (!moved) {
    renderBoard();
    setStatus("Movimiento ilegal en ajedrez.", "error");
    return;
  }

  clearHint();
  const historyAfterPlayer = game.getHistorySan();
  const stillCompatible = getCompatibleForPlayer(historyAfterPlayer);

  if (!stillCompatible.length) {
    game.undo();
    renderBoard();
    setStatus(
      `La jugada ${moved.san} no encaja con tus aperturas activas de ${getColorName(playerColor).toLowerCase()}.`,
      "error"
    );
    return;
  }

  saveGameHistoryToStorage(historyAfterPlayer);
  const opponentMove = maybePlayOpponentMove();

  renderBoard();
  renderMovesHistory();
  renderCompatibleOpenings(getCompatibleForPlayer());

  if (opponentMove) {
    setStatus(
      `Jugaste ${moved.san}. Respuesta de ${getColorName(getOpponentColor()).toLowerCase()}: ${opponentMove}. Tu turno (${getColorName(playerColor)}).`,
      "info"
    );
  } else {
    setStatus(
      `Jugaste ${moved.san}. No hay mÃ¡s respuestas registradas en este punto para tu repertorio de ${getColorName(playerColor).toLowerCase()}.`,
      "info"
    );
  }
}

function handleHint() {
  const turn = game.getTurn();
  if (turn !== playerColor) {
    setStatus(`Espera el turno de ${getColorName(playerColor)} para pedir pista.`, "info");
    return;
  }

  const compatible = getCompatibleForPlayer();
  const suggestions = getSuggestedMoves(compatible, game.getHistorySan());

  if (!suggestions.length) {
    setStatus(`No hay sugerencias disponibles para ${getColorName(playerColor)} en esta posiciÃ³n.`, "info");
    return;
  }

  hintSquares = new Set();
  for (const san of suggestions) {
    const parsed = game.getMoveSquares(san);
    if (parsed?.from) hintSquares.add(parsed.from);
    if (parsed?.to) hintSquares.add(parsed.to);
  }

  elements.hintBox.textContent = `Sugerencias (${getColorName(playerColor)}): ${suggestions.join(", ")}`;
  elements.hintBox.classList.remove("hidden");
  renderBoard();
}

function startNewSession(customStatus = null) {
  game.reset();
  selectedSquare = null;
  clearHint();
  saveGameHistoryToStorage([]);

  const autoMove = maybePlayOpponentMove();
  renderBoard();
  renderMovesHistory();
  renderCompatibleOpenings(getCompatibleForPlayer());

  if (customStatus) {
    setStatus(customStatus, "info");
  } else if (playerColor === "b") {
    if (autoMove) {
      setStatus(`Juegas con Negras. Las blancas abrieron con ${autoMove}. Tu turno.`, "info");
    } else {
      setStatus("Juegas con Negras. No hay aperturas activas de negras para abrir automÃ¡ticamente.", "info");
    }
  } else {
    setStatus("Juegas con Blancas. Realiza tu primera jugada.");
  }
}

function handleSelectColor(newColor) {
  const normalized = normalizeOpeningColor(newColor);
  if (playerColor === normalized) return;
  playerColor = normalized;
  savePlayerColorToStorage(playerColor);
  updateColorControls();
  startNewSession(`Cambiado a ${getColorName(playerColor)}. Nueva partida iniciada.`);
}

async function initApp() {
  updateColorControls();

  try {
    const serverOpenings = await fetchOpeningsFromServer();
    const validation = validateOpeningsData(serverOpenings);
    if (validation.valid) {
      openings = validation.openings;
      saveOpeningsToStorage(openings);
    }
  } catch {
    // Fallback a localStorage si no estÃ¡ corriendo el servidor
  }

  if (!openings.length) {
    const stored = loadOpeningsFromStorage();
    const validation = validateOpeningsData(stored);
    if (validation.valid) {
      openings = validation.openings;
    }
  }

  if (!openings.length) {
    renderBoard();
    renderCompatibleOpenings([]);
    setStatus("No hay aperturas cargadas. Ve a Guardar Opening o ConfiguraciÃ³n.", "error");
    return;
  }

  const savedHistory = loadGameHistoryFromStorage();
  if (savedHistory.length > 0 && game.loadHistory(savedHistory)) {
    const compatible = getCompatibleForPlayer();
    if (compatible.length > 0) {
      if (game.getTurn() === getOpponentColor()) {
        maybePlayOpponentMove();
      }
      renderBoard();
      renderMovesHistory();
      renderCompatibleOpenings(getCompatibleForPlayer());
      setStatus(`Partida restaurada (${getColorName(playerColor)}). ContinÃºa jugando.`, "info");
      return;
    }
  }

  startNewSession();
}

elements.btnColorW.addEventListener("click", () => handleSelectColor("w"));
elements.btnColorB.addEventListener("click", () => handleSelectColor("b"));
elements.btnHint.addEventListener("click", handleHint);
elements.btnReset.addEventListener("click", () => startNewSession("Partida reiniciada."));

initApp();