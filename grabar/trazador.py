"""Trazador de nodos: registra el árbol real que visita la búsqueda alfa-beta del motor.

El motor no se modifica: se le pasa un estado, un problema y funciones envueltas que anotan
en un `Registro` cada nodo visitado (columnas de la tabla «nodos» del contrato).
"""

import os
import sys
import time
from typing import Callable

import chess

# MOTOR_SRC permite grabar con una versión antigua del motor (sacada con git archive)
MOTOR_SRC = os.environ.get("MOTOR_SRC")
if not MOTOR_SRC:
    sys.exit("Define MOTOR_SRC con la ruta al src/ del motor (ver docs/grabaciones.md, «Volver a grabar»)")
sys.path.insert(0, MOTOR_SRC)

from chess_engine.search import game_algorithms  # noqa: E402
from chess_engine.search.chess_game_state import ChessGameState  # noqa: E402
from chess_engine.search.chess_problem import ChessProblem, chess_noisy_moves  # noqa: E402

TIPO_NORMAL, TIPO_QUIESCENCIA, TIPO_TABLA, TIPO_TERMINAL = 0, 1, 2, 3

COLUMNAS = ("padre", "jugada", "ply", "iter", "tipo", "eval", "t", "legales", "abiertos", "fen", "final")
PIEZAS_TABLAS = 5  # las tablas de finales del motor cubren hasta cinco piezas sin enroques


def cubierto_por_tablas(fen: str) -> int:
    """1 si las tablas de finales ya saben el resultado de la posición (como `EndgameTablebase.covers`)."""
    campos = fen.split()
    piezas = sum(c.isalpha() for c in campos[0])
    return int(piezas <= PIEZAS_TABLAS and campos[2] == "-")


class Registro:
    """Columnas de la tabla «nodos» como listas, más el rango de nodos de cada iteración."""

    def __init__(self) -> None:
        for columna in COLUMNAS:
            setattr(self, columna, [])
        self.iteraciones: list[dict] = []
        self.actual = -1  # índice del nodo en el que está la búsqueda
        self.inicio = time.perf_counter()
        self._iter = 0  # profundidad de la iteración abierta
        self._primero = 0

    def _crear(self, padre: int, jugada: str, ply: int, fen: str) -> int:
        """Añade un nodo y devuelve su índice."""
        tipo = TIPO_QUIESCENCIA if ply > self._iter else TIPO_NORMAL
        valores = (padre, jugada, ply, self._iter, tipo, None,
                   time.perf_counter() - self.inicio, 0, 0, fen, cubierto_por_tablas(fen))
        for columna, valor in zip(COLUMNAS, valores):
            getattr(self, columna).append(valor)
        return len(self.padre) - 1

    def abrir_iteracion(self, profundidad: int, fen: str) -> None:
        """Empieza una iteración: crea su raíz (`padre=-1`) y se coloca en ella."""
        self._iter = profundidad
        self._primero = len(self.padre)
        self.actual = self._crear(-1, "", 0, fen)

    def cerrar_iteracion(self, interrumpida: bool = False) -> None:
        """Termina la iteración: guarda su rango y marca los aciertos en la tabla."""
        ultimo = len(self.padre) - 1
        for i in range(self._primero, ultimo + 1):
            if (self.tipo[i] == TIPO_NORMAL and self.ply[i] < self._iter
                    and self.abiertos[i] == 0 and self.eval[i] is None):
                self.tipo[i] = TIPO_TABLA
        self.iteraciones.append({"profundidad": self._iter, "primero": self._primero,
                                 "ultimo": ultimo, "interrumpida": interrumpida})

    def entrar(self, jugada: str, fen: str) -> None:
        """Crea un hijo del nodo actual y pasa a él."""
        padre = self.actual
        self.abiertos[padre] += 1
        self.actual = self._crear(padre, jugada, self.ply[padre] + 1, fen)

    def salir(self) -> None:
        """Vuelve al padre del nodo actual."""
        self.actual = self.padre[self.actual]

    def a_dict(self) -> dict:
        """Claves exactas del contrato: `nodos` (columnas) e `iteraciones`. `t` sin reescalar."""
        return {"nodos": {c: list(getattr(self, c)) for c in COLUMNAS},
                "iteraciones": [dict(i) for i in self.iteraciones]}


class EstadoTrazado(ChessGameState):
    """Estado de ajedrez que crea un nodo por cada jugada aplicada."""

    def __init__(self, board: chess.Board, registro: Registro):
        super().__init__(board)
        self.registro = registro

    def apply_move(self, move: chess.Move) -> None:
        super().apply_move(move)
        self.registro.entrar(move.uci(), self.board.fen())

    def undo_move(self) -> None:
        self.registro.salir()
        super().undo_move()


class ProblemaTrazado(ChessProblem):
    """Problema de ajedrez que anota jugadas legales y nodos terminales."""

    def __init__(self, registro: Registro):
        super().__init__()
        self.registro = registro

    def actions(self, state):
        acciones = super().actions(state)
        self.registro.legales[self.registro.actual] = len(acciones)
        return acciones

    def is_terminal(self, state) -> bool:
        terminal = super().is_terminal(state)
        if terminal:
            self.registro.tipo[self.registro.actual] = TIPO_TERMINAL
        return terminal


def ruidosas_trazadas(registro: Registro) -> Callable:
    """Envuelve `chess_noisy_moves` anotando cuántas jugadas ruidosas tiene el nodo."""
    def ruidosas(state):
        jugadas = chess_noisy_moves(state)
        registro.legales[registro.actual] = len(jugadas)
        return jugadas
    return ruidosas


def evaluador_trazado(eval_fn: Callable, registro: Registro) -> Callable:
    """Envuelve `eval_fn` guardando el valor en el nodo actual (la última evaluación gana)."""
    def evaluar(state, player):
        valor = eval_fn(state, player)
        registro.eval[registro.actual] = valor
        return valor
    return evaluar


def busqueda_trazada(problema, estado, eval_fn, orden, max_profundidad: int,
                     quiescencia_plies: int, registro: Registro,
                     limite_nodos: int | None = None):
    """Ejecuta la búsqueda con profundización iterativa registrando cada iteración.

    Si se da `limite_nodos`, corta como lo haría el reloj: al llegar el registro a ese número
    de nodos la iteración en curso se interrumpe (y se marca como tal).
    """
    def corte(estado_, d, t):
        return d == 0 or (limite_nodos is not None and len(registro.padre) >= limite_nodos)

    original = game_algorithms.advanced_heuristic_alphabeta_search

    def iteracion(*args, **kwargs):
        registro.abrir_iteracion(kwargs["max_depth"], kwargs["state"].get_board().fen())
        interrumpida = True
        try:
            movimiento, stats = original(*args, **kwargs)
            interrumpida = bool(stats.truncated)
            return movimiento, stats
        finally:
            registro.cerrar_iteracion(interrumpida)

    registro.inicio = time.perf_counter()
    game_algorithms.advanced_heuristic_alphabeta_search = iteracion
    try:
        return game_algorithms.heuristic_alphabeta_iterative_deepening_search(
            game=problema,
            state=estado,
            eval_fn=eval_fn,
            cutoff_test=corte,
            order_moves_callback=orden,
            max_depth=max_profundidad,
            time_limit=1e9,
            noisy_moves=ruidosas_trazadas(registro) if quiescencia_plies else None,
            quiescence_plies=quiescencia_plies,
        )
    finally:
        game_algorithms.advanced_heuristic_alphabeta_search = original
