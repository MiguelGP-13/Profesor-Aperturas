import { validateOpeningsData, normalizeOpeningColor } from "./openings.js";
import {
  deleteOpeningOnServer,
  exportOpeningsToJsonFile,
  fetchOpeningsFromServer,
  loadOpeningsFromStorage,
  readJsonFile,
  saveOpeningsToStorage,
  updateOpeningActiveOnServer
} from "./storage.js";

const elements = {
  list: document.getElementById("config-openings-list"),
  status: document.getElementById("config-status"),
  btnExport: document.getElementById("btn-export-json"),
  fileInput: document.getElementById("import-json-input")
};

let openings = [];

function setStatus(text, type = "normal") {
  elements.status.textContent = text;
  elements.status.classList.remove("error", "info");
  if (type === "error" || type === "info") {
    elements.status.classList.add(type);
  }
}

function getColorLabel(color) {
  return normalizeOpeningColor(color) === "b" ? "Negras" : "Blancas";
}

function renderOpeningsList() {
  elements.list.innerHTML = "";

  if (!openings.length) {
    elements.list.innerHTML = '<li class="muted-text">No hay aperturas cargadas.</li>';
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
    meta.textContent = `${getColorLabel(opening.color)} Â· ${opening.moves.length} jugadas: ${opening.moves.join(" ")}`;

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
    elements.list.appendChild(li);
  }
}

async function handleToggleOpening(openingId, isActive) {
  const target = openings.find((op) => op.id === openingId);
  if (!target) return;

  target.activa = isActive;
  saveOpeningsToStorage(openings);

  try {
    await updateOpeningActiveOnServer(openingId, isActive);
    setStatus(
      `"${target.nombre}" ${isActive ? "activada" : "desactivada"} y guardada en openings/.`,
      "info"
    );
  } catch {
    setStatus(
      `"${target.nombre}" ${isActive ? "activada" : "desactivada"} en el navegador (servidor no disponible).`,
      "info"
    );
  }
}

async function handleDeleteOpening(opening) {
  const confirmed = window.confirm(
    `Â¿Seguro que quieres borrar la apertura "${opening.nombre}" (${getColorLabel(opening.color)})? Esta acciÃ³n eliminarÃ¡ su archivo en openings/.`
  );
  if (!confirmed) return;

  try {
    await deleteOpeningOnServer(opening.id);
    openings = openings.filter((op) => op.id !== opening.id);
    saveOpeningsToStorage(openings);
    renderOpeningsList();
    setStatus(`Apertura "${opening.nombre}" eliminada.`, "info");
  } catch (err) {
    setStatus(err.message || "No se pudo borrar la apertura.", "error");
  }
}

function handleExport() {
  exportOpeningsToJsonFile(openings);
  setStatus("Repertorio exportado a JSON.", "info");
}

async function handleImport(event) {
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
      setStatus(validation.error, "error");
      return;
    }

    openings = validation.openings;
    saveOpeningsToStorage(openings);
    renderOpeningsList();
    setStatus(`Importadas ${openings.length} aperturas correctamente.`, "info");
  } catch (err) {
    setStatus(err.message, "error");
  } finally {
    event.target.value = "";
  }
}

async function initConfig() {
  try {
    const serverOpenings = await fetchOpeningsFromServer();
    if (serverOpenings.length > 0) {
      openings = serverOpenings;
      saveOpeningsToStorage(openings);
      renderOpeningsList();
      setStatus(`Cargadas ${openings.length} aperturas desde openings/.`);
      return;
    }
  } catch {
    // Fallback a localStorage si no hay servidor
  }

  const localOpenings = loadOpeningsFromStorage();
  if (Array.isArray(localOpenings) && localOpenings.length > 0) {
    openings = localOpenings;
    renderOpeningsList();
    setStatus("Cargadas aperturas desde el almacenamiento local del navegador.", "info");
  } else {
    renderOpeningsList();
    setStatus("No hay aperturas disponibles todavÃ­a.", "error");
  }
}

elements.btnExport.addEventListener("click", handleExport);
elements.fileInput.addEventListener("change", handleImport);

initConfig();