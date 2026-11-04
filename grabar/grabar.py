"""Grabador: busca una posición con el motor real y guarda el árbol visitado para el visor.

Hace dos búsquedas con el mismo modelo: la real (sin registro, para medir tiempo, nodos y
podas) y otra trazada a la misma profundidad completada, con tablas vacías. El tiempo de los
nodos se reescala para que la grabación dure lo mismo que la búsqueda real.
"""

import argparse
import json
import os
import sys
import time
from pathlib import Path

import chess
import chess.pgn

# MOTOR_SRC permite grabar con una versión antigua del motor (sacada con git archive)
sys.path.insert(0, os.environ.get("MOTOR_SRC", "/path/to/chess-ai-engine/src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from chess_engine.bots.iterative_model_book_bot import IterativeModelBookBot  # noqa: E402
from chess_engine.models.cards import CARDS_DIR  # noqa: E402
from chess_engine.search.chess_game_state import ChessGameState  # noqa: E402
from chess_engine.search.time_management import TimeManager  # noqa: E402


PROFUNDIDAD_MAXIMA = 64  # tope de seguridad: en la práctica manda el presupuesto de tiempo


def posicion_de_pgn(ruta: Path, jugada: int, color: str) -> chess.Board:
    """Tablero justo antes de la jugada `jugada` del bando `color` ("blancas" o "negras")."""
    with open(ruta, encoding="utf-8") as f:
        partida = chess.pgn.read_game(f)
    bando = {"blancas": chess.WHITE, "negras": chess.BLACK}[color]
    board = partida.board()
    for movimiento in partida.mainline_moves():
        if board.fullmove_number == jugada and board.turn == bando:
            return board
        board.push(movimiento)
    if board.fullmove_number == jugada and board.turn == bando:
        return board
    raise ValueError(f"La partida no llega a la jugada {jugada} de las {color}")


def _bot(modelo: str, presupuesto_s: float, quiescencia_plies: int = 4,
         extras: bool = True) -> IterativeModelBookBot:
    """Bot con el modelo dado y presupuesto fijo.

    Con `extras` lleva lo que el motor trae por defecto (libro de aperturas y tablas de finales,
    que solo se consultan en la raíz); sin ellos, como el bot del curso.
    """
    gestor = TimeManager(min_turn_time=presupuesto_s, max_turn_time=presupuesto_s)
    opciones = {} if extras else {"opening_book": None, "tablebase": None}
    return IterativeModelBookBot(model=modelo, max_depth=PROFUNDIDAD_MAXIMA, time_manager=gestor,
                                 quiescence_plies=quiescencia_plies, **opciones)


def busqueda_real(modelo: str, board: chess.Board, presupuesto_s: float,
                  _bot_existente=None) -> dict:
    """Búsqueda real sin registro. Devuelve tiempo, nodos, podas, profundidad y jugada."""
    bot = _bot_existente or _bot(modelo, presupuesto_s)
    inicio = time.perf_counter()
    jugada = bot.search(board.copy(), float("inf"))
    tiempo = time.perf_counter() - inicio
    est = bot.last_search_stats
    return {"tiempo_real_s": tiempo, "nodos_reales": est.nodes_visited,
            "podas_reales": est.pruning_count, "profundidad": est.completed_depth,
            "max_ply": est.max_depth_reached,
            "jugada_uci": jugada.uci() if jugada else None}


def linea_principal(bot, board: chess.Board, profundidad: int) -> list[str]:
    """Sigue `best_move` de la tabla de transposición desde la raíz, hasta `profundidad` jugadas."""
    estado = ChessGameState(board.copy())
    linea = []
    for _ in range(profundidad):
        entrada = bot.transposition_table.get(estado.key())
        jugada = entrada.result.move if entrada else None
        if jugada is None or jugada not in estado.get_board().legal_moves:
            break
        linea.append(jugada.uci())
        estado.apply_move(jugada)
    return linea


def _perft(board: chess.Board, profundidad: int) -> int:
    if profundidad == 0:
        return 1
    if profundidad == 1:
        return board.legal_moves.count()
    total = 0
    for m in list(board.legal_moves):
        board.push(m)
        total += _perft(board, profundidad - 1)
        board.pop()
    return total


def sin_poda(board: chess.Board, profundidad: int) -> int:
    """Suma de perft(1..profundidad): posiciones de un minimax completo sin quiescencia."""
    b = board.copy()
    return sum(_perft(b, d) for d in range(1, profundidad + 1))


def precision_de_ficha(modelo: str) -> dict | None:
    """Datos de la ficha del modelo, o None si no hay ficha o le faltan campos."""
    ruta = CARDS_DIR / f"{modelo}.json"
    if not ruta.exists():
        return None
    ficha = json.loads(ruta.read_text(encoding="utf-8"))
    try:
        return {"spearman": round(ficha["accuracy"]["all"]["spearman"], 3),
                "acierto_jugada": round(ficha["accuracy"]["all"]["best_move_agreement"], 3),
                "us_por_eval": round(ficha["cost"]["us_per_eval"], 3)}
    except KeyError:
        return None


def grabar(modelo, nombre, etiqueta, board, presupuesto_s, quiescencia_plies=4,
           extras=True) -> dict:
    """Búsqueda real + búsqueda trazada a la misma profundidad; devuelve `{meta, nodos}`."""
    # trazador.py parchea la búsqueda en Python, que el motor ya no tiene desde el núcleo en Rust
    # (25 oct.): se importa aquí para que el resto de utilidades siga sirviendo a grabar_rust.py.
    from trazador import (EstadoTrazado, ProblemaTrazado, Registro, busqueda_trazada,
                          evaluador_trazado)
    bot_real = _bot(modelo, presupuesto_s, quiescencia_plies, extras)
    real = busqueda_real(modelo, board, presupuesto_s, _bot_existente=bot_real)
    profundidad = real["profundidad"]
    linea = linea_principal(bot_real, board, profundidad)

    # Búsqueda trazada: bot nuevo, así que tablas y jugadas «killer» vacías.
    bot = _bot(modelo, presupuesto_s, quiescencia_plies, extras)
    registro = Registro()
    # Si el reloj interrumpió una iteración más profunda, se repite con el mismo número de nodos.
    interrumpida = real["max_ply"] > profundidad
    busqueda_trazada(ProblemaTrazado(registro), EstadoTrazado(board.copy(), registro),
                     evaluador_trazado(bot.evaluate, registro), bot.order_moves,
                     profundidad + 1 if interrumpida else profundidad, quiescencia_plies,
                     registro, limite_nodos=real["nodos_reales"] if interrumpida else None)
    datos = registro.a_dict()
    nodos = datos["nodos"]

    duracion = max(nodos["t"]) if nodos["t"] else 0.0
    factor = real["tiempo_real_s"] / duracion if duracion > 0 else 1.0
    nodos["t"] = [t * factor for t in nodos["t"]]

    jugada = chess.Move.from_uci(real["jugada_uci"])
    meta = {
        "nombre": nombre, "etiqueta": etiqueta, "modelo": modelo, "fen": board.fen(),
        "presupuesto_s": presupuesto_s, "tiempo_real_s": real["tiempo_real_s"],
        "nodos_reales": real["nodos_reales"], "podas_reales": real["podas_reales"],
        "profundidad": profundidad, "quiescencia_plies": quiescencia_plies, "extras": extras,
        "jugada": {"uci": real["jugada_uci"], "san": board.san(jugada)},
        "linea": linea, "sin_poda": sin_poda(board, profundidad),
        "iteraciones": datos["iteraciones"], "precision": precision_de_ficha(modelo),
    }
    return {"meta": meta, "nodos": nodos}


def _redondear(valor):
    """Redondea a 4 decimales todos los floats de una estructura JSON."""
    if isinstance(valor, float):
        return round(valor, 4)
    if isinstance(valor, dict):
        return {k: _redondear(v) for k, v in valor.items()}
    if isinstance(valor, list):
        return [_redondear(v) for v in valor]
    return valor


def escribir_js(grabacion: dict, ruta: Path) -> None:
    """Escribe el `.js` del contrato: JSON compacto con los floats a 4 decimales."""
    nombre = grabacion["meta"]["nombre"]
    cuerpo = json.dumps(_redondear(grabacion), separators=(",", ":"), ensure_ascii=False)
    texto = ("window.GRABACIONES = window.GRABACIONES || {};\n"
             f"window.GRABACIONES[{json.dumps(nombre)}] = {cuerpo};\n")
    Path(ruta).write_text(texto, encoding="utf-8")


def main() -> None:
    p = argparse.ArgumentParser(description="Graba la búsqueda del motor en una posición.")
    p.add_argument("--modelo", required=True, help="modelo registrado (linear_material, cnn_resnet)")
    p.add_argument("--nombre", required=True, help='identificador de la grabación ("python", "curso")')
    p.add_argument("--etiqueta", required=True, help="texto que se muestra en pantalla")
    p.add_argument("--pgn", type=Path, help="partida PGN de la que sacar la posición")
    p.add_argument("--jugada", type=int, help="número de jugada dentro del PGN")
    p.add_argument("--color", choices=["blancas", "negras"], help="bando que mueve")
    p.add_argument("--fen", help="posición en FEN, en lugar de --pgn/--jugada/--color")
    p.add_argument("--presupuesto", type=float, default=3.0, help="segundos de búsqueda real")
    p.add_argument("--quiescencia", type=int, default=4, help="plies de quiescencia")
    p.add_argument("--sin-extras", action="store_true",
                   help="sin libro de aperturas ni tablas de finales, como el bot del curso")
    p.add_argument("--salida", type=Path, required=True, help="fichero .js de salida")
    a = p.parse_args()
    if a.fen:
        board = chess.Board(a.fen)
    elif a.pgn and a.jugada and a.color:
        board = posicion_de_pgn(a.pgn, a.jugada, a.color)
    else:
        p.error("hace falta --fen, o bien --pgn con --jugada y --color")
    g = grabar(a.modelo, a.nombre, a.etiqueta, board, a.presupuesto, a.quiescencia,
               not a.sin_extras)
    escribir_js(g, a.salida)
    m = g["meta"]
    print(f"{a.salida}: jugada {m['jugada']['san']}, profundidad {m['profundidad']}, "
          f"{len(g['nodos']['padre'])} nodos grabados ({m['nodos_reales']} reales), "
          f"{sum(g['nodos']['final'])} cubiertos por las tablas, {m['tiempo_real_s']:.2f} s")


if __name__ == "__main__":
    main()
