"""Grabador para el núcleo en Rust del motor (desde el 25 de octubre).

El núcleo no registra el árbol, así que se usa una copia suya con registro añadido
(`../motor-trazado`, compilada en `../motor-trazado/_core.abi3.so`). Hace dos búsquedas con el bot
por defecto: la real, con el núcleo del motor y sin registro (tiempo, nodos y profundidad), y la
trazada, con la copia, cortada a un número de nodos para que el árbol quepa en el visor. El tiempo
de los nodos se reescala al que tarda el núcleo real en visitar esos mismos nodos.
"""

import argparse
import importlib.machinery
import importlib.util
import os
import sys
import time
from pathlib import Path

import chess
import numpy as np

AQUI = Path(__file__).resolve().parent
# MOTOR_SRC permite grabar con una versión antigua del motor (sacada con git archive)
sys.path.insert(0, os.environ.get("MOTOR_SRC", "/path/to/chess-ai-engine/src"))
sys.path.insert(0, str(AQUI))

import chess_engine  # noqa: E402
from chess_engine import _core as nucleo_real  # noqa: E402

from grabar import _perft, precision_de_ficha  # noqa: E402
from grabar_rust_nucleo import escribir_js  # noqa: E402  (formato compacto)

PROFUNDIDAD_MAXIMA = 64
PIEZAS_TABLAS = 5  # las tablas de finales cubren hasta cinco piezas sin enroques


def cubierto_por_tablas(fen: str) -> int:
    """1 si las tablas de finales ya saben el resultado de la posición (como en trazador.py)."""
    campos = fen.split()
    return int(sum(c.isalpha() for c in campos[0]) <= PIEZAS_TABLAS and campos[2] == "-")


def sin_poda_estimado(board: chess.Board, profundidad: int, exacta_hasta: int = 5) -> tuple[int, bool]:
    """Posiciones de un minimax completo hasta `profundidad`: exactas hasta `exacta_hasta` plies y,
    más allá, extrapoladas con el factor de ramificación del último ply contado. Devuelve
    `(número, estimado)`."""
    b = board.copy()
    cuentas = [_perft(b, d) for d in range(1, min(profundidad, exacta_hasta) + 1)]
    estimado = profundidad > exacta_hasta
    if estimado:
        factor = cuentas[-1] / cuentas[-2]
        while len(cuentas) < profundidad:
            cuentas.append(round(cuentas[-1] * factor))
    return sum(cuentas), estimado


def cargar_nucleo_trazado():
    """Carga la copia con registro como `chess_engine._core`."""
    ruta = AQUI.parent / "motor-trazado" / "_core.abi3.so"
    cargador = importlib.machinery.ExtensionFileLoader("chess_engine._core", str(ruta))
    modulo = importlib.util.module_from_spec(importlib.util.spec_from_loader(cargador.name, cargador))
    cargador.exec_module(modulo)
    return modulo


def _bot(nucleo, modelo: str, presupuesto_s: float, max_profundidad: int = PROFUNDIDAD_MAXIMA):
    """Bot por defecto (técnicas, quiescencia, libro y tablas) sobre el núcleo dado."""
    sys.modules["chess_engine._core"] = nucleo
    chess_engine._core = nucleo
    for nombre in [m for m in sys.modules if m.startswith("chess_engine.") and m != "chess_engine._core"]:
        del sys.modules[nombre]   # que los módulos del bot vuelvan a importar el núcleo elegido
    from chess_engine.bots.iterative_model_book_bot import IterativeModelBookBot
    from chess_engine.search.time_management import TimeManager
    gestor = TimeManager(min_turn_time=presupuesto_s, max_turn_time=presupuesto_s)
    return IterativeModelBookBot(model=modelo, max_depth=max_profundidad, time_manager=gestor)


def linea_principal(modelo: str, board: chess.Board, primera: chess.Move, profundidad: int) -> list[str]:
    """La jugada elegida y, después, lo que el motor jugaría en cada posición con un ply menos."""
    b = board.copy()
    linea = [primera.uci()]
    b.push(primera)
    for d in range(profundidad - 1, 0, -1):
        if b.is_game_over():
            break
        m = _bot(nucleo_real, modelo, 60.0, max_profundidad=d).search(b.copy(), float("inf"))
        if m is None:
            break
        linea.append(m.uci())
        b.push(m)
    return linea


def grabar(modelo, nombre, etiqueta, board, presupuesto_s, limite_nodos) -> dict:
    real_bot = _bot(nucleo_real, modelo, presupuesto_s)
    inicio = time.perf_counter()
    jugada_real = real_bot.search(board.copy(), float("inf"))
    tiempo_real = time.perf_counter() - inicio
    real = real_bot.last_search_stats

    trazado = cargar_nucleo_trazado()
    bot = _bot(trazado, modelo, presupuesto_s)
    trazado.trazado_empezar(limite_nodos)
    jugada = bot.search(board.copy(), float("inf"))
    nodos, iteraciones = trazado.trazado_terminar()
    # el visor dibuja la última iteración: si el corte dejó una a medias, se quita y se queda la
    # última completa, que es la que decide la jugada
    if len(iteraciones) > 1 and iteraciones[-1][3]:
        corte = iteraciones.pop()[1]
        nodos = {k: v[:corte] for k, v in nodos.items()}
    est = bot.last_search_stats
    sys.modules["chess_engine._core"] = nucleo_real
    chess_engine._core = nucleo_real

    # tiempo: el que tarda el núcleo real (sin registro) en visitar estos nodos, a su ritmo medio
    duracion = max(nodos["t"]) or 1.0
    tiempo_equivalente = len(nodos["padre"]) / (real.nodes_visited / tiempo_real)
    nodos["t"] = [t * tiempo_equivalente / duracion for t in nodos["t"]]
    nodos["final"] = [cubierto_por_tablas(f) for f in nodos["fen"]]
    nodos["tipo"] = list(nodos["tipo"])   # PyO3 entrega Vec<u8> como bytes

    profundidad = est.completed_depth
    meta = {
        "nombre": nombre, "etiqueta": etiqueta, "modelo": modelo, "fen": board.fen(),
        "presupuesto_s": presupuesto_s, "tiempo_real_s": tiempo_equivalente,
        "nodos_reales": len(nodos["padre"]), "podas_reales": est.pruning_count,
        "profundidad": profundidad, "quiescencia_plies": 4, "extras": True,
        "jugada": {"uci": jugada.uci(), "san": board.san(jugada)},
        "linea": linea_principal(modelo, board, jugada, profundidad),
        "sin_poda": sin_poda_estimado(board, profundidad)[0],
        "sin_poda_estimado": sin_poda_estimado(board, profundidad)[1],
        "iteraciones": [{"profundidad": p, "primero": a, "ultimo": b, "interrumpida": i}
                        for p, a, b, i in iteraciones],
        # el parecido y el acierto son del modelo (iguales en Rust); el tiempo de la ficha es de la
        # evaluación en Python, así que se pone el de la búsqueda completa: posiciones entre segundos
        "precision": dict(precision_de_ficha(modelo), us_por_eval=1e6 * tiempo_real / real.nodes_visited,
                          tiempo_con_busqueda=True),
        # la búsqueda completa con todo el presupuesto, para el panel
        "busqueda_completa": {"nodos": real.nodes_visited, "profundidad": real.completed_depth,
                              "tiempo_s": tiempo_real, "jugada": board.san(jugada_real)},
    }
    return {"meta": meta, "nodos": nodos}


def a_columnas(nodos: dict) -> dict:
    """Columnas con los tipos del formato compacto: jugada como código (desde + 64·hasta +
    4096·promoción, 0 en la raíz o el null move), eval NaN si no hay, y sin FEN."""
    def codigo(u):
        if not u or u == "0000":
            return 0
        m = chess.Move.from_uci(u)
        return m.from_square + 64 * m.to_square + 4096 * ((m.promotion or 1) - 1)
    col = {k: np.array(v) for k, v in nodos.items() if k not in ("fen", "jugada", "eval")}
    col["jugada"] = np.array([codigo(u) for u in nodos["jugada"]])
    col["eval"] = np.array([np.nan if e is None else e for e in nodos["eval"]], dtype=np.float32)
    return col


def main() -> None:
    p = argparse.ArgumentParser(description="Graba la búsqueda del núcleo en Rust en una posición.")
    p.add_argument("--modelo", default="linear_pst_terms")
    p.add_argument("--nombre", required=True)
    p.add_argument("--etiqueta", required=True)
    p.add_argument("--fen", required=True)
    p.add_argument("--presupuesto", type=float, default=5.0, help="segundos de la búsqueda real")
    p.add_argument("--nodos", type=int, required=True, help="nodos de la búsqueda trazada")
    p.add_argument("--salida", type=Path, required=True)
    a = p.parse_args()
    board = chess.Board(a.fen)
    g = grabar(a.modelo, a.nombre, a.etiqueta, board, a.presupuesto, a.nodos)
    escribir_js({"meta": g["meta"], "nodos": a_columnas(g["nodos"])}, a.salida)
    m, n = g["meta"], g["nodos"]
    c = m["busqueda_completa"]
    print(f"{a.salida}: {len(n['padre'])} nodos, profundidad {m['profundidad']}, juega "
          f"{m['jugada']['san']}, {m['tiempo_real_s']:.3f} s; línea {m['linea']}; "
          f"búsqueda completa: {c['nodos']} nodos, profundidad {c['profundidad']}, "
          f"{c['tiempo_s']:.2f} s, {c['jugada']}")


if __name__ == "__main__":
    main()
