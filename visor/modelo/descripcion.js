// Qué es un nodo, con los mismos criterios que el color (paleta.js): lo que enseña la tarjeta. Script clásico: window.Descripcion / module.exports.
(function () {
  'use strict';

  const { uci, conEval, fen } = typeof module !== 'undefined' && module.exports ? require('./datos.js') : window.Datos;

  const PIEZAS = { p: 'Peón', n: 'Caballo', b: 'Alfil', r: 'Torre', q: 'Dama', k: 'Rey' };

  // Nombre de la pieza que hay en la casilla ("e4") de un FEN, o null si está vacía.
  function piezaEn(fenTxt, casilla) {
    const filas = fenTxt.split(' ')[0].split('/');
    let col = 0;
    for (const ch of filas[8 - Number(casilla[1])] || '') {
      if (ch >= '1' && ch <= '8') col += Number(ch);
      else { if (col === casilla.charCodeAt(0) - 97) return PIEZAS[ch.toLowerCase()]; col++; }
    }
    return null;
  }

  // Qué es el nodo g, con los mismos criterios que el color (paleta.js): lo que enseña la tarjeta.
  function describir(grabacion, g) {
    const c = grabacion.nodos, tipo = c.tipo[g];
    const abiertos = c.abiertos[g], legales = c.legales[g];
    const mov = uci(c, g);
    const ev = c.eval[g];
    const clase = c.ply[g] === 0 ? 'raiz' : tipo === 3 ? 'terminal' : tipo === 4 ? 'nula' : c.final && c.final[g] ? 'final'
      : tipo === 1 ? 'quiescencia' : tipo === 2 ? 'tabla' : tipo === 6 ? 'rfp' : tipo === 5 || tipo === 7 ? 'corta'
      : conEval(ev) ? 'evaluada' : 'abierta';
    return {
      clase, ply: c.ply[g], uci: mov,
      pieza: mov ? piezaEn(fen(grabacion, g), mov.slice(2, 4)) : null,
      valor: conEval(ev) ? ev : null,
      descartadas: abiertos > 0 ? Math.max(0, legales - abiertos) : 0, legales,
      futiles: c.futiles ? c.futiles[g] : 0,
    };
  }

  const Descripcion = { describir, piezaEn };
  if (typeof module !== 'undefined' && module.exports) module.exports = Descripcion;
  else window.Descripcion = Descripcion;
})();
