// Fachada de la lógica pura del visor sobre la capa de datos (datos.js): reúne datos.js, layout.js, reloj.js y
// descripcion.js con los nombres de siempre. Script clásico: window.Arbol / module.exports.
(function () {
  'use strict';

  const esNode = typeof module !== 'undefined' && module.exports;
  const Datos = esNode ? require('./datos.js') : window.Datos;
  const Layout = esNode ? require('./layout.js') : window.Layout;
  const Reloj = esNode ? require('./reloj.js') : window.Reloj;
  const Descripcion = esNode ? require('./descripcion.js') : window.Descripcion;
  const { abrir, uci, conEval, preparar, fen } = Datos;

  const Arbol = Object.assign({ abrir, uci, conEval, preparar, fen }, Layout, Reloj, Descripcion);
  if (esNode) module.exports = Arbol;
  else window.Arbol = Arbol;
})();
