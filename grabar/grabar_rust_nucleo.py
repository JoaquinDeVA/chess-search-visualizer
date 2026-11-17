"""Grabador para los motores con la búsqueda solo en Rust (Rust v2.5 del 4 nov., Rust v4 del 10 nov.).

El motor ya no tiene bots en Python: la búsqueda solo está en el binario UCI. Se usa una copia del
núcleo con registro añadido (`--motor`, p. ej. `../motor-trazado-v4`) y su binario `trazar`, que busca como
`go movetime`. Hace dos búsquedas: la real, sin registro (tiempo, nodos y profundidad), y la
trazada, cortada a un número de nodos. El tiempo de los nodos se reescala al que tarda la búsqueda
real en visitar esos mismos nodos.

Con millones de nodos el JSON de siempre pesaría cientos de MB, así que los nodos van en binario:
las columnas seguidas (little endian), comprimidas con gzip y en base64. No llevan FEN: el visor
rehace el tablero aplicando las jugadas desde la raíz.

Compilar antes el binario:
    cd ../motor-trazado-v4/rust && cargo build --release --bin trazar
"""

import argparse
import base64
import gzip
import json
import subprocess
import tempfile
from pathlib import Path

import chess
import numpy as np

AQUI = Path(__file__).resolve().parent
MOTOR = Path("/path/to/chess-ai-engine")

# orden y tipo de las columnas en el binario (el visor las lee igual)
COLUMNAS = [("padre", "<i4"), ("jugada", "<u2"), ("ply", "u1"), ("iter", "u1"), ("tipo", "u1"),
            ("eval", "<f4"), ("t", "<f4"), ("legales", "u1"), ("abiertos", "u1"), ("final", "u1"), ("futiles", "u1")]
TIPOS_JS = {"<i4": "i32", "<u2": "u16", "u1": "u8", "<f4": "f32"}


def _perft(board: chess.Board, profundidad: int) -> int:
    if profundidad == 1:
        return board.legal_moves.count()
    total = 0
    for m in list(board.legal_moves):
        board.push(m)
        total += _perft(board, profundidad - 1)
        board.pop()
    return total


def sin_poda_estimado(board: chess.Board, profundidad: int, exacta_hasta: int = 5) -> tuple[int, bool]:
    """Posiciones de un minimax completo hasta `profundidad`: exactas hasta `exacta_hasta` plies y,
    más allá, extrapoladas con el factor de ramificación del último ply contado (como en
    grabar_rust.py). Devuelve `(número, estimado)`."""
    b = board.copy()
    cuentas = [_perft(b, d) for d in range(1, min(profundidad, exacta_hasta) + 1)]
    estimado = profundidad > exacta_hasta
    if estimado:
        factor = cuentas[-1] / cuentas[-2]
        while len(cuentas) < profundidad:
            cuentas.append(round(cuentas[-1] * factor))
    return sum(cuentas), estimado


def trazar(fen: str, segundos: float, limite: int, carpeta: Path) -> dict:
    salida = subprocess.run([str(TRAZAR / "rust" / "target" / "release" / "trazar"), fen, str(segundos), str(limite), str(carpeta)],
                            check=True, capture_output=True, text=True).stdout
    return json.loads(salida)


# El motor de v5 da la evaluación en centipeones (±798 = 0,99 / 0,01 de puntuación esperada); el visor,
# como las demás grabaciones, la espera en 0..1: la puntuación esperada del bando que busca.
CP_POR_LOGIT = 400 / np.log(10)


def a_puntuacion(eval_: np.ndarray) -> np.ndarray:
    """Pasa la columna `eval` de centipeones a 0..1 (logística); si ya viene en 0..1, no la toca."""
    if not (np.nanmax(np.abs(eval_), initial=0) > 1):
        return eval_
    return (1 / (1 + np.exp(-eval_.astype(np.float64) / CP_POR_LOGIT))).astype(np.float32)


def leer_columnas(carpeta: Path) -> dict:
    nodos = {nombre: np.fromfile(carpeta / f"{nombre}.bin", dtype=tipo) for nombre, tipo in COLUMNAS}
    nodos["eval"] = a_puntuacion(nodos["eval"])
    return nodos


def empaquetar(nodos: dict) -> dict:
    """Columnas seguidas, en gzip y base64, con lo que el visor necesita para leerlas."""
    crudo = b"".join(nodos[nombre].astype(tipo).tobytes() for nombre, tipo in COLUMNAS)
    return {"formato": "columnas-gzip", "n": int(len(nodos["padre"])),
            "columnas": [[nombre, TIPOS_JS[tipo]] for nombre, tipo in COLUMNAS],
            "datos": base64.b64encode(gzip.compress(crudo, 9, mtime=0)).decode("ascii")}


def precision_de_ficha(ficha: str) -> dict:
    """`ficha` es `commit:ruta` de la ficha del modelo en el repo del motor (se lee con git show)."""
    texto = subprocess.run(["git", "-C", str(MOTOR), "show", ficha], capture_output=True, text=True,
                           check=True).stdout
    ficha = json.loads(texto)
    return {"spearman": round(ficha["accuracy"]["all"]["spearman"], 3),
            "acierto_jugada": round(ficha["accuracy"]["all"]["best_move_agreement"], 3)}


def grabar(nombre, etiqueta, board, presupuesto_s, limite_nodos, modelo, ficha) -> dict:
    fen = board.fen()
    real = trazar(fen, presupuesto_s, 0, Path("."))
    with tempfile.TemporaryDirectory() as carpeta:
        traza = trazar(fen, presupuesto_s, limite_nodos, Path(carpeta))
        nodos = leer_columnas(Path(carpeta))

    # tiempo: el que tarda la búsqueda real (sin registro) en visitar estos nodos, a su ritmo medio
    n = len(nodos["padre"])
    tiempo_equivalente = n / (real["nodos"] / real["tiempo_s"])
    nodos["t"] = nodos["t"] * np.float32(tiempo_equivalente / (float(nodos["t"].max()) or 1.0))

    profundidad = traza["profundidad"]
    jugada = chess.Move.from_uci(traza["jugada"])
    sin_poda, estimado = sin_poda_estimado(board, profundidad)
    meta = {
        "nombre": nombre, "etiqueta": etiqueta, "modelo": modelo, "fen": fen,
        "presupuesto_s": presupuesto_s, "tiempo_real_s": round(tiempo_equivalente, 4),
        "nodos_reales": n, "podas_reales": int((nodos["legales"].astype(int) - nodos["abiertos"]).clip(0).sum()),
        "profundidad": profundidad, "quiescencia_plies": 4, "extras": True,
        "jugada": {"uci": jugada.uci(), "san": board.san(jugada)},
        "linea": traza["linea"], "sin_poda": sin_poda, "sin_poda_estimado": estimado,
        "iteraciones": traza["iteraciones"],
        # el tiempo por posición es el de la búsqueda completa (como en grabar_rust.py)
        "precision": dict(precision_de_ficha(ficha), us_por_eval=round(1e6 * real["tiempo_s"] / real["nodos"], 3),
                          tiempo_con_busqueda=True),
        "busqueda_completa": {"nodos": real["nodos"], "profundidad": real["profundidad_completa"],
                              "tiempo_s": round(real["tiempo_s"], 4),
                              "jugada": board.san(chess.Move.from_uci(real["jugada"]))},
    }
    return {"meta": meta, "nodos": nodos}


def escribir_js(grabacion: dict, ruta: Path) -> None:
    nombre = grabacion["meta"]["nombre"]
    cuerpo = json.dumps({"meta": grabacion["meta"], "nodos": empaquetar(grabacion["nodos"])},
                        separators=(",", ":"), ensure_ascii=False)
    texto = ("window.GRABACIONES = window.GRABACIONES || {};\n"
             f"window.GRABACIONES[{json.dumps(nombre)}] = {cuerpo};\n")
    Path(ruta).write_text(texto, encoding="utf-8")


def main() -> None:
    p = argparse.ArgumentParser(description="Graba la búsqueda del motor de hoy en una posición.")
    p.add_argument("--nombre", required=True)
    p.add_argument("--etiqueta", required=True)
    p.add_argument("--fen", required=True)
    p.add_argument("--presupuesto", type=float, default=5.0, help="segundos de la búsqueda real")
    p.add_argument("--nodos", type=int, required=True, help="nodos de la búsqueda trazada")
    p.add_argument("--salida", type=Path, required=True)
    p.add_argument("--motor", type=Path, required=True, help="copia trazada, p. ej. ../motor-trazado-v4")
    p.add_argument("--modelo", required=True, help="nombre del modelo de evaluación")
    p.add_argument("--ficha", required=True, help="commit:ruta de la ficha del modelo en el repo del motor")
    a = p.parse_args()
    global TRAZAR
    TRAZAR = a.motor.resolve()
    board = chess.Board(a.fen)
    g = grabar(a.nombre, a.etiqueta, board, a.presupuesto, a.nodos, a.modelo, a.ficha)
    escribir_js(g, a.salida)
    m = g["meta"]
    c = m["busqueda_completa"]
    print(f"{a.salida}: {m['nodos_reales']} nodos, profundidad {m['profundidad']}, juega "
          f"{m['jugada']['san']}, {m['tiempo_real_s']:.3f} s; línea {m['linea']}; "
          f"búsqueda completa: {c['nodos']} nodos, profundidad {c['profundidad']}, "
          f"{c['tiempo_s']:.2f} s, {c['jugada']}")


if __name__ == "__main__":
    main()
