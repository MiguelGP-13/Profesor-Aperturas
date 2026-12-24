import { createGameState } from "./gameState.js";
import { buildOpeningObject, filterOpeningsByColor, normalizeOpeningColor } from "./openings.js";
import { createOpeningOnServer, fetchOpeningsFromServer } from "./storage.js";

const PIECE_UNICODE = {
  w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
};
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

const elements = {
  boardTitle: document.getElementById("rec-board-title"),
  btnColorW: document.getElementById("btn-rec-color-w"),
  btnColorB: document.getElementById("btn-rec-color-b"),
  existingLabel: document.getElementById("rec-existing-label"),
  existingSelect: document.getElementById("rec-existing-select"),
  board: document.getElementById("rec-board"),
  status: document.getElementById("rec-status"),
  btnUndo: document.getElementById("btn-rec-undo"),
  btnTruncate: document.getElementById("btn-rec-truncate"),
  btnGoEnd: document.getElementById("btn-rec-go-end"),
  btnClear: document.getElementById("btn-rec-clear"),
  btnSave: document.getElementById("btn-rec-save"),
  movesList: document.getElementById("rec-moves-list")
};

const game = createGameState();
let existingOpenings = [];
let activeColor = "w";
let selectedExistingOpening = null;
let recordedMoves = [];
let viewIndex = null;
let selectedSquare = null;

function getColorName(color = activeColor) {
  return normalizeOpeningColor(color) === "b" ? "Negras" : "Blancas";
}

function getFilteredOpenings() {
  return filterOpeningsByColor(existingOpenings, activeColor);
}

function normalizeName(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function isInspectingPastMove() {
  return viewIndex !== null && viewIndex < recordedMoves.length - 1;
}

function setStatus(text, type = "normal") {
  elements.status.textContent = text;
  elements.status.classList.remove("error", "info");
  if (type === "error" || type === "info") {
    elements.status.classList.add(type);
  }
}

function updateColorUI() {
  const isWhite = activeColor === "w";
  elements.btnColorW.classList.toggle("btn-primary", isWhite);
  elements.btnColorW.classList.toggle("btn-secondary", !isWhite);
  elements.btnColorB.classList.toggle("btn-primary", !isWhite);
  elements.btnColorB.classList.toggle("btn-secondary", isWhite);

  const colorLabel = getColorName(activeColor);
  elements.boardTitle.textContent = `Grabar / Ampliar Apertura (${colorLabel})`;
  elements.existingLabel.textContent = `Alargar apertura existente de ${colorLabel}:`;
}

function syncBoardToCurrentView() {
  const targetCount = viewIndex === null ? recordedMoves.length : viewIndex + 1;
  const sliceToShow = recordedMoves.slice(0, targetCount);
  game.loadHistory(sliceToShow);
  selectedSquare = null;
}

function updateInspectionButtons() {
  const inspecting = isInspectingPastMove();
  elements.btnTruncate.classList.toggle("hidden", !inspecting);
  elements.btnGoEnd.classList.toggle("hidden", !inspecting);
  elements.btnUndo.disabled = inspecting;
}

function renderMoves() {
  elements.movesList.innerHTML = "";
  const activeIndex = viewIndex === null ? recordedMoves.length - 1 : viewIndex;

  for (let i = 0; i < recordedMoves.length; i += 2) {
    const row = document.createElement("div");
    row.className = "move-row";

    const numSpan = document.createElement("span");
    numSpan.className = "move-num";
    numSpan.textContent = `${Math.floor(i / 2) + 1}.`;
    row.appendChild(numSpan);

    for (let offset = 0; offset < 2; offset++) {
      const idx = i + offset;
      if (idx >= recordedMoves.length) break;

      const moveBtn = document.createElement("button");
      moveBtn.type = "button";
      moveBtn.className = "btn btn-ghost move-step-btn";
      if (idx === activeIndex) {
        moveBtn.classList.add("btn-primary");
      }
      moveBtn.textContent = recordedMoves[idx];
      moveBtn.addEventListener("click", () => handleInspectMove(idx));
      row.appendChild(moveBtn);
    }

    elements.movesList.appendChild(row);
  }
}

function renderBoard() {
  const matrix = game.getBoardMatrix();
  elements.board.innerHTML = "";

  const isFlipped = activeColor === "b";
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
      if (selectedSquare === squareName) {
        btn.classList.add("selected");
      }
      if (piece) {
        btn.textContent = PIECE_UNICODE[piece.color]?.[piece.type] || "";
      }

      btn.addEventListener("click", () => handleSquareClick(squareName, piece));
      elements.board.appendChild(btn);
    }
  }
}

function refreshAll(statusText = null, statusType = "normal") {
  updateColorUI();
  syncBoardToCurrentView();
  updateInspectionButtons();
  renderBoard();
  renderMoves();

  if (statusText) {
    setStatus(statusText, statusType);
  } else if (isInspectingPastMove()) {
    setStatus(
      `Revisando jugada #${viewIndex + 1} (${recordedMoves[viewIndex]}). Pulsa "Volver al final" para seguir moviendo o "Borrar desde aquí" para cortar.`,
      "info"
    );
  } else {
    const turnLabel = game.getTurn() === "w" ? "Blancas" : "Negras";
    setStatus(
      `Bando: ${getColorName(activeColor)} · Al final (${recordedMoves.length} jugadas). Turno: ${turnLabel}.`
    );
  }
}

function handleInspectMove(idx) {
  if (idx === recordedMoves.length - 1) {
    viewIndex = null;
    refreshAll("Viendo la apertura completa hasta su última jugada.", "info");
    return;
  }

  viewIndex = idx;
  refreshAll();
}

function handleGoToEnd() {
  viewIndex = null;
  refreshAll("Has vuelto al final de la apertura. Ya puedes seguir añadiendo movimientos.", "info");
}

function handleTruncateFromHere() {
  if (!isInspectingPastMove()) return;
  recordedMoves = recordedMoves.slice(0, viewIndex + 1);
  viewIndex = null;
  refreshAll(
    `Se borraron las jugadas posteriores. Quedan ${recordedMoves.length} jugadas; puedes continuar desde aquí.`,
    "info"
  );
}

function handleSquareClick(squareName, piece) {
  if (isInspectingPastMove()) {
    setStatus(
      "Estás revisando una jugada anterior. Pulsa 'Volver al final' para seguir moviendo.",
      "info"
    );
    return;
  }

  const turn = game.getTurn();

  if (!selectedSquare) {
    if (piece && piece.color === turn) {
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

  if (piece && piece.color === turn) {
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

  recordedMoves.push(moved.san);
  viewIndex = null;
  refreshAll(
    `Registrado: ${moved.san}. Siguiente turno: ${game.getTurn() === "w" ? "Blancas" : "Negras"}.`
  );
}

function handleUndo() {
  if (isInspectingPastMove()) {
    setStatus("Vuelve al final antes de revertir movimientos.", "info");
    return;
  }

  if (recordedMoves.length === 0) {
    setStatus("No hay movimientos para revertir.", "info");
    return;
  }

  const removed = recordedMoves.pop();
  viewIndex = null;
  refreshAll(
    `Revertido ${removed}. Turno actual: ${game.getTurn() === "w" ? "Blancas" : "Negras"}.`,
    "info"
  );
}

function handleClear() {
  selectedExistingOpening = null;
  elements.existingSelect.value = "";
  recordedMoves = [];
  viewIndex = null;
  refreshAll(
    `Tablero limpio para una nueva apertura de ${getColorName(activeColor).toLowerCase()}. Empiezan las blancas.`,
    "info"
  );
}

function handleExistingSelectChange() {
  const chosenId = elements.existingSelect.value;
  if (!chosenId) {
    selectedExistingOpening = null;
    recordedMoves = [];
    viewIndex = null;
    refreshAll(
      `Nueva apertura de ${getColorName(activeColor).toLowerCase()} desde cero. Empiezan las blancas.`,
      "info"
    );
    return;
  }

  const found = getFilteredOpenings().find((op) => op.id === chosenId);
  if (!found) return;

  selectedExistingOpening = found;
  recordedMoves = [...found.moves];
  viewIndex = null;
  refreshAll(
    `Cargada "${found.nombre}" (${recordedMoves.length} jugadas). Puedes revisar jugadas o alargarla al final.`,
    "info"
  );
}

function handleSelectColor(newColor) {
  const normalized = normalizeOpeningColor(newColor);
  if (activeColor === normalized) return;

  activeColor = normalized;

  if (selectedExistingOpening && normalizeOpeningColor(selectedExistingOpening.color) !== activeColor) {
    selectedExistingOpening = null;
    recordedMoves = [];
    viewIndex = null;
  }

  const validSelectedId =
    selectedExistingOpening && normalizeOpeningColor(selectedExistingOpening.color) === activeColor
      ? selectedExistingOpening.id
      : "";

  populateExistingSelect(validSelectedId);
  refreshAll(
    `Bando cambiado a ${getColorName(activeColor)}. Solo se muestran aperturas de ${getColorName(activeColor).toLowerCase()}.`,
    "info"
  );
}

async function handleSave() {
  const defaultName =
    selectedExistingOpening && normalizeOpeningColor(selectedExistingOpening.color) === activeColor
      ? selectedExistingOpening.nombre
      : "";
  const nombre = window.prompt(
    `¿Cómo quieres llamar a esta apertura de ${getColorName(activeColor).toLowerCase()}?`,
    defaultName
  );
  if (nombre === null) return;

  const isSameAsExisting =
    selectedExistingOpening &&
    normalizeOpeningColor(selectedExistingOpening.color) === activeColor &&
    normalizeName(nombre) === normalizeName(selectedExistingOpening.nombre);

  const targetId = isSameAsExisting ? selectedExistingOpening.id : null;
  const built = buildOpeningObject(nombre, recordedMoves, targetId, activeColor);
  if (!built.valid) {
    setStatus(built.error, "error");
    return;
  }

  try {
    const payload = isSameAsExisting
      ? { ...built.opening, activa: selectedExistingOpening.activa, overwrite: true }
      : { ...built.opening, overwrite: false };

    const saved = await createOpeningOnServer(payload);

    const idx = existingOpenings.findIndex((op) => op.id === saved.id);
    if (idx >= 0) {
      existingOpenings[idx] = saved;
    } else {
      existingOpenings.push(saved);
    }

    activeColor = normalizeOpeningColor(saved.color);
    selectedExistingOpening = saved;
    populateExistingSelect(saved.id);

    refreshAll(
      `Guardada "${saved.nombre}" (${getColorName(activeColor)}) en openings/${saved.id}.json.`,
      "info"
    );
  } catch (err) {
    setStatus(err.message || "Error al guardar la apertura.", "error");
  }
}

function populateExistingSelect(selectId = "") {
  const filtered = getFilteredOpenings();
  elements.existingSelect.innerHTML = '<option value="">-- Nueva apertura desde cero --</option>';

  for (const op of filtered) {
    const opt = document.createElement("option");
    opt.value = op.id;
    opt.textContent = `${op.nombre} (${op.moves.length} jugadas)`;
    elements.existingSelect.appendChild(opt);
  }

  const existsInFiltered = filtered.some((op) => op.id === selectId);
  elements.existingSelect.value = existsInFiltered ? selectId : "";
}

async function loadExistingOpenings() {
  try {
    existingOpenings = await fetchOpeningsFromServer();
    populateExistingSelect();
  } catch {
    // Si no está disponible el servidor, sigue funcionando para grabar nuevas líneas
  }
}

elements.btnColorW.addEventListener("click", () => handleSelectColor("w"));
elements.btnColorB.addEventListener("click", () => handleSelectColor("b"));
elements.btnUndo.addEventListener("click", handleUndo);
elements.btnTruncate.addEventListener("click", handleTruncateFromHere);
elements.btnGoEnd.addEventListener("click", handleGoToEnd);
elements.btnClear.addEventListener("click", handleClear);
elements.btnSave.addEventListener("click", handleSave);
elements.existingSelect.addEventListener("change", handleExistingSelectChange);

loadExistingOpenings();
refreshAll();