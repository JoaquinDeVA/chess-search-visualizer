// Ayuda: HTML de las vistas y de la leyenda de colores, y el panel que se abre con «? Ayuda» o H. Script clásico:
// window.Ayuda / module.exports.
(function () {
  'use strict';

  // tecla -> «Comparar» o la etiqueta de la grabación (el mismo nombre que en el panel y el selector)
  function htmlVistas(vistaDe, CAT) {
    return Object.keys(vistaDe)
      .map(k => '<dt><kbd>' + k + '</kbd></dt><dd>' + (vistaDe[k] === 'comparar' ? 'Comparar (dos a la vez)' : CAT[vistaDe[k]].etiqueta) + '</dd>')
      .join('');
  }

  // Colores: los fijos y las técnicas de lo que se está viendo (catalogo.js); futility va tras la poda.
  const filaLeyenda = (muestra, texto) => '<dt><i class="muestra ' + muestra + '"></i></dt><dd>' + texto + '</dd>';
  function htmlLeyenda(tec) {
    return filaLeyenda('m-eval', 'cómo ve la posición: <b class="t-negras">mejor para negras</b>, gris si está igualada, <b class="t-blancas">mejor para blancas</b>') +
      filaLeyenda('m-abierta', 'posición sin valorar, abierta para mirar más allá') +
      tec.filter(t => t.clave !== 'futiles').map(t => filaLeyenda(t.muestra, t.ayuda)).join('') +
      filaLeyenda('m-fin', 'cuadrado: fin de partida (mate o tablas)') +
      filaLeyenda('m-poda', 'triángulo gris: jugadas descartadas') +
      tec.filter(t => t.clave === 'futiles').map(t => filaLeyenda(t.muestra, t.ayuda)).join('') +
      filaLeyenda('m-linea', 'la línea elegida: la jugada que juega y lo que espera después');
  }

  // Panel de ayuda: se abre con el botón o la tecla H; se cierra con H, Esc o un clic fuera.
  function crear(ayudaEl, botonEl) {
    const ver = si => { ayudaEl.hidden = !si; botonEl.setAttribute('aria-expanded', si); };
    botonEl.addEventListener('click', e => { ver(ayudaEl.hidden); botonEl.blur(); e.stopPropagation(); });
    document.addEventListener('pointerdown', e => {
      if (!ayudaEl.hidden && !ayudaEl.contains(e.target) && !botonEl.contains(e.target)) ver(false);
    });
    return { ver, abierta: () => !ayudaEl.hidden };
  }

  const Ayuda = { htmlVistas, htmlLeyenda, crear };
  if (typeof module !== 'undefined' && module.exports) module.exports = Ayuda;
  else window.Ayuda = Ayuda;
})();
