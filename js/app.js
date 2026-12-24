import { createGameState } from "./gameState.js";
import {
  getCompatibleOpenings,
  getSuggestedMoves,
  normalizeOpeningColor,
  pickRandomNextMove,
  validateOpeningsData
} from "./openings.js";
import {
  deleteOpeningOnServer,
  exportOpeningsToJsonFile,
  fetchOpeningsFromServer,
  loadGameHistoryFromStorage,
  loadOpeningsFromStorage,
  loadPlayerColorFromStorage,
  readJsonFile,
  saveGameHistoryToStorage,
  saveOpeningsToStorage,
  savePlayerColorToStorage,
  updateOpeningActiveOnServer
} from "./storage.js";

const PIECE_UNICODE = {
  w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
};
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

const elements = {
  boardTitle: document.getElementById("board-title"),
  btnColorW: document.getElementById("btn-color-w"),
  btnColorB: document.getElementById("btn-color-b"),
  btnOpenConfig: document.getElementById("btn-open-config"),
  btnCloseConfig: document.getElementById("btn-close-config"),
  configModal: document.getElementById("config-modal"),
  configStatus: document.getElementById("config-status"),
  configOpeningsList: document.getElementById("config-openings-list"),
  btnExportJson: document.getElementById("btn-export-json"),
  importJsonInput: document.getElementById("import-json-input"),
  board: document.getElementById("board"),
  statusMessage: document.getElementById("status-message"),
  hintBox: document.getElementById("hint-box"),
  btnHint: document.getElementById("btn-hint"),
  btnReset: document.getElementById("btn-reset"),
  activeCountBadge: document.getElementById("active-count-badge"),
  movesList: document.getElementById("moves-list")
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

function setConfigStatus(text, type = "normal") {
  elements.configStatus.textContent = text;
  elements.configStatus.classList.remove("error", "info");
  if (type === "error" || type === "info") {
    elements.configStatus.classList.add(type);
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

function updateActiveBadge(compatible = getCompatibleForPlayer()) {
  const colorOpeningsCount = openings.filter(
    (op) => op.activa !== false && normalizeOpeningColor(op.color) === playerColor
  ).length;
  elements.activeCountBadge.textContent =
    `${getColorName(playerColor)}: ${compatible.length} compatibles / ${colorOpeningsCount} activas`;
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

function renderConfigList() {
  elements.configOpeningsList.innerHTML = "";

  if (!openings.length) {
    elements.configOpeningsList.innerHTML = '<li class="muted-text">No hay aperturas cargadas.</li>';
    return;
  }

  for (const opening of openings) {
    const li = document.createElement("li");
    li.className = "config-opening-item";

    const label = document.createElement("label");
    label.className = "toggle-row";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = opening.activa !== false;
    checkbox.addEventListener("change", () => handleToggleOpening(opening.id, checkbox.checked));

    const info = document.createElement("span");
    info.className = "toggle-info";

    const title = document.createElement("strong");
    title.textContent = opening.nombre;

    const meta = document.createElement("small");
    const colorLabel = getColorName(normalizeOpeningColor(opening.color));
    meta.textContent = `${colorLabel} · ${opening.moves.length} jugadas`;

    info.appendChild(title);
    info.appendChild(meta);

    label.appendChild(checkbox);
    label.appendChild(info);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-danger";
    deleteBtn.textContent = "Borrar";
    deleteBtn.addEventListener("click", () => handleDeleteOpening(opening));

    li.appendChild(label);
    li.appendChild(deleteBtn);
    elements.configOpeningsList.appendChild(li);
  }
}

function openConfigModal() {
  renderConfigList();
  setConfigStatus(`Total de aperturas: ${openings.length}.`, "info");
  elements.configModal.classList.remove("hidden");
}

function closeConfigModal() {
  elements.configModal.classList.add("hidden");
  updateActiveBadge();
}

async function handleToggleOpening(openingId, isActive) {
  const target = openings.find((op) => op.id === openingId);
  if (!target) return;

  target.activa = isActive;
  saveOpeningsToStorage(openings);
  updateActiveBadge();

  try {
    await updateOpeningActiveOnServer(openingId, isActive);
    setConfigStatus(
      `"${target.nombre}" ${isActive ? "activada" : "desactivada"} y guardada en openings/.`,
      "info"
    );
  } catch {
    setConfigStatus(
      `"${target.nombre}" ${isActive ? "activada" : "desactivada"} en el navegador.`,
      "info"
    );
  }
}

async function handleDeleteOpening(opening) {
  const confirmed = window.confirm(
    `¿Seguro que quieres borrar "${opening.nombre}" (${getColorName(normalizeOpeningColor(opening.color))})?`
  );
  if (!confirmed) return;

  try {
    await deleteOpeningOnServer(opening.id);
    openings = openings.filter((op) => op.id !== opening.id);
    saveOpeningsToStorage(openings);
    renderConfigList();
    updateActiveBadge();
    setConfigStatus(`Apertura "${opening.nombre}" borrada.`, "info");
  } catch (err) {
    setConfigStatus(err.message || "No se pudo borrar la apertura.", "error");
  }
}

function handleExportJson() {
  exportOpeningsToJsonFile(openings);
  setConfigStatus("Repertorio exportado a JSON.", "info");
}

async function handleImportJson(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const parsed = await readJsonFile(file);
    const listToValidate = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.openings)
        ? parsed.openings
        : null;

    const validation = validateOpeningsData(listToValidate);
    if (!validation.valid) {
      setConfigStatus(validation.error, "error");
      return;
    }

    openings = validation.openings;
    saveOpeningsToStorage(openings);
    renderConfigList();
    updateActiveBadge();
    setConfigStatus(`Importadas ${openings.length} aperturas.`, "info");
  } catch (err) {
    setConfigStatus(err.message, "error");
  } finally {
    event.target.value = "";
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
  updateActiveBadge();

  if (opponentMove) {
    setStatus(
      `Jugaste ${moved.san}. Respuesta de ${getColorName(getOpponentColor()).toLowerCase()}: ${opponentMove}. Tu turno (${getColorName(playerColor)}).`,
      "info"
    );
  } else {
    setStatus(
      `Jugaste ${moved.san}. No hay más respuestas registradas en este punto para tu repertorio de ${getColorName(playerColor).toLowerCase()}.`,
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
    setStatus(`No hay sugerencias disponibles para ${getColorName(playerColor)} en esta posición.`, "info");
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
  updateActiveBadge();

  if (customStatus) {
    setStatus(customStatus, "info");
  } else if (playerColor === "b") {
    if (autoMove) {
      setStatus(`Juegas con Negras. Las blancas abrieron con ${autoMove}. Tu turno.`, "info");
    } else {
      setStatus("Juegas con Negras. No hay aperturas activas de negras para abrir automáticamente.", "info");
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
    // Fallback a localStorage si no está corriendo el servidor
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
    updateActiveBadge([]);
    setStatus("No hay aperturas cargadas. Ve a Guardar Opening o Configuración.", "error");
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
      updateActiveBadge();
      setStatus(`Partida restaurada (${getColorName(playerColor)}). Continúa jugando.`, "info");
      return;
    }
  }

  startNewSession();
}

elements.btnColorW.addEventListener("click", () => handleSelectColor("w"));
elements.btnColorB.addEventListener("click", () => handleSelectColor("b"));
elements.btnOpenConfig.addEventListener("click", openConfigModal);
elements.btnCloseConfig.addEventListener("click", closeConfigModal);
elements.configModal.addEventListener("click", (event) => {
  if (event.target === elements.configModal) closeConfigModal();
});
elements.btnExportJson.addEventListener("click", handleExportJson);
elements.importJsonInput.addEventListener("change", handleImportJson);
elements.btnHint.addEventListener("click", handleHint);
elements.btnReset.addEventListener("click", () => startNewSession("Partida reiniciada."));

initApp();