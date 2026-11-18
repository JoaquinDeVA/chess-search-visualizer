import json
import os
import sys

import chess

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from grabar_comun import escribir_js_grabacion, perft, sin_poda_estimado


def test_perft_de_la_posicion_inicial():
    b = chess.Board()
    assert [perft(b, d) for d in range(0, 4)] == [1, 20, 400, 8902]
    assert b == chess.Board()   # el tablero queda como estaba


def test_sin_poda_estimado_es_exacto_hasta_el_limite_y_extrapola_despues():
    b = chess.Board()
    assert sin_poda_estimado(b, 3) == (20 + 400 + 8902, False)
    total, estimado = sin_poda_estimado(b, 7, exacta_hasta=3)
    assert estimado and total > 20 + 400 + 8902


def test_escribir_js_grabacion_envuelve_el_cuerpo_con_el_nombre(tmp_path):
    ruta = tmp_path / "g.js"
    escribir_js_grabacion("curso", {"a": 1}, ruta)
    texto = ruta.read_text(encoding="utf-8")
    assert texto.startswith("window.GRABACIONES = window.GRABACIONES || {};\n")
    cuerpo = texto.split('window.GRABACIONES["curso"] = ')[1].rstrip(";\n")
    assert json.loads(cuerpo) == {"a": 1}
