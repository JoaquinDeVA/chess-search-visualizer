// Catálogo de grabaciones: etiqueta, procedencia (commit del motor) y técnicas de cada una, y los textos de la leyenda y
// de las filas del panel, que salen de aquí. Sin DOM. Script clásico: window.Catalogo / module.exports.
// Se cita el commit, no el tag: los tags v3.x apuntan todos a 63cace7 y v4.0.0 no reproduciría v4.js.
(function () {
  'use strict';

  // orden de la historia; `tecnicas` son los ids de TECNICAS que esa grabación puede mostrar
  const CATALOGO = {
    curso: { etiqueta: 'Red del curso', version: 'v1.1.0', commit: '8b49014', tecnicas: [] },
    python: { etiqueta: 'Python', version: 'v1.1.0', commit: '8b49014', tecnicas: ['quiescencia', 'tabla'] },
    rust: { etiqueta: 'Rust 2.0', version: 'v2.0.0', commit: '7872011', tecnicas: ['quiescencia', 'tabla', 'nula'] },
    ampliado: { etiqueta: 'Rust 3.3', version: 'sin tag', commit: '57a23aa', tecnicas: ['quiescencia', 'tabla', 'nula'] },
    v4: { etiqueta: 'Rust (17 nov.)', version: 'sin tag', commit: '968e47d', tecnicas: ['quiescencia', 'tabla', 'nula', 'rfp', 'lmr', 'iir', 'futility'] },
  };
  const NOMBRES = Object.keys(CATALOGO);

  // el orden es el de las filas del panel (futility, la subfila de «jugadas descartadas», va la primera).
  // clave: dato de Arbol.contadores que cuenta la fila; la fila sale en el panel si la grabación tiene alguna de `ids`
  // (en Rust 3.3 y 17 nov. no se registra «final»: ninguna grabación lo trae, así que no sale en ninguna)
  const TECNICAS = [
    { ids: ['futility'], clave: 'futiles', muestra: 'm-poda-fut', fila: 'Saltadas sin mirar (futility)', sub: true,
      ayuda: 'triángulo lila: jugadas saltadas sin mirarlas, por poco que podían aportar (futility)' },
    { ids: ['quiescencia'], clave: 'quiescencia', muestra: 'm-quies', fila: 'Capturas revisadas a fondo', ayuda: 'capturas revisadas a fondo (quiescencia)' },
    { ids: ['tabla'], clave: 'tabla', muestra: 'm-tabla', fila: 'Ya vistas por otro camino', ayuda: 'anillo: ya vista por otro camino (tabla de transposición)' },
    { ids: ['nula'], clave: 'nulas', muestra: 'm-nula', fila: 'Pruebas de pasar el turno',
      ayuda: 'rombo amarillo: prueba de pasar el turno (null move). Se cuentan de menos: la que acierta en la tabla de transposición se pinta como tabla' },
    { ids: ['rfp'], clave: 'rfp', muestra: 'm-rfp', fila: 'Valoradas de un vistazo',
      ayuda: 'rombo violeta: valorada de un vistazo, iba tan bien o tan mal que no miró sus jugadas (RFP, reverse futility pruning)' },
    { ids: ['lmr', 'iir'], clave: 'cortas', muestra: 'm-corta', fila: 'Miradas menos a fondo (LMR o IIR)',
      ayuda: 'mirada menos a fondo: jugada poco prometedora (LMR, late move reductions) o sin pista guardada (IIR, internal iterative reduction); el registro no distingue cuál' },
    { ids: ['final'], clave: 'finales', muestra: 'm-final', fila: 'Finales de hasta 5 piezas resueltos con tablas', ayuda: 'final de hasta 5 piezas resuelto con una tabla de finales' },
  ];

  const tiene = (nombre, t) => CATALOGO[nombre].tecnicas.some(id => t.ids.includes(id));
  const tecnicasDe = nombre => TECNICAS.filter(t => tiene(nombre, t));
  // técnicas de una o varias grabaciones, sin repetir y en el orden de TECNICAS
  const tecnicasDeVarias = nombres => TECNICAS.filter(t => nombres.some(n => tiene(n, t)));

  const Catalogo = { CATALOGO, NOMBRES, TECNICAS, tecnicasDe, tecnicasDeVarias };
  if (typeof module !== 'undefined' && module.exports) module.exports = Catalogo;
  else window.Catalogo = Catalogo;
})();
