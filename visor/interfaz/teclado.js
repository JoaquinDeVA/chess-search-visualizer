// Teclado: de la tecla pulsada a la acción que pide (sin tocar nada), y saltos entre marcas de la barra.
// Sin DOM ni GPU. Script clásico: window.Teclado / module.exports.
(function () {
  'use strict';

  // e: evento de teclado; vistaDe: tecla -> nombre de vista. Devuelve { accion, ... , prevenir? } o null si la tecla no hace nada.
  function accionDeTecla(e, vistaDe) {
    const k = e.key;
    if (e.repeat && k === ' ') return { accion: null, prevenir: true };
    if (k === ' ') return { accion: 'alternar', prevenir: true };
    if (k === 'r' || k === 'R') return { accion: 'reiniciar' };
    if (vistaDe[k]) return { accion: 'vista', vista: vistaDe[k] };
    if (k === 'c' || k === 'C') return { accion: 'camara' };
    if (k === 'l' || k === 'L') return { accion: 'linea' };
    if (k === 'm' || k === 'M') return { accion: 'mitad' };
    if (k === 'Home' || k === '0') return { accion: 'casa' };
    if (k === 'f' || k === 'F') return { accion: 'pantalla' };
    // con mayúsculas, al comienzo de la iteración anterior o de la siguiente
    if (k === 'ArrowLeft') return e.shiftKey ? { accion: 'marca', sentido: -1 } : { accion: 'saltar', segundos: -1 };
    if (k === 'ArrowRight') return e.shiftKey ? { accion: 'marca', sentido: 1 } : { accion: 'saltar', segundos: 1 };
    if (k === 'ArrowDown') return { accion: 'linea-paso', paso: 1, prevenir: true };
    if (k === 'ArrowUp') return { accion: 'linea-paso', paso: -1, prevenir: true };
    if (k === 'Backspace') return { accion: 'subir', prevenir: true };
    if (k === 'h' || k === 'H') return { accion: 'ayuda' };
    if (k === 'Escape') return { accion: 'escape' };
    return null;
  }

  // Instante (en tiempo de reproducción) de la marca anterior (-1) o siguiente (1) a t; sin marca, el principio o el final.
  // Las marcas a menos de 0,05 s de t no cuentan: es en la que ya está.
  function saltoMarca(marcas, t, sentido, dur) {
    if (sentido < 0) { const m = marcas.filter(x => x < t - 0.05); return m.length ? m[m.length - 1] : 0; }
    const m = marcas.find(x => x > t + 0.05);
    return m === undefined ? dur : m;
  }

  const Teclado = { accionDeTecla, saltoMarca };
  if (typeof module !== 'undefined' && module.exports) module.exports = Teclado;
  else window.Teclado = Teclado;
})();
