// Carga de las grabaciones bajo demanda. Script clásico en <head>: window.Carga.
// Solo se piden los datos de la vista inicial (en paralelo, sin bloquear el análisis del HTML);
// el resto se descarga al cambiar de vista.
(function () {
  'use strict';

  // nombre → etiqueta, en el orden de la historia
  const CATALOGO = { curso: 'Red del curso', python: 'Python', rust: 'Rust v1', ampliado: 'Rust v2.5', v4: 'Rust v4' };
  const NOMBRES = Object.keys(CATALOGO);
  window.GRABACIONES = window.GRABACIONES || {};

  const domListo = new Promise(r => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', r); else r();
  });
  const pedidas = {};

  // Descarga ../datos/<nombre>.js y descomprime sus columnas (Arbol existe cuando el DOM está listo).
  function cargar(nombre) {
    if (pedidas[nombre]) return pedidas[nombre];
    const descarga = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = '../datos/' + nombre + '.js';
      s.async = true;
      s.onload = ok;
      s.onerror = () => mal(Object.assign(new Error('No encuentro la grabación ' + nombre), { falta: true }));
      document.head.appendChild(s);
    });
    return (pedidas[nombre] = Promise.all([descarga, domListo]).then(() => window.Arbol.abrir(window.GRABACIONES[nombre])));
  }

  // grabaciones que pide la URL: la vista elegida, o las dos últimas en «comparar»
  function iniciales() {
    const vista = new URLSearchParams(location.search).get('vista') || 'curso';
    return vista === 'comparar' ? NOMBRES.slice(-2) : [CATALOGO[vista] ? vista : NOMBRES[0]];
  }

  window.Carga = { CATALOGO, NOMBRES, cargar, iniciales, cargarVarias: nombres => Promise.all(nombres.map(cargar)) };
})();
