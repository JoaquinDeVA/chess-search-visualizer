// Color de cada nodo empaquetado en un u32 RGBA8 (r en el byte bajo, como lee unpack4x8unorm en WGSL).
// Paleta de la fase 4: los tipos no caen en el eje azul-naranja de la evaluación; el blanco de los terminales es hueso. Script clásico: window.Paleta.
(function () {
  'use strict';
  const A = typeof module !== 'undefined' && module.exports ? require('./arbol.js') : window.Arbol;

  const QUIESCENCIA = 0xD048C0, BLANCO = 0xE9E6DC, TABLA = 0x2A8C99, FINAL = 0xE5484D,
        NULA = 0xF5D547, RFP = 0x9B7BFF, CORTA = 0xA6E05A;

  const empaquetar = ([r, g, b]) => (Math.round(r * 255) | Math.round(g * 255) << 8 | Math.round(b * 255) << 16 | 255 << 24) >>> 0;
  const hex = h => empaquetar([h >> 16 & 255, h >> 8 & 255, h & 255].map(x => x / 255));

  // Color de la columna tipo: 1 quiescencia, 2 tabla, 3 terminal, 4 nula, 5 y 7 cortas, 6 RFP; si no, la evaluación.
  function colorNodo(c, g) {
    const tipo = c.tipo[g];
    return tipo === 3 ? hex(BLANCO) : tipo === 4 ? hex(NULA) : c.final && c.final[g] ? hex(FINAL) : tipo === 1 ? hex(QUIESCENCIA)
      : tipo === 2 ? hex(TABLA) : tipo === 6 ? hex(RFP) : tipo === 5 || tipo === 7 ? hex(CORTA) : empaquetar(A.colorEval(c.eval[g]));
  }

  const Paleta = { colorNodo, empaquetar, hex };
  if (typeof module !== 'undefined' && module.exports) module.exports = Paleta;
  else window.Paleta = Paleta;
})();
