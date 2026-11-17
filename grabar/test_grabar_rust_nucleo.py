import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from grabar_rust_nucleo import a_puntuacion


def test_centipeones_a_puntuacion_con_los_extremos_del_motor():
    cp = np.array([0, 798, -798, 174, np.nan], dtype=np.float32)
    p = a_puntuacion(cp)
    assert p.dtype == np.float32
    assert abs(p[0] - 0.5) < 1e-6
    assert abs(p[1] - 0.99) < 1e-4 and abs(p[2] - 0.01) < 1e-4   # los límites de la evaluación
    assert 0.73 < p[3] < 0.74   # 174 cp es un logit de 1: 1 / (1 + e^-1)
    assert np.isnan(p[4])


def test_si_ya_viene_en_0_1_no_se_toca():
    e = np.array([0.1, 0.5, np.nan, 0.99], dtype=np.float32)
    assert a_puntuacion(e) is e
