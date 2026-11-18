// Colores del visor: el de cada nodo, empaquetado en un u32 RGBA8 (r en el byte bajo, como lee unpack4x8unorm en WGSL).
// Paleta de la fase 4: los tipos no caen en el eje azul-naranja de la evaluación; el blanco de los terminales es hueso. Script clásico: window.Paleta.
(function () {
  'use strict';

  const QUIESCENCIA = 0xD048C0, BLANCO = 0xD8D2BF, TABLA = 0x2A8C99, FINAL = 0xE5484D,
        NULA = 0xF5D547, RFP = 0x8F6BFF, CORTA = 0x6FD08C;

  const empaquetar = ([r, g, b]) => (Math.round(r * 255) | Math.round(g * 255) << 8 | Math.round(b * 255) << 16 | 255 << 24) >>> 0;
  const hex = h => empaquetar([h >> 16 & 255, h >> 8 & 255, h & 255].map(x => x / 255));

  // Colores [r, g, b] de 0 a 1. Paleta divergente para fondo oscuro, legible con daltonismo (eje azul-naranja) y con los dos
  // extremos igual de visibles: el azul de marca #003CA3 apenas se veía sobre el negro.
  const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(x => x / 255);
  const AZUL = rgb(0x4D97FF), GRIS = rgb(0xB8BDC9), NARANJA = rgb(0xF28C38), SIN_EVAL = rgb(0x6A7690);

  // Valor para el bando que busca (las blancas): naranja (0, mejor para negras) -> gris (0.5) ->
  // azul (1, mejor para blancas), lineal por tramos. Sin evaluación: gris pizarra (posición abierta).
  function colorEval(v) {
    if (v === null || v === undefined || v !== v) return SIN_EVAL.slice();
    v = Math.min(1, Math.max(0, v));
    const [a, b, f] = v < 0.5 ? [NARANJA, GRIS, v * 2] : [GRIS, AZUL, (v - 0.5) * 2];
    return a.map((x, i) => x + (b[i] - x) * f);
  }

  // Color de la columna tipo: 1 quiescencia, 2 tabla, 3 terminal, 4 nula, 5 y 7 cortas, 6 RFP; si no, la evaluación.
  function colorNodo(c, g) {
    const tipo = c.tipo[g];
    return tipo === 3 ? hex(BLANCO) : tipo === 4 ? hex(NULA) : c.final && c.final[g] ? hex(FINAL) : tipo === 1 ? hex(QUIESCENCIA)
      : tipo === 2 ? hex(TABLA) : tipo === 6 ? hex(RFP) : tipo === 5 || tipo === 7 ? hex(CORTA) : empaquetar(colorEval(c.eval[g]));
  }

  const Paleta = { colorNodo, colorEval, empaquetar, hex };
  if (typeof module !== 'undefined' && module.exports) module.exports = Paleta;
  else window.Paleta = Paleta;
})();
