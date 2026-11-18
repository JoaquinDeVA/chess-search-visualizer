// Carga de las grabaciones bajo demanda. Script clásico en <head>: window.Carga.
// Solo se piden los datos de la vista inicial (un Worker por grabación, en paralelo, fuera del hilo principal);
// el resto se pide al cambiar de vista.
(function () {
  'use strict';

  // nombre → etiqueta, en el orden de la historia
  const CATALOGO = { curso: 'Red del curso', python: 'Python', rust: 'Rust v1', ampliado: 'Rust v2.5', v4: 'Rust v4' };
  const NOMBRES = Object.keys(CATALOGO);
  window.GRABACIONES = window.GRABACIONES || {};

  const pedidas = {};

  const domListo = new Promise(r => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', r); else r();
  });

  // Respaldo sin Worker (p. ej. abriendo el visor por file://, donde Chrome no deja crearlos): la descarga
  // por <script> y el resto de la preparación quedan en el hilo principal (escena.js las hace si falta `prep`).
  function enPrincipal(nombre) {
    const descarga = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = '../datos/' + nombre + '.js';
      s.async = true;
      s.onload = ok;
      s.onerror = () => mal(Object.assign(new Error('No encuentro la grabación ' + nombre), { falta: true }));
      document.head.appendChild(s);
    });
    return Promise.all([descarga, domListo]).then(() => window.Arbol.abrir(window.GRABACIONES[nombre]));
  }

  // Pide al Worker (preparador.js) la grabación ya descomprimida y dispuesta; deja el resultado en
  // GRABACIONES[nombre] y su empaquetado por nodo en GRABACIONES[nombre].prep.
  function conWorker(nombre) {
    return new Promise((ok, mal) => {
      const w = new Worker('preparador.js');
      let vecinoListo;
      w.onmessage = e => {
        if (e.data.vecino) { w.terminate(); vecinoListo(e.data.vecino); return; }
        if (e.data.error) { w.terminate(); return mal(Object.assign(new Error(e.data.error), { falta: e.data.falta })); }
        const { grab, prep } = e.data;
        prep.vecinoListo = new Promise(r => { vecinoListo = r; });   // el escena.js lo aplica cuando llega
        grab.prep = prep;
        window.GRABACIONES[nombre] = grab;
        ok(grab);
      };
      w.onerror = e => { w.terminate(); mal(new Error(e.message || 'Falló el Worker')); };
      w.postMessage({ nombre });
    });
  }

  function cargar(nombre) {
    if (!pedidas[nombre]) {
      let w;
      try { w = conWorker(nombre); } catch (e) { w = Promise.reject(e); }
      pedidas[nombre] = w.catch(err => err.falta ? Promise.reject(err) : enPrincipal(nombre));
    }
    return pedidas[nombre];
  }

  // grabaciones que pide la URL: la vista elegida, o las dos últimas en «comparar»
  function iniciales() {
    const vista = new URLSearchParams(location.search).get('vista') || 'curso';
    return vista === 'comparar' ? NOMBRES.slice(-2) : [CATALOGO[vista] ? vista : NOMBRES[0]];
  }

  window.Carga = { CATALOGO, NOMBRES, cargar, iniciales, cargarVarias: nombres => Promise.all(nombres.map(cargar)) };
})();
