export function slugifyOpeningId(nombre) {
  const clean = String(nombre || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return clean || `apertura-${Date.now()}`;
}

export function normalizeOpeningColor(color) {
  const raw = String(color || "w").trim().toLowerCase();
  if (raw === "b" || raw === "black" || raw === "negra" || raw === "negras") {
    return "b";
  }
  return "w";
}

export function validateOpeningsData(data) {
  if (!Array.isArray(data) || data.length === 0) {
    return { valid: false, error: "El JSON debe contener un array no vacio de aperturas." };
  }

  const normalized = [];

  for (let i = 0; i < data.length; i++) {
    const item = data[i];
    if (!item || typeof item !== "object") {
      return { valid: false, error: `La apertura en posicion ${i} no es un objeto valido.` };
    }

    const nombre = typeof item.nombre === "string" ? item.nombre.trim() : "";
    const moves = Array.isArray(item.moves)
      ? item.moves.map((m) => (typeof m === "string" ? m.trim() : "")).filter(Boolean)
      : [];

    if (!nombre) {
      return { valid: false, error: `La apertura en posicion ${i} no tiene un 'nombre' valido.` };
    }

    if (moves.length < 2) {
      return {
        valid: false,
        error: `La apertura "${nombre}" debe incluir movimientos de ambos lados (al menos 2 jugadas).`
      };
    }

    const activa = typeof item.activa === "boolean" ? item.activa : true;
    const color = normalizeOpeningColor(item.color);
    const id =
      typeof item.id === "string" && item.id.trim()
        ? slugifyOpeningId(item.id.trim())
        : slugifyOpeningId(nombre);

    normalized.push({
      id,
      nombre,
      activa,
      color,
      moves
    });
  }

  return { valid: true, openings: normalized };
}

export function buildOpeningObject(nombre, moves, id = null, color = "w") {
  const cleanName = String(nombre || "").trim();
  const cleanMoves = Array.isArray(moves)
    ? moves.map((m) => String(m || "").trim()).filter(Boolean)
    : [];

  if (!cleanName) {
    return { valid: false, error: "Debes indicar un nombre para la apertura." };
  }

  if (cleanMoves.length < 2) {
    return {
      valid: false,
      error: "Registra al menos 2 movimientos (blancas y negras) antes de guardar."
    };
  }

  const finalId = id ? slugifyOpeningId(id) : slugifyOpeningId(cleanName);

  return {
    valid: true,
    opening: {
      id: finalId,
      nombre: cleanName,
      activa: true,
      color: normalizeOpeningColor(color),
      moves: cleanMoves
    }
  };
}

export function getActiveOpenings(openings) {
  return openings.filter((op) => op.activa !== false);
}

export function filterOpeningsByColor(openings, color) {
  const targetColor = normalizeOpeningColor(color);
  return openings.filter((op) => normalizeOpeningColor(op.color) === targetColor);
}

export function getCompatibleOpenings(openings, historySan, color = null) {
  const activeOpenings = getActiveOpenings(openings);
  const filtered = color ? filterOpeningsByColor(activeOpenings, color) : activeOpenings;

  return filtered.filter((opening) => {
    if (historySan.length > opening.moves.length) {
      return false;
    }
    for (let i = 0; i < historySan.length; i++) {
      if (opening.moves[i] !== historySan[i]) {
        return false;
      }
    }
    return true;
  });
}

export function pickRandomNextMove(compatibleOpenings, historySan) {
  const nextIndex = historySan.length;
  const candidates = compatibleOpenings
    .map((op) => op.moves[nextIndex])
    .filter((move) => typeof move === "string" && move.length > 0);

  if (candidates.length === 0) {
    return null;
  }

  const randomIndex = Math.floor(Math.random() * candidates.length);
  return candidates[randomIndex];
}

export function pickRandomBlackReply(compatibleOpenings, historySan) {
  return pickRandomNextMove(compatibleOpenings, historySan);
}

export function getSuggestedMoves(compatibleOpenings, historySan) {
  const nextIndex = historySan.length;
  const suggestions = new Set();

  for (const opening of compatibleOpenings) {
    const move = opening.moves[nextIndex];
    if (typeof move === "string" && move.length > 0) {
      suggestions.add(move);
    }
  }

  return Array.from(suggestions);
}

export function getSuggestedWhiteMoves(compatibleOpenings, historySan) {
  return getSuggestedMoves(compatibleOpenings, historySan);
}