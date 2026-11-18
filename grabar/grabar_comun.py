"""Piezas comunes de los grabadores (`grabar*.py`): perft, minimax sin poda estimado y escritura del `.js`.

Solo depende de python-chess, para que se pueda importar sin el motor.
"""

import json
from pathlib import Path

import chess


def perft(board: chess.Board, profundidad: int) -> int:
    """Número de posiciones a `profundidad` plies (perft)."""
    if profundidad == 0:
        return 1
    if profundidad == 1:
        return board.legal_moves.count()
    total = 0
    for m in list(board.legal_moves):
        board.push(m)
        total += perft(board, profundidad - 1)
        board.pop()
    return total


def sin_poda_estimado(board: chess.Board, profundidad: int, exacta_hasta: int = 5) -> tuple[int, bool]:
    """Posiciones de un minimax completo hasta `profundidad`: exactas hasta `exacta_hasta` plies y,
    más allá, extrapoladas con el factor de ramificación del último ply contado. Devuelve
    `(número, estimado)`."""
    b = board.copy()
    cuentas = [perft(b, d) for d in range(1, min(profundidad, exacta_hasta) + 1)]
    estimado = profundidad > exacta_hasta
    if estimado:
        factor = cuentas[-1] / cuentas[-2]
        while len(cuentas) < profundidad:
            cuentas.append(round(cuentas[-1] * factor))
    return sum(cuentas), estimado


def escribir_js_grabacion(nombre: str, cuerpo: dict, ruta: Path) -> None:
    """Escribe `window.GRABACIONES[nombre] = cuerpo` como JSON compacto en `ruta`."""
    texto = ("window.GRABACIONES = window.GRABACIONES || {};\n"
             f"window.GRABACIONES[{json.dumps(nombre)}] = "
             f"{json.dumps(cuerpo, separators=(',', ':'), ensure_ascii=False)};\n")
    Path(ruta).write_text(texto, encoding="utf-8")
