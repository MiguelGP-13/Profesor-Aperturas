# Entrenador de Aperturas de Ajedrez

Aplicación local-first para practicar aperturas de ajedrez con soporte para **Blancas** y **Negras**, grabación/ampliación de repertorio y gestión de aperturas activas o borrado desde un modal de configuración.

Para lanzar la app se debe ejecutar:
```sh
python .\server.py
```
Despues abrir http://localhost:8080

## Estructura principal del proyecto

* `index.html`: tablero principal, selector de bando (**Blancas / Negras**), acceso a **Guardar Opening**, botón de **Configuración** (modal), historial de jugadas y botón **Reiniciar**.
* `recorder.html`: vista para grabar o ampliar aperturas por bando (**Blancas / Negras**), girar el tablero según el color elegido, inspeccionar jugadas pasadas, cortar desde un punto o volver al final.
* `styles.css`: estilos del tablero, casillas, piezas, historial y modal de configuración (`.modal-backdrop`, `.modal-card`, `.config-openings-list`).
* `js/app.js`: lógica del entrenamiento, validación de jugadas contra el repertorio activo del bando, respuesta automática del rival, reversión de jugadas fuera de repertorio y gestión del modal de configuración.
* `js/recorderView.js`: lógica de grabación, filtrado de aperturas existentes por bando, giro de tablero e inspección/truncado de movimientos.
* `js/gameState.js`: encapsula el estado de la partida (`chess.js`), historial SAN, matriz del tablero y carga de historial.
* `js/openings.js`: normalización de color (`"w"` / `"b"`), filtrado por bando y compatibilidad con el historial, sugerencias de pista y elección de respuesta automática.
* `js/storage.js`: persistencia en `localStorage` y comunicación con el servidor local (`GET`, `POST`, `PATCH`, `DELETE`, importar/exportar JSON).

## Flujo de entrenamiento y validación (`js/app.js`)

1. El jugador selecciona **Blancas** (`"w"`) o **Negras** (`"b"`); el tablero se orienta según el bando elegido y, si juega con negras y hay apertura activa, el rival puede realizar su jugada inicial.
2. Al pulsar una pieza y una casilla destino:
   * Si la jugada es ilegal en ajedrez, se limpia la selección y se informa sin perder el turno.
   * Si es legal, se comprueba si sigue habiendo aperturas activas compatibles del bando del jugador.
   * Si **no** encaja con ninguna apertura activa del bando, se restaura el historial anterior (`game.loadHistory(previousHistory)`), se limpia la selección y se avisa para que el jugador pueda intentarlo de nuevo sin reiniciar.
   * Si **sí** encaja, se guarda el historial y, si le toca al rival y hay continuación en el repertorio compatible, responde automáticamente.

## Configuración y repertorio

* En el modal de **Configuración** se puede activar/desactivar cada apertura, borrarla con confirmación, e importar o exportar el repertorio en JSON.
* En **Guardar Opening** el selector de **Blancas / Negras** filtra las aperturas existentes de ese bando y orienta el tablero en consecuencia.
