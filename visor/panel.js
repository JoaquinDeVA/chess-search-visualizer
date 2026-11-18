// Panel de cifras, tablero 2D y lista de jugadas de una grabación. Script clásico: window.crearPanel.
(function () {
  'use strict';

  const { num, dec, grande, sanEs, esc, htmlJugadas } = window.Formato;

  // nombre: la grabación que muestra el panel; sus técnicas (catalogo.js) deciden las filas
  function crearPanel(raiz, tableroEl, jugadasEl, nombre) {
    const tecnicas = Catalogo.tecnicasDe(nombre);
    tableroEl = tableroEl || document.getElementById('tablero');
    raiz.innerHTML =
      '<h1></h1>' +
      // cada fila lleva una muestra del color con que el árbol pinta esos nodos: hace de leyenda
      '<div class="fila"><span><i class="muestra m-eval"></i>Posiciones valoradas</span><b data-k="eval"></b></div>' +
      '<div class="fila"><span>Tiempo pensando</span><b data-k="tiempo"></b></div>' +
      '<div class="reloj"><div></div></div>' +
      '<div class="fila"><span>Mira por delante</span><b data-k="prof"></b></div>' +
      '<div class="fila"><span><i class="muestra m-poda"></i>Jugadas descartadas</span><b data-k="podas"></b></div>' +
      // el resto de filas salen de las técnicas de la grabación (catalogo.js): una grabación no muestra lo que no tenía
      tecnicas.map(t => '<div class="fila' + (t.sub ? ' sub' : '') + '"><span><i class="muestra ' + t.muestra + '"></i>' + t.fila + '</span><b data-k="' + t.clave + '"></b></div>').join('') +
      '<div class="pie" style="display:none">Sin descartar nada habría mirado <b data-k="sinpoda"></b> posiciones</div>' +
      '<div class="pie completa" data-k="completa"></div>' +
      '<div class="juega"><i class="muestra m-linea"></i><span data-k="juega"></span></div>';
    const q = k => raiz.querySelector('[data-k="' + k + '"]');
    const titulo = raiz.querySelector('h1');
    const barra = raiz.querySelector('.reloj div');
    const pie = raiz.querySelector('.pie');
    const juega = raiz.querySelector('.juega');
    const tablero = Tablero.crear(tableroEl);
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
        jugadasEl.innerHTML = htmlJugadas(datos);
        const activa = jugadasEl.querySelector('.migas button:last-child');
        if (activa) activa.classList.add('aqui');
      },

      pintar(grabacion, c, tReal) {
        const m = grabacion.meta;
        const total = m.tiempo_real_s;
        const fin = tReal >= total;
        titulo.textContent = Catalogo.CATALOGO[m.nombre].etiqueta;
        q('eval').textContent = num(c.evaluados);
        // la referencia es el presupuesto («le daban 3 s»); la barra mide contra el mayor de los dos
        const escala = Math.max(total, m.presupuesto_s || 0);
        q('tiempo').textContent = dec(Math.min(tReal, total), 1) + ' s (le daban ' + dec(m.presupuesto_s, 0) + ' s)';
        barra.style.width = Math.min(100, 100 * tReal / escala) + '%';
        const it = m.iteraciones.find(x => x.profundidad === c.iteracion);
        const interrumpida = it && it.interrumpida;
        q('prof').innerHTML = c.iteracion + (c.iteracion === 1 ? ' jugada' : ' jugadas') +
          (interrumpida ? ' <span class="aviso">(a medias)</span>' : '');
        q('podas').textContent = num(c.podas);
        for (const t of tecnicas) q(t.clave).textContent = num(c[t.clave]);
        // el árbol grabado es un trozo de la búsqueda: la completa, con todo el tiempo, va aparte
        const bc = m.busqueda_completa;
        q('completa').innerHTML = bc ? 'Búsqueda completa (' + dec(bc.tiempo_s, 1) + ' s): <b>' + num(bc.nodos) +
          '</b> posiciones, ' + bc.profundidad + ' jugadas' : '';
        q('completa').style.display = bc && fin ? '' : 'none';
        q('sinpoda').textContent = grande(m.sin_poda, m.sin_poda_estimado);   // más allá de 5 plies, extrapolado
        // solo al final y solo si es mayor que lo evaluado; si no, diría lo contrario de lo que se quiere mostrar
        pie.style.display = fin && m.sin_poda > c.evaluados ? '' : 'none';
        q('juega').textContent = fin ? 'Juega ' + sanEs(m.jugada.san) : '';
        juega.style.visibility = fin ? '' : 'hidden';
      },

      // Tarjeta bajo el tablero con lo que es un nodo (Arbol.describir); null la oculta.
      nodo: tablero.nodo,

      // Dibuja el tablero de un FEN y marca origen y destino de la jugada (UCI), si la hay.
      tablero: tablero.pintar,
    };
  }

  window.crearPanel = crearPanel;
})();
