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
  // Cifras enormes en palabras, que se leen de un vistazo: 196.697.745.533.025 -> «197 billones de».
  // Si es estimada lleva delante «unos» (billones) o «unas» (posiciones).
  const grande = (n, aprox) => n >= 1e12 ? (aprox ? 'unos ' : '') + num(Math.round(n / 1e12)) + ' billones de'
    : n >= 1e9 ? (aprox ? 'unos ' : '') + num(Math.round(n / 1e9)) + ' mil millones de'
    : (aprox ? 'unas ' : '') + num(n);

  // Jugada en notación española (C caballo, A alfil, T torre, D dama, R rey): Nxb5 -> Cxb5.
  // En SAN solo las piezas van en mayúscula; las columnas van en minúscula y O-O no cambia.
  const LETRA_ES = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };
  const sanEs = san => san.replace(/[NBRQK]/g, l => LETRA_ES[l]);

  // Casilla "e4" -> índice 0..63 con a8 = 0
  // tipos de nodo que trae cada grabación (se calcula una vez)
  const tiposDe = new WeakMap();

  const casilla = s => (8 - Number(s[1])) * 8 + (s.charCodeAt(0) - 97);

  const CLASES = {
    raiz: 'Posición de partida', terminal: 'Fin de partida', nula: 'Prueba de pasar el turno',
    final: 'Final de una base de datos', quiescencia: 'Captura revisada a fondo', tabla: 'Ya vista por otro camino',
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

  function crearPanel(raiz, tableroEl, jugadasEl) {
    tableroEl = tableroEl || document.getElementById('tablero');
    raiz.innerHTML =
      '<h1></h1>' +
      // cada fila lleva una muestra del color con que el árbol pinta esos nodos: hace de leyenda
      '<div class="fila"><span><i class="muestra m-eval"></i>Posiciones valoradas</span><b data-k="eval"></b></div>' +
      '<div class="fila"><span>Tiempo pensando</span><b data-k="tiempo"></b></div>' +
      '<div class="reloj"><div></div></div>' +
      '<div class="fila"><span>Mira por delante</span><b data-k="prof"></b></div>' +
      '<div class="fila"><span><i class="muestra m-quies"></i>Capturas revisadas a fondo</span><b data-k="quies"></b></div>' +
      '<div class="fila"><span><i class="muestra m-poda"></i>Jugadas descartadas</span><b data-k="podas"></b></div>' +
      '<div class="fila sub"><span><i class="muestra m-poda-fut"></i>Saltadas sin mirar (futility)</span><b data-k="futiles"></b></div>' +
      '<div class="fila"><span><i class="muestra m-tabla"></i>Ya vistas por otro camino</span><b data-k="tabla"></b></div>' +
      '<div class="fila final"><span><i class="muestra m-final"></i>Finales de una base de datos</span><b data-k="finales"></b></div>' +
      '<div class="fila nula"><span><i class="muestra m-nula"></i>Pruebas de pasar el turno</span><b data-k="nulas"></b></div>' +
      '<div class="fila"><span><i class="muestra m-rfp"></i>Valoradas de un vistazo</span><b data-k="rfp"></b></div>' +
      '<div class="fila"><span><i class="muestra m-corta"></i>Miradas menos a fondo</span><b data-k="cortas"></b></div>' +
      '<div class="pie" style="display:none">Sin descartar nada habría mirado <b data-k="sinpoda"></b> posiciones</div>' +
      '<div class="pie completa" data-k="completa"></div>' +
      '<div class="juega"><i class="muestra m-linea"></i><span data-k="juega"></span></div>';
    const q = k => raiz.querySelector('[data-k="' + k + '"]');
    const titulo = raiz.querySelector('h1');
    const barra = raiz.querySelector('.reloj div');
    const pie = raiz.querySelector('.pie');
    const juega = raiz.querySelector('.juega');
    tableroEl.innerHTML = '<div class="rejilla"></div><div class="nodo" hidden></div>';
    const rejilla = tableroEl.firstChild, nodoEl = tableroEl.lastChild;
    const celdas = [];
    for (let i = 0; i < 64; i++) {
      const d = document.createElement('div');
      d.className = 'casilla ' + (((i >> 3) + (i & 7)) % 2 === 0 ? 'clara' : 'oscura');
      rejilla.appendChild(d);
      celdas.push(d);
    }
    let fenPintado = null, jugadaPintada = null;
    let elegir = null;
    if (jugadasEl) {
      jugadasEl.hidden = true;
      // este bloque no es del lienzo: su ratón no debe girar la cámara ni enfocar el nodo que haya debajo
      for (const ev of ['pointerdown', 'pointerup', 'mousemove', 'wheel']) jugadasEl.addEventListener(ev, e => e.stopPropagation());
      jugadasEl.addEventListener('click', e => {
        const b = e.target.closest('button[data-g]');
        if (b && elegir) { elegir(Number(b.dataset.g)); b.blur(); }
      });
    }

    return {
      // Rama enfocada: migas desde la raíz y lista de las jugadas siguientes, las más trabajadas primero.
      // datos = { camino: [{ g, d }], filas: [{ g, d, nodos, enLinea }] } (d: Arbol.describir); null la oculta.
      // alElegir(g) recibe el nodo pulsado (-1: la raíz, todo el árbol).
      jugadas(datos, alElegir) {
        if (!jugadasEl) return;
        elegir = alElegir;
        jugadasEl.hidden = !datos;
        if (!datos) { jugadasEl.innerHTML = ''; return; }
        const migas = ['<button data-g="-1">Raíz</button>']
          .concat(datos.camino.slice(1).map(m => '<button data-g="' + m.g + '">' + esc(etiquetaJugada(m.d)) + '</button>'));
        const filas = datos.filas.map(f =>
          '<button class="jug' + (f.enLinea ? ' linea' : '') + '" data-g="' + f.g + '"><i class="muestra" style="background:' + rgb(Arbol.colorEval(f.d.valor)) + '"></i>' +
          '<span>' + esc(etiquetaJugada(f.d)) + '</span><b>' + num(f.nodos) + '</b></button>').join('');
        jugadasEl.innerHTML = '<div class="migas">' + migas.join(' › ') + '</div>' +
          '<div class="cab"><span>' + (datos.camino.length ? 'Siguiente jugada' : 'Elige una jugada') + '</span><span>posiciones</span></div>' +
          '<div class="lista">' + (filas || '<div class="vacia">No miró más allá</div>') + '</div>';
        const activa = jugadasEl.querySelector('.migas button:last-child');
        if (activa) activa.classList.add('aqui');
      },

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
          (interrumpida ? ' <span class="aviso">(a medias)</span>' : '');
        q('quies').textContent = num(c.quiescencia);
        q('podas').textContent = num(c.podas);
        q('futiles').textContent = num(c.futiles);
        q('futiles').parentNode.style.display = grabacion.nodos.futiles ? '' : 'none';   // solo las grabaciones de Rust v4 la registran
        q('tabla').textContent = num(c.tabla);
        q('finales').textContent = num(c.finales);
        q('finales').parentNode.style.display = m.extras === false ? 'none' : '';   // el bot del curso no las tenía
        q('nulas').textContent = num(c.nulas);
        q('nulas').parentNode.style.display = m.busqueda_completa ? '' : 'none';   // solo el motor en Rust la usa
        // RFP, LMR e IIR solo están en Rust v4: en las grabaciones sin esos nodos la fila no sale
        if (!tiposDe.has(grabacion)) tiposDe.set(grabacion, new Set(grabacion.nodos.tipo));
        const tipos = tiposDe.get(grabacion);
        q('rfp').textContent = num(c.rfp);
        q('rfp').parentNode.style.display = tipos.has(6) ? '' : 'none';
        q('cortas').textContent = num(c.cortas);
        q('cortas').parentNode.style.display = tipos.has(5) || tipos.has(7) ? '' : 'none';
        // el árbol grabado es un trozo de la búsqueda: la completa, con todo el tiempo, va aparte
        const bc = m.busqueda_completa;
        q('completa').innerHTML = bc ? 'Con los ' + dec(m.presupuesto_s, 0) + ' s enteros: <b>' + num(bc.nodos) +
          '</b> posiciones, ' + bc.profundidad + ' jugadas' : '';
        q('completa').style.display = bc && fin ? '' : 'none';
        q('sinpoda').textContent = grande(m.sin_poda, m.sin_poda_estimado);   // más allá de 5 plies, extrapolado
        // solo al final y solo si es mayor que lo evaluado; si no, diría lo contrario de lo que se quiere mostrar
        pie.style.display = fin && m.sin_poda > c.evaluados ? '' : 'none';
        q('juega').textContent = fin ? 'Juega ' + sanEs(m.jugada.san) : '';
        juega.style.visibility = fin ? '' : 'hidden';
      },

      // Tarjeta bajo el tablero con lo que es un nodo (Arbol.describir); null la oculta.
      nodo(descripcion, enLinea) {
        nodoEl.hidden = !descripcion;
        const html = descripcion ? textoNodo(descripcion, enLinea) : '';
        if (nodoEl.innerHTML !== html) nodoEl.innerHTML = html;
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
