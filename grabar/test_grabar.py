import json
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

from grabar import _bot, escribir_js, grabar, posicion_de_pgn, precision_de_ficha, sin_poda

PGN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "datos", "partida-real.pgn")
# Posición tras 37... Bf7 (la partida real, antes de 38. Re8+)
FEN_JUGADA_38 = "6R1/4kb1p/5p2/B2QN3/P6P/3PK3/1PP2P2/R7 w - -"


def test_posicion_de_pgn():
    board = posicion_de_pgn(PGN, 38, "blancas")
    assert board.fen().startswith(FEN_JUGADA_38)
    assert board.turn == chess.WHITE
    assert chess.Move.from_uci("g8e8") in board.legal_moves


def test_sin_poda_posicion_inicial():
    assert sin_poda(chess.Board(), 2) == 20 + 400


def test_precision_de_ficha():
    ficha = precision_de_ficha("cnn_resnet")
    assert ficha["spearman"] == 0.371
    assert ficha["acierto_jugada"] == 0.203
    assert precision_de_ficha("no_existe") is None


def test_escribir_js_se_puede_leer(tmp_path):
    ruta = tmp_path / "x.js"
    escribir_js({"meta": {"nombre": "python"}, "nodos": {"t": [0.123456]}}, ruta)
    lineas = ruta.read_text(encoding="utf-8").splitlines()
    assert lineas[0] == "window.GRABACIONES = window.GRABACIONES || {};"
    cuerpo = lineas[1].split("=", 1)[1].strip().rstrip(";")
    datos = json.loads(cuerpo)
    assert datos["meta"]["nombre"] == "python"
    assert datos["nodos"]["t"] == [0.1235]


@pytest.mark.slow
def test_grabar_con_heuristica():
    board = chess.Board("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1")
    g = grabar("linear_material", "prueba", "Prueba", board, 1.0)
    meta, nodos = g["meta"], g["nodos"]
    assert meta["jugada"]["uci"] == "a1a8"
    assert meta["linea"][0] == "a1a8"
    assert len({len(c) for c in nodos.values()}) == 1
    assert max(nodos["t"]) <= meta["tiempo_real_s"] + 1e-6
    assert meta["iteraciones"][-1]["profundidad"] == meta["profundidad"]


def test_bot_sin_extras_como_el_curso():
    bot = _bot("linear_material", 1.0, quiescencia_plies=0, extras=False)
    assert bot.quiescence_plies == 0
    assert bot.tablebase is None and bot.opening_book is None
