// Empaquetado del campo `meta` de cada nodo (un u32): lo escriben preparador.js, escena.js y banco.js y lo lee el WGSL.
// Disposición (bit bajo → alto): ply 0-7 · tipo 8-15 · esLinea 16 · peso 17-22 (2·log2 del subárbol) · libre 23 · vecino 24-31.
// shaders.wgsl.js repite los desplazamientos; pruebas/empaquetado.test.js comprueba que coinciden. Script clásico: window.Empaquetado.
(function () {
  'use strict';

  const BITS = { ply: [0, 8], tipo: [8, 8], linea: [16, 1], peso: [17, 6], vecino: [24, 8] };   // [desplazamiento, anchura]

  const campo = (nombre, valor) => (valor & ((1 << BITS[nombre][1]) - 1)) << BITS[nombre][0];
  const leer = (nombre, meta) => (meta >>> BITS[nombre][0]) & ((1 << BITS[nombre][1]) - 1);

  // vecino va aparte: no se conoce hasta que termina la disposición de las demás iteraciones
  function empaquetar(ply, tipo, linea, peso, vecino = 0) {
    return (campo('ply', ply) | campo('tipo', tipo) | campo('linea', linea) | campo('peso', peso) | campo('vecino', vecino)) >>> 0;
  }
  // sustituye solo el campo vecino
  const conVecino = (meta, vecino) => ((meta & 0xFFFFFF) | campo('vecino', vecino)) >>> 0;

  const Empaquetado = { BITS, empaquetar, conVecino, leer };
  if (typeof module !== 'undefined' && module.exports) module.exports = Empaquetado;
  else window.Empaquetado = Empaquetado;
})();
