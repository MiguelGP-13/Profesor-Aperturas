import { createGameState } from "./gameState.js";
import { buildOpeningObject, normalizeOpeningColor } from "./openings.js";
import { createOpeningOnServer, fetchOpeningsFromServer } from "./storage.js";

const PIECE_UNICODE = {
  w: { k: "â™”", q: "â™•", r: "â™–", b: "â™—", n: "â™˜", p: "â™™" },
  b: { k: "â™š", q: "â™›", r: "â™œ", b: "â™", n: "â™ž", p: "â™Ÿ" }
};
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

const elements = {
  existingSelect: document.getElementById("rec-existing-select"),
  colorSelect: document.getElementById("rec-color-select"),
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
let selectedExistingOpening = null;
let recordedMoves = [];
let viewIndex = null;
let selectedSquare = null;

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

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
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
  syncBoardToCurrentView();
  updateInspectionButtons();
  renderBoard();
  renderMoves();

  if (statusText) {
    setStatus(statusText, statusType);
  } else if (isInspectingPastMove()) {
    setStatus(
      `Revisando jugada #${viewIndex + 1} (${recordedMoves[viewIndex]}). Pulsa "Volver al final" para seguir moviendo o "Borrar desde aquÃ­" para cortar.`,
      "info"
    );
  } else {
    const turnLabel = game.getTurn() === "w" ? "Blancas" : "Negras";
    setStatus(`Al final de la secuencia (${recordedMoves.length} jugadas). Turno: ${turnLabel}.`);
  }
}

function handleInspectMove(idx) {
  if (idx === recordedMoves.length - 1) {
    viewIndex = null;
    refreshAll("Viendo la apertura completa hasta su Ãºltima jugada.", "info");
    return;
  }

  viewIndex = idx;
  refreshAll();
}

function handleGoToEnd() {
  viewIndex = null;
  refreshAll("Has vuelto al final de la apertura. Ya puedes seguir aÃ±adiendo movimientos.", "info");
}

function handleTruncateFromHere() {
  if (!isInspectingPastMove()) return;
  recordedMoves = recordedMoves.slice(0, viewIndex + 1);
  viewIndex = null;
  refreshAll(
    `Se borraron las jugadas posteriores. Quedan ${recordedMoves.length} jugadas; puedes continuar desde aquÃ­.`,
    "info"
  );
}

function handleSquareClick(squareName, piece) {
  if (isInspectingPastMove()) {
    setStatus(
      "EstÃ¡s revisando una jugada anterior. Pulsa 'Volver al final' para seguir moviendo.",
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
  elements.colorSelect.value = "w";
  recordedMoves = [];
  viewIndex = null;
  refreshAll("Tablero limpio para una nueva apertura. Empiezan las blancas.", "info");
}

function handleExistingSelectChange() {
  const chosenId = elements.existingSelect.value;
  if (!chosenId) {
    selectedExistingOpening = null;
    elements.colorSelect.value = "w";
    recordedMoves = [];
    viewIndex = null;
    refreshAll("Nueva apertura desde cero. Empiezan las blancas.", "info");
    return;
  }

  const found = existingOpenings.find((op) => op.id === chosenId);
  if (!found) return;

  selectedExistingOpening = found;
  elements.colorSelect.value = normalizeOpeningColor(found.color);
  recordedMoves = [...found.moves];
  viewIndex = null;
  refreshAll(
    `Cargada "${found.nombre}" (${recordedMoves.length} jugadas). Puedes revisar jugadas o alargarla al final.`,
    "info"
  );
}

async function handleSave() {
  const defaultName = selectedExistingOpening ? selectedExistingOpening.nombre : "";
  const nombre = window.prompt("Â¿CÃ³mo quieres llamar a esta apertura?", defaultName);
  if (nombre === null) return;

  const chosenColor = normalizeOpeningColor(elements.colorSelect.value);
  const isSameAsExisting =
    selectedExistingOpening &&
    normalizeName(nombre) === normalizeName(selectedExistingOpening.nombre);

  const targetId = isSameAsExisting ? selectedExistingOpening.id : null;
  const built = buildOpeningObject(nombre, recordedMoves, targetId, chosenColor);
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
    populateExistingSelect(saved.id);
    selectedExistingOpening = saved;
    elements.colorSelect.value = normalizeOpeningColor(saved.color);

    setStatus(`Guardada "${saved.nombre}" en openings/${saved.id}.json.`, "info");
  } catch (err) {
    setStatus(err.message || "Error al guardar la apertura.", "error");
  }
}

function populateExistingSelect(selectId = "") {
  elements.existingSelect.innerHTML = '<option value="">-- Nueva apertura desde cero --</option>';
  for (const op of existingOpenings) {
    const opt = document.createElement("option");
    opt.value = op.id;
    const colorTag = normalizeOpeningColor(op.color) === "b" ? "Negras" : "Blancas";
    opt.textContent = `${op.nombre} [${colorTag}] (${op.moves.length} jugadas)`;
    elements.existingSelect.appendChild(opt);
  }
  elements.existingSelect.value = selectId;
}

async function loadExistingOpenings() {
  try {
    existingOpenings = await fetchOpeningsFromServer();
    populateExistingSelect();
  } catch {
    // Si no estÃ¡ disponible el servidor, sigue funcionando para grabar nuevas lÃ­neas
  }
}

elements.btnUndo.addEventListener("click", handleUndo);
elements.btnTruncate.addEventListener("click", handleTruncateFromHere);
elements.btnGoEnd.addEventListener("click", handleGoToEnd);
elements.btnClear.addEventListener("click", handleClear);
elements.btnSave.addEventListener("click", handleSave);
elements.existingSelect.addEventListener("change", handleExistingSelectChange);

loadExistingOpenings();
refreshAll();