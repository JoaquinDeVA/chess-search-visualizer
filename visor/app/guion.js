// Guion del modo vídeo: qué se ve en cada instante del bucle (escena, avance de la búsqueda, tablero, rótulos y
// resumen). Función pura del tiempo, sin DOM ni GPU. Script clásico: window.Guion / module.exports.
// Partida de la Ópera: 10.Cxb5 (grabación v4), 10…cxb5 sin búsqueda, 11.Axb5+ (grabación opera11).
(function () {
  'use strict';

  const DURACION = 19;   // s de un bucle
  // posiciones de la partida (calculadas con python-chess desde la FEN de v4.js)
  const FEN = {
    jugada10: 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10',
    trasCxb5: 'rn2kb1r/p3qppp/2p2n2/1N2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 10',
    jugada11: 'rn2kb1r/p3qppp/5n2/1p2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R w KQkq - 0 11',
    trasAxb5: 'rn2kb1r/p3qppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 11',
  };
  const TITULO = 'Partida de la Ópera (Morphy, 1858)';
  const J10 = '10.Cxb5', R10 = 'cxb5', J11 = '11.Axb5+';

  // Tramos en orden: [inicio, fin) en s. `busca` reparte el avance de la búsqueda (0..1) por el tramo y pide la
  // cuenta en vivo; `prevista` es la jugada elegida, aún sin hacer; `jugadas`, la secuencia ya jugada.
  const TRAMOS = [
    { fin: 1, escena: 'opera11', progreso: 1, atenuar: true, fen: FEN.jugada10, jugada: 'b7b5', jugadas: [], sub: 'Mi motor de ajedrez en Rust, con blancas' },
    { fin: 6, escena: 'v4', busca: true, fen: FEN.jugada10, jugada: 'b7b5', jugadas: [], sub: 'Jugada 10' },
    { fin: 7, escena: 'v4', progreso: 1, linea: true, fen: FEN.jugada10, jugada: 'b7b5', prevista: 'c3b5', jugadas: [], sub: 'Elige ' + J10 },
    { fin: 8, escena: 'v4', progreso: 1, linea: true, fen: FEN.trasCxb5, jugada: 'c3b5', jugadas: [J10], sub: J10 + ', la jugada de Morphy' },
    { fin: 9, escena: 'v4', progreso: 1, linea: true, fen: FEN.jugada11, jugada: 'c6b5', jugadas: [J10, R10], sub: 'Las negras responden 10…cxb5' },
    { fin: 14, escena: 'opera11', busca: true, fen: FEN.jugada11, jugada: 'c6b5', jugadas: [J10, R10], sub: 'Jugada 11' },
    { fin: 15, escena: 'opera11', progreso: 1, linea: true, fen: FEN.jugada11, jugada: 'c6b5', prevista: 'c4b5', jugadas: [J10, R10], sub: 'Elige ' + J11 },
    { fin: 16, escena: 'opera11', progreso: 1, linea: true, fen: FEN.trasAxb5, jugada: 'c4b5', jugadas: [J10, R10, J11], sub: J11 + ', también como Morphy' },
    { fin: DURACION, escena: 'opera11', progreso: 1, atenuar: true, resumen: true, fen: FEN.trasAxb5, jugada: 'c4b5', jugadas: [J10, R10, J11], sub: null },
  ];

  // Estado en el instante t (s; se repite cada DURACION).
  function estado(t) {
    const tt = ((t % DURACION) + DURACION) % DURACION;
    let inicio = 0;
    for (const tr of TRAMOS) {
      if (tt < tr.fin) {
        return {
          escena: tr.escena,
          progreso: tr.busca ? (tt - inicio) / (tr.fin - inicio) : tr.progreso,
          linea: !!tr.linea, atenuar: !!tr.atenuar, resumen: !!tr.resumen, cuenta: !!tr.busca,
          fen: tr.fen, jugada: tr.jugada, prevista: tr.prevista || null, jugadas: tr.jugadas,
          titulo: TITULO, subtitulo: tr.sub,
        };
      }
      inicio = tr.fin;
    }
  }

  const fmt = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
  const dec = (x, d) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const millones = n => dec(n / 1e6, n < 1e7 ? 2 : 1) + ' millones';
  // cifra enorme con dos cifras significativas, en palabras: 2,6·10²² -> «26.000 trillones»
  function enorme(n) {
    const [div, nombre] = n >= 1e18 ? [1e18, 'trillones'] : n >= 1e12 ? [1e12, 'billones'] : [1e6, 'millones'];
    const x = n / div, e = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1));
    return fmt.format(Math.round(x / e) * e) + ' ' + nombre;
  }

  // Líneas del resumen final a partir de `meta` de las dos grabaciones, en orden de juego.
  function resumen(metas) {
    const jugadas = [J10, J11];
    const lineas = metas.map((m, i) => ({
      jugada: jugadas[i],
      texto: millones(m.nodos_reales) + ' de posiciones · profundidad ' + m.profundidad + ' · ' + dec(m.tiempo_real_s, 2) + ' s',
    }));
    const podas = metas.reduce((s, m) => s + m.podas_reales, 0);
    const sinPoda = metas.reduce((s, m) => s + m.sin_poda, 0);
    const estimado = metas.some(m => m.sin_poda_estimado);
    return {
      lineas,
      podas: millones(podas) + ' de ramas descartadas por el camino',
      sinPoda: 'Sin descartar nada: ' + (estimado ? 'unos ' : '') + enorme(sinPoda) + ' de posiciones' + (estimado ? ' (estimado)' : ''),
    };
  }

  const Guion = { DURACION, FEN, TRAMOS, estado, resumen, enorme, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = Guion;
  else window.Guion = Guion;
})();
