import os
import sys

import pytest

# MOTOR_SRC permite grabar con una versión antigua del motor (sacada con git archive)
MOTOR_SRC = os.environ.get("MOTOR_SRC")
if not MOTOR_SRC:
    pytest.skip("define MOTOR_SRC con la ruta al src/ del motor", allow_module_level=True)
sys.path.insert(0, MOTOR_SRC)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import chess
from chess_engine.search import game_algorithms

from trazador import (EstadoTrazado, ProblemaTrazado, Registro, busqueda_trazada,
                      evaluador_trazado)

VALORES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}


def material(state, player):
    """Diferencia de material para `player`, en [0.01, 0.99]."""
    tablero = state.get_board()
    saldo = sum(v * (len(tablero.pieces(p, player)) - len(tablero.pieces(p, not player)))
                for p, v in VALORES.items())
    return min(0.99, max(0.01, 0.5 + saldo / 80))


def buscar(fen=chess.STARTING_FEN, profundidad=2, quiescencia=0, eval_fn=material, limite_nodos=None):
    registro = Registro()
    estado = EstadoTrazado(chess.Board(fen), registro)
    busqueda_trazada(ProblemaTrazado(registro), estado,
                     evaluador_trazado(eval_fn, registro), None,
                     profundidad, quiescencia, registro, limite_nodos=limite_nodos)
    return registro


def test_raiz_y_padres():
    r = buscar(profundidad=2)
    raices = [i for i, p in enumerate(r.padre) if p == -1]
    assert [r.iteraciones[k]["primero"] for k in range(2)] == raices
    assert all(r.ply[i] == 0 for i in raices)
    for i, p in enumerate(r.padre):
        if p != -1:
            assert p < i
            assert r.ply[i] == r.ply[p] + 1


def test_iteraciones_cubren_todos_los_nodos():
    r = buscar(profundidad=2)
    its = r.iteraciones
    assert [i["profundidad"] for i in its] == [1, 2]
    assert its[0]["primero"] == 0
    assert its[0]["ultimo"] + 1 == its[1]["primero"]
    assert its[1]["ultimo"] == len(r.padre) - 1


def test_abiertos_y_legales():
    r = buscar(profundidad=2)
    assert r.legales[0] == 20
    assert r.abiertos[0] == 20


def test_quiescencia_debajo_del_horizonte():
    r = buscar("r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3",
               profundidad=1, quiescencia=4)
    q = [i for i, t in enumerate(r.tipo) if t == 1]
    assert q
    assert all(r.ply[i] > r.iter[i] for i in q)


def test_mate_se_marca_terminal():
    r = buscar("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", profundidad=1)
    i = r.jugada.index("a1a8")
    assert r.tipo[i] == 3


@pytest.mark.parametrize("profundidad", [3, 4])
def test_acierto_en_tabla_no_cuenta_como_evaluado(profundidad):
    r = buscar(profundidad=profundidad)
    tabla = [i for i, t in enumerate(r.tipo) if t == 2]
    if profundidad == 4:  # a profundidad 3 desde el inicio no hay transposiciones antes del horizonte
        assert tabla
    assert all(r.eval[i] is None and r.abiertos[i] == 0 for i in tabla)


def test_iteracion_interrumpida_se_marca():
    r = Registro()
    r.abrir_iteracion(1, chess.STARTING_FEN)
    r.cerrar_iteracion(interrumpida=True)
    assert r.iteraciones[-1]["interrumpida"] is True


def test_se_restaura_la_busqueda_original():
    original = game_algorithms.advanced_heuristic_alphabeta_search
    buscar(profundidad=1)
    assert game_algorithms.advanced_heuristic_alphabeta_search is original

    def falla(state, player):
        raise RuntimeError("fallo")

    with pytest.raises(RuntimeError):
        buscar(profundidad=1, eval_fn=falla)
    assert game_algorithms.advanced_heuristic_alphabeta_search is original


def test_limite_de_nodos_interrumpe_la_iteracion():
    completo = buscar(profundidad=3)
    limite = len(completo.padre) // 2
    registro = buscar(profundidad=3, limite_nodos=limite)
    assert registro.iteraciones[-1]["interrumpida"] is True
    # Tras el corte se siguen visitando los nodos del horizonte de las ramas que quedan abiertas.
    assert limite <= len(registro.padre) <= limite + 100


def test_final_marca_lo_que_cubren_las_tablas():
    # seis piezas: tras una captura quedan cinco y las tablas ya sabrían el resultado
    r = buscar(fen="4k3/8/8/3p4/8/8/3R1P2/4K2N w - - 0 1", profundidad=2)
    assert r.final[0] == 0
    capturas = [i for i, j in enumerate(r.jugada) if j == "d2d5"]
    assert capturas and all(r.final[i] == 1 for i in capturas)
    assert all(r.final[i] == 0 for i, j in enumerate(r.jugada) if j == "e1e2")
