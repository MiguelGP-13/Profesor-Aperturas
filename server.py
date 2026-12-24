import json
import re
import unicodedata
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
OPENINGS_DIR = BASE_DIR / "openings"
OPENINGS_DIR.mkdir(parents=True, exist_ok=True)


def slugify(text: str) -> str:
    normalized = unicodedata.normalize("NFD", str(text or ""))
    without_accents = "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")
    clean = re.sub(r"[^a-z0-9]+", "-", without_accents.lower()).strip("-")
    return clean or "apertura"


def normalize_color(value: object) -> str:
    raw = str(value or "w").strip().lower()
    if raw in ("b", "black", "negra", "negras"):
        return "b"
    return "w"


def safe_json_path(opening_id: str) -> Path:
    clean_id = slugify(opening_id)
    target = (OPENINGS_DIR / f"{clean_id}.json").resolve()
    if OPENINGS_DIR.resolve() not in target.parents:
        raise ValueError("Ruta de apertura no valida.")
    return target


def read_all_openings() -> list[dict]:
    openings = []
    for file_path in sorted(OPENINGS_DIR.glob("*.json")):
        try:
            with file_path.open("r", encoding="utf-8-sig") as f:
                data = json.load(f)
            if isinstance(data, dict) and isinstance(data.get("moves"), list):
                op_id = slugify(str(data.get("id") or file_path.stem))
                openings.append({
                    "id": op_id,
                    "nombre": str(data.get("nombre") or file_path.stem),
                    "activa": bool(data.get("activa", True)),
                    "color": normalize_color(data.get("color")),
                    "moves": [str(m).strip() for m in data["moves"] if str(m).strip()],
                })
        except (OSError, json.JSONDecodeError):
            continue
    return openings


class OpeningsHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def _send_json(self, status_code: int, payload: object) -> None:
        body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict | None:
        length_raw = self.headers.get("Content-Length", "0")
        try:
            length = int(length_raw)
        except ValueError:
            return None
        if length <= 0:
            return None
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8-sig"))
            return parsed if isinstance(parsed, dict) else None
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    def do_GET(self) -> None:
        parsed_url = urlparse(self.path)
        if parsed_url.path == "/api/openings":
            self._send_json(200, {"openings": read_all_openings()})
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed_url = urlparse(self.path)
        if parsed_url.path != "/api/openings":
            self._send_json(404, {"error": "Ruta no encontrada."})
            return

        payload = self._read_json_body()
        if not payload:
            self._send_json(400, {"error": "Cuerpo JSON no valido."})
            return

        nombre = str(payload.get("nombre") or "").strip()
        moves = payload.get("moves")
        activa = bool(payload.get("activa", True))
        color = normalize_color(payload.get("color"))
        overwrite = bool(payload.get("overwrite", False))

        if not nombre:
            self._send_json(400, {"error": "El nombre de la apertura es obligatorio."})
            return

        if not isinstance(moves, list) or len([m for m in moves if str(m).strip()]) < 2:
            self._send_json(400, {"error": "Se requieren al menos 2 movimientos (blancas y negras)."})
            return

        clean_moves = [str(m).strip() for m in moves if str(m).strip()]
        base_id = slugify(str(payload.get("id") or nombre))
        file_path = safe_json_path(base_id)

        if file_path.exists() and not overwrite:
            try:
                existing = json.loads(file_path.read_text(encoding="utf-8-sig"))
                if existing.get("nombre") and slugify(existing.get("nombre")) != slugify(nombre):
                    counter = 2
                    while safe_json_path(f"{base_id}-{counter}").exists():
                        counter += 1
                    base_id = f"{base_id}-{counter}"
                    file_path = safe_json_path(base_id)
            except (OSError, json.JSONDecodeError):
                pass

        opening_obj = {
            "id": base_id,
            "nombre": nombre,
            "activa": activa,
            "color": color,
            "moves": clean_moves,
        }

        file_path.write_text(
            json.dumps(opening_obj, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        self._send_json(201, {"opening": opening_obj})

    def do_PATCH(self) -> None:
        parsed_url = urlparse(self.path)
        match = re.match(r"^/api/openings/([^/]+)$", parsed_url.path)
        if not match:
            self._send_json(404, {"error": "Ruta no encontrada."})
            return

        opening_id = match.group(1)
        payload = self._read_json_body()
        if not payload:
            self._send_json(400, {"error": "Cuerpo JSON no valido."})
            return

        has_activa = "activa" in payload
        has_color = "color" in payload
        if not has_activa and not has_color:
            self._send_json(400, {"error": "Debes enviar 'activa' y/o 'color'."})
            return

        try:
            file_path = safe_json_path(opening_id)
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return

        if not file_path.exists():
            self._send_json(404, {"error": "No existe el archivo de la apertura."})
            return

        try:
            data = json.loads(file_path.read_text(encoding="utf-8-sig"))
        except (OSError, json.JSONDecodeError):
            self._send_json(500, {"error": "No se pudo leer el JSON de la apertura."})
            return

        if has_activa:
            data["activa"] = bool(payload["activa"])
        if has_color:
            data["color"] = normalize_color(payload["color"])
        elif "color" not in data:
            data["color"] = "w"

        file_path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        self._send_json(200, {"opening": data})

    def do_DELETE(self) -> None:
        parsed_url = urlparse(self.path)
        match = re.match(r"^/api/openings/([^/]+)$", parsed_url.path)
        if not match:
            self._send_json(404, {"error": "Ruta no encontrada."})
            return

        opening_id = match.group(1)
        try:
            file_path = safe_json_path(opening_id)
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return

        if not file_path.exists():
            self._send_json(404, {"error": "No existe el archivo de la apertura."})
            return

        try:
            file_path.unlink()
        except OSError:
            self._send_json(500, {"error": "No se pudo eliminar el archivo de la apertura."})
            return

        self._send_json(200, {"deleted": True, "id": slugify(opening_id)})


def run(host: str = "127.0.0.1", port: int = 8080) -> None:
    server = ThreadingHTTPServer((host, port), OpeningsHandler)
    print(f"Servidor activo en http://{host}:{port}")
    print(f"Carpeta de aperturas: {OPENINGS_DIR}")
    print("Pulsa Ctrl + C para detenerlo.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        server.server_close()


if __name__ == "__main__":
    run()