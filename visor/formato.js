// Texto del panel: cifras en español, jugadas, tarjeta de un nodo y lista de jugadas (HTML). Sin DOM ni GPU.
// Script clásico: window.Formato / module.exports.
(function () {
  'use strict';

  const Paleta = typeof module !== 'undefined' && module.exports ? global.Paleta : window.Paleta;
  const fmt = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
  const num = n => fmt.format(n);
  const dec = (x, d) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  // Cifras enormes en palabras, que se leen de un vistazo: 196.697.745.533.025 -> «197 billones de».
  // Si es estimada lleva delante «unos» (billones) o «unas» (posiciones).
  const grande = (n, aprox) => n >= 1e12 ? (aprox ? 'unos ' : '') + num(Math.round(n / 1e12)) + ' billones de'
    : n >= 1e9 ? (aprox ? 'unos ' : '') + num(Math.round(n / 1e9)) + ' mil millones de'
    : (aprox ? 'unas ' : '') + num(n);

  // Jugada en notación española (C caballo, A alfil, T torre, D dama, R rey): Nxb5 -> Cxb5.
  // En SAN solo las piezas van en mayúscula; las columnas van en minúscula y O-O no cambia.
  const LETRA_ES = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };
  const sanEs = san => san.replace(/[NBRQK]/g, l => LETRA_ES[l]);

  const CLASES = {
    raiz: 'Posición de partida', terminal: 'Fin de partida', nula: 'Prueba de pasar el turno',
    final: 'Final de hasta 5 piezas (tabla de finales)', quiescencia: 'Captura revisada a fondo', tabla: 'Ya vista por otro camino',
    rfp: 'Valorada de un vistazo', corta: 'Mirada menos a fondo', evaluada: 'Posición valorada',
    abierta: 'Se abre para mirar más allá',
  };
  const esc = t => String(t).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));

  // Líneas de la tarjeta de un nodo (salida de Arbol.describir), en HTML. `enLinea`: es de la línea elegida.
  function textoNodo(d, enLinea) {
    const jugada = d.clase === 'raiz' ? '' : d.uci ? (d.pieza ? d.pieza + ' ' : '') + d.uci.slice(0, 2) + ' → ' + d.uci.slice(2, 4) : 'Pasa el turno';
    const l = [];
    if (jugada) l.push('<b>' + esc(jugada) + '</b>');
    l.push(CLASES[d.clase]);
    if (d.ply > 0) l.push('A ' + d.ply + (d.ply === 1 ? ' jugada' : ' jugadas') + ' de la posición de partida');
    if (d.valor !== null) l.push('Valoración: <b>' + dec(d.valor, 2) + '</b> (de 0 a 1)');
    if (d.descartadas > 0) {
      l.push('Descartó ' + d.descartadas + ' de ' + d.legales + ' jugadas' + (d.futiles > 0 ? ' (' + d.futiles + ' por futility)' : ''));
    }
    if (enLinea) l.push('En la línea elegida');
    return l.map(x => '<div>' + x + '</div>').join('');
  }

  // Nombre corto de una jugada (salida de Arbol.describir): «Caballo c3 → b5».
  function etiquetaJugada(d) {
    return d.clase === 'raiz' ? 'Raíz' : d.uci ? (d.pieza ? d.pieza + ' ' : '') + d.uci.slice(0, 2) + ' → ' + d.uci.slice(2, 4) : 'Pasa el turno';
  }
  const rgb = c => 'rgb(' + c.map(x => Math.round(255 * x)).join(',') + ')';

  // Migas desde la raíz y lista de las jugadas siguientes (las más trabajadas primero), en HTML.
  // datos = { camino: [{ g, d }], filas: [{ g, d, nodos, enLinea }] } (d: Arbol.describir).
  function htmlJugadas(datos) {
    const migas = ['<button data-g="-1">Raíz</button>']
      .concat(datos.camino.slice(1).map(m => '<button data-g="' + m.g + '">' + esc(etiquetaJugada(m.d)) + '</button>'));
    const filas = datos.filas.map(f =>
      '<button class="jug' + (f.enLinea ? ' linea' : '') + '" data-g="' + f.g + '"><i class="muestra" style="background:' + rgb(Paleta.colorEval(f.d.valor)) + '"></i>' +
      '<span>' + esc(etiquetaJugada(f.d)) + '</span><b>' + num(f.nodos) + '</b></button>').join('');
    return '<div class="migas">' + migas.join(' › ') + '</div>' +
      '<div class="cab"><span>' + (datos.camino.length ? 'Siguiente jugada' : 'Elige una jugada') + '</span><span>posiciones</span></div>' +
      '<div class="lista">' + (filas || '<div class="vacia">No miró más allá</div>') + '</div>';
  }

  const Formato = { num, dec, grande, sanEs, esc, rgb, CLASES, textoNodo, etiquetaJugada, htmlJugadas };
  if (typeof module !== 'undefined' && module.exports) module.exports = Formato;
  else window.Formato = Formato;
})();
