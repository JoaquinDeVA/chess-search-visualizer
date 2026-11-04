// Panel de cifras y tablero 2D. Script clásico: window.crearPanel.
(function () {
  'use strict';

  const PIEZAS = {
    // las blancas usan también el glifo relleno (♚…), pintado de blanco: se leen mejor sobre el tablero
    K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
  };
  const fmt = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
  const num = n => fmt.format(n);
  const dec = (x, d) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

  // Jugada en notación española (C caballo, A alfil, T torre, D dama, R rey): Nxb5 -> Cxb5.
  // En SAN solo las piezas van en mayúscula; las columnas van en minúscula y O-O no cambia.
  const LETRA_ES = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };
  const sanEs = san => san.replace(/[NBRQK]/g, l => LETRA_ES[l]);

  // Casilla "e4" -> índice 0..63 con a8 = 0
  const casilla = s => (8 - Number(s[1])) * 8 + (s.charCodeAt(0) - 97);

  function crearPanel(raiz, tableroEl) {
    tableroEl = tableroEl || document.getElementById('tablero');
    raiz.innerHTML =
      '<h1></h1>' +
      // cada fila lleva una muestra del color con que el árbol pinta esos nodos: hace de leyenda
      '<div class="fila"><span><i class="muestra m-eval"></i>Posiciones evaluadas</span><b data-k="eval"></b></div>' +
      '<div class="fila"><span>Tiempo de búsqueda</span><b data-k="tiempo"></b></div>' +
      '<div class="reloj"><div></div></div>' +
      '<div class="fila"><span>Profundidad</span><b data-k="prof"></b></div>' +
      '<div class="fila"><span><i class="muestra m-quies"></i>Capturas extra (quiescencia)</span><b data-k="quies"></b></div>' +
      '<div class="fila"><span><i class="muestra m-poda"></i>Ramas podadas</span><b data-k="podas"></b></div>' +
      '<div class="fila"><span><i class="muestra m-tabla"></i>Ya analizadas (tabla)</span><b data-k="tabla"></b></div>' +
      '<div class="fila final"><span><i class="muestra m-final"></i>En las tablas de finales</span><b data-k="finales"></b></div>' +
      '<div class="fila nula"><span><i class="muestra m-nula"></i>Pasando el turno (null move)</span><b data-k="nulas"></b></div>' +
      '<div class="pie">Sin podas habría mirado: <b data-k="sinpoda"></b> posiciones</div>' +
      '<div class="pie completa" data-k="completa"></div>' +
      '<div class="juega" data-k="juega"></div>';
    const q = k => raiz.querySelector('[data-k="' + k + '"]');
    const titulo = raiz.querySelector('h1');
    const barra = raiz.querySelector('.reloj div');
    const pie = raiz.querySelector('.pie');
    tableroEl.innerHTML = '<div class="rejilla"></div>';
    const rejilla = tableroEl.firstChild;
    const celdas = [];
    for (let i = 0; i < 64; i++) {
      const d = document.createElement('div');
      d.className = 'casilla ' + (((i >> 3) + (i & 7)) % 2 === 0 ? 'clara' : 'oscura');
      rejilla.appendChild(d);
      celdas.push(d);
    }
    let fenPintado = null, jugadaPintada = null;

    return {
      pintar(grabacion, c, tReal) {
        const m = grabacion.meta;
        const total = m.tiempo_real_s;
        const fin = tReal >= total;
        titulo.textContent = m.etiqueta;
        q('eval').textContent = num(c.evaluados);
        // la referencia es el presupuesto («le daban 3 s»); la barra mide contra el mayor de los dos
        const escala = Math.max(total, m.presupuesto_s || 0);
        q('tiempo').textContent = dec(Math.min(tReal, total), 1) + ' s (le daban ' + dec(m.presupuesto_s, 0) + ' s)';
        barra.style.width = Math.min(100, 100 * tReal / escala) + '%';
        const it = m.iteraciones.find(x => x.profundidad === c.iteracion);
        const interrumpida = it && it.interrumpida;
        q('prof').innerHTML = c.iteracion + (c.iteracion === 1 ? ' jugada' : ' jugadas') +
          (interrumpida ? ' <span class="aviso">(interrumpida)</span>' : '');
        q('quies').textContent = num(c.quiescencia);
        q('podas').textContent = num(c.podas);
        q('tabla').textContent = num(c.tabla);
        q('finales').textContent = num(c.finales);
        q('finales').parentNode.style.display = m.extras === false ? 'none' : '';   // el bot del curso no las tenía
        q('nulas').textContent = num(c.nulas);
        q('nulas').parentNode.style.display = m.busqueda_completa ? '' : 'none';   // solo el motor en Rust la usa
        // el árbol grabado es un trozo de la búsqueda: la completa, con todo el tiempo, va aparte
        const bc = m.busqueda_completa;
        q('completa').innerHTML = bc ? 'Con los ' + dec(m.presupuesto_s, 0) + ' s enteros: <b>' + num(bc.nodos) +
          '</b> posiciones, ' + bc.profundidad + ' jugadas' : '';
        q('completa').style.display = bc && fin ? '' : 'none';
        q('sinpoda').textContent = (m.sin_poda_estimado ? 'unos ' : '') + num(m.sin_poda);   // más allá de 5 plies, extrapolado
        // solo al final y solo si es mayor que lo evaluado; si no, diría lo contrario de lo que se quiere mostrar
        pie.style.display = fin && m.sin_poda > c.evaluados ? '' : 'none';
        q('juega').textContent = fin ? 'Juega: ' + sanEs(m.jugada.san) : '';
      },

      // Dibuja el tablero de un FEN y marca origen y destino de la jugada (UCI), si la hay.
      tablero(fen, jugadaUci) {
        if (fen === fenPintado && jugadaUci === jugadaPintada) return;
        fenPintado = fen; jugadaPintada = jugadaUci;
        const cuerpo = fen.split(' ')[0];
        let i = 0;
        for (const ch of cuerpo) {
          if (ch === '/') continue;
          if (ch >= '1' && ch <= '8') {
            for (let k = 0; k < Number(ch); k++, i++) { celdas[i].textContent = ''; celdas[i].classList.remove('pieza-b'); }
          } else {
            celdas[i].textContent = PIEZAS[ch] + '\uFE0E';   // selector de texto: nunca emoji en color
            celdas[i].classList.toggle('pieza-b', ch === ch.toUpperCase());
            i++;
          }
        }
        const marcadas = jugadaUci ? [casilla(jugadaUci.slice(0, 2)), casilla(jugadaUci.slice(2, 4))] : [];
        celdas.forEach((d, k) => d.classList.toggle('marca', marcadas.includes(k)));
      },
    };
  }

  window.crearPanel = crearPanel;
})();
