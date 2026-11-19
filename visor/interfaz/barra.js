// Barra de tiempo: su HTML y las marcas del comienzo de cada iteración. calcularMarcas es puro. Script clásico:
// window.Barra / module.exports.
(function () {
  'use strict';

  function htmlBarra() {
    return '<button type="button" id="lt-boton" title="Reproducir o pausar (Espacio)" aria-label="Reproducir o pausar"></button>' +
      '<div id="lt-pista"><input type="range" id="lt-barra" min="0" max="1000" step="1" value="0"><div id="lt-marcas"></div></div>' +
      '<span id="lt-tiempo"></span>' +
      '<label id="lt-plies" title="Oculta los nodos más profundos">Ver hasta la jugada <input type="range" id="lt-ply" min="1" step="1"><b></b></label>' +
      '<button type="button" id="lt-mitad" title="Solo la mitad del árbol que queda hacia ti (M)" aria-pressed="false">Mitad</button>' +
      '<button type="button" id="lt-ayuda" title="Teclas y colores (H)" aria-controls="ayuda" aria-expanded="false"><span class="signo">?</span>Ayuda</button>';
  }

  // Marcas del comienzo de cada iteración de las grabaciones que se ven, en tiempo de reproducción (dur) a partir del
  // tiempo real (finReal = el mayor). Cada una dice a qué vista pertenece y si lleva el número de su profundidad:
  // no lo lleva si pisaría el de la marca anterior de su grabación.
  function calcularMarcas(grabaciones, dur, finReal) {
    const r = [];
    grabaciones.forEach((g, vista) => {
      let ultimaConNumero = -Infinity;
      for (const it of g.meta.iteraciones) {
        const tr = g.nodos.t[it.primero] * dur / finReal;
        const numero = tr - ultimaConNumero > 0.025 * dur;
        if (numero) ultimaConNumero = tr;
        r.push({ tr, vista, profundidad: it.profundidad, numero });
      }
    });
    return r;
  }

  const ordenadas = marcas => marcas.map(m => m.tr).sort((x, y) => x - y);

  const Barra = { htmlBarra, calcularMarcas, ordenadas };
  if (typeof module !== 'undefined' && module.exports) module.exports = Barra;
  else window.Barra = Barra;
})();
