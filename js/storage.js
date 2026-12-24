const STORAGE_KEYS = {
  OPENINGS: "chess_trainer_openings_v1",
  HISTORY: "chess_trainer_history_v1",
  PLAYER_COLOR: "chess_trainer_player_color_v1"
};

const API_BASE = "/api/openings";

export function saveOpeningsToStorage(openings) {
  localStorage.setItem(STORAGE_KEYS.OPENINGS, JSON.stringify(openings));
}

export function loadOpeningsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.OPENINGS);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveGameHistoryToStorage(historySan) {
  localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(historySan));
}

export function loadGameHistoryFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePlayerColorToStorage(color) {
  localStorage.setItem(STORAGE_KEYS.PLAYER_COLOR, color === "b" ? "b" : "w");
}

export function loadPlayerColorFromStorage() {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.PLAYER_COLOR);
    return val === "b" ? "b" : "w";
  } catch {
    return "w";
  }
}

export async function fetchOpeningsFromServer() {
  const response = await fetch(API_BASE, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Error al leer aperturas del servidor (${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data.openings) ? data.openings : [];
}

export async function createOpeningOnServer(openingPayload) {
  const response = await fetch(API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(openingPayload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al guardar apertura (${response.status}).`);
  }
  return data.opening;
}

export async function updateOpeningActiveOnServer(openingId, activa) {
  const response = await fetch(`${API_BASE}/${encodeURIComponent(openingId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activa })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al actualizar apertura (${response.status}).`);
  }
  return data.opening;
}

export async function deleteOpeningOnServer(openingId) {
  const response = await fetch(`${API_BASE}/${encodeURIComponent(openingId)}`, {
    method: "DELETE"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al borrar apertura (${response.status}).`);
  }
  return data;
}

export function exportOpeningsToJsonFile(openings, filename = "aperturas-repertorio.json") {
  const blob = new Blob([JSON.stringify(openings, null, 2)], {
    type: "application/json;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function readJsonFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("No se selecciono ningun archivo."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        resolve(parsed);
      } catch {
        reject(new Error("El archivo seleccionado no contiene JSON valido."));
      }
    };
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsText(file, "utf-8");
  });
}