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

  // Contexto de color de una grabación: la evaluación se estira al rango que ocupa (percentiles 5–95 de los nodos
  // valorados, sin quiescencia, que ya tienen su color) y la luminosidad baja con la profundidad. Sin él, colorNodo
  // usa la escala absoluta 0..1 y no atenúa.
  const LUZ_MINIMA = 0.45;   // luminosidad de los nodos más profundos (los de la raíz llevan 1)
  const SEMIANCHO_MINIMO = 0.05;   // una grabación casi plana no se estira más allá de ±0,05 alrededor de 0,5
  const conEval = v => v !== null && v !== undefined && v === v;   // las grabaciones JSON usan null; las compactas, NaN
  function contexto(c, n) {
    const v = [];
    let plyMaximo = 1;
    for (let g = 0; g < n; g++) {
      if (c.ply[g] > plyMaximo) plyMaximo = c.ply[g];
      if (c.tipo[g] === 0 && conEval(c.eval[g])) v.push(c.eval[g]);
    }
    v.sort((a, b) => a - b);
    const q = f => v.length ? v[Math.min(v.length - 1, Math.floor(f * v.length))] : 0.5;
    const semiancho = Math.max(SEMIANCHO_MINIMO, Math.abs(q(0.05) - 0.5), Math.abs(q(0.95) - 0.5));
    return { semiancho, plyMaximo };
  }

  // Color de la columna tipo: 1 quiescencia, 2 tabla, 3 terminal, 4 nula, 5 y 7 cortas, 6 RFP; si no, la evaluación.
  function colorNodo(c, g, ctx) {
    const tipo = c.tipo[g];
    const base = tipo === 3 ? hex(BLANCO) : tipo === 4 ? hex(NULA) : c.final && c.final[g] ? hex(FINAL) : tipo === 1 ? hex(QUIESCENCIA)
      : tipo === 2 ? hex(TABLA) : tipo === 6 ? hex(RFP) : tipo === 5 || tipo === 7 ? hex(CORTA) : null;
    if (!ctx) return base === null ? empaquetar(colorEval(c.eval[g])) : base;
    const rgbBase = base !== null ? desempaquetar(base)
      : colorEval(conEval(c.eval[g]) ? 0.5 + (c.eval[g] - 0.5) / (2 * ctx.semiancho) : null);
    const luz = 1 - (1 - LUZ_MINIMA) * Math.min(1, c.ply[g] / ctx.plyMaximo);
    return empaquetar(rgbBase.map(x => x * luz));
  }
  const desempaquetar = u => [u & 255, u >> 8 & 255, u >> 16 & 255].map(x => x / 255);

  // Colores en hex de cada tipo y de los extremos de la evaluación: estilo.css los repite como variables (lo vigila una prueba).
  const COLORES = { quies: QUIESCENCIA, tabla: TABLA, final: FINAL, nula: NULA, rfp: RFP, corta: CORTA, fin: BLANCO,
                    'eval-negras': 0xF28C38, 'eval-medio': 0xB8BDC9, 'eval-blancas': 0x4D97FF, abierta: 0x6A7690 };

  const Paleta = { colorNodo, colorEval, contexto, empaquetar, hex, COLORES };
  if (typeof module !== 'undefined' && module.exports) module.exports = Paleta;
  else window.Paleta = Paleta;
})();
