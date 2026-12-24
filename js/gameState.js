export function createGameState() {
  const ChessCtor = window.Chess;
  if (!ChessCtor) {
    throw new Error("No se encontró la librería global Chess. Revisa ./vendor/chess.min.js.");
  }

  let chess = new ChessCtor();

  function reset() {
    chess = new ChessCtor();
  }

  function loadHistory(historySan = []) {
    reset();
    for (const san of historySan) {
      const result = chess.move(san, { sloppy: true });
      if (!result) {
        reset();
        return false;
      }
    }
    return true;
  }

  function getTurn() {
    return chess.turn(); // 'w' o 'b'
  }

  function getHistorySan() {
    return chess.history();
  }

  function getBoardMatrix() {
    return chess.board(); // matriz 8x8 con { type, color } o null
  }

  function getLegalMovesFrom(square) {
    return chess.moves({ square, verbose: true });
  }

  function tryMove(moveInput) {
    // moveInput puede ser string SAN ("e4") o { from: "e2", to: "e4", promotion: "q" }
    const moveObj = chess.move(moveInput, { sloppy: true });
    return moveObj || null;
  }

  function undoLastMove() {
    return chess.undo() || null;
  }

  function sanToSquares(san) {
    const legalMoves = chess.moves({ verbose: true });
    const match = legalMoves.find((m) => m.san === san);
    return match ? { from: match.from, to: match.to, san: match.san } : null;
  }

  return {
    reset,
    loadHistory,
    getTurn,
    getHistorySan,
    getBoardMatrix,
    getLegalMovesFrom,
    tryMove,
    undoLastMove,
    sanToSquares
  };
}