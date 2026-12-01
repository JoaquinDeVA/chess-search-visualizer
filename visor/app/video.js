// Modo vídeo: reproduce el guion (guion.js) en bucle sobre dos escenas, una por grabación, para grabarlo.
// ?t=<s> congela la página en ese instante. Script clásico: window.iniciarVideo.
(function () {
  'use strict';

  function iniciarVideo() {
    const G = window.GRABACIONES;
    const congelado = new URLSearchParams(location.search).get('t');
    const contenedor = document.getElementById('escenas');
    const velo = document.getElementById('velo');
    const titulo = document.querySelector('#rotulo h1'), subtitulo = document.querySelector('#rotulo p');
    const resumenEl = document.getElementById('resumen');
    const tableroEl = document.getElementById('tablero-video');
    const tablero = Tablero.crear(tableroEl);
    // flecha de la jugada elegida (aún sin hacer) sobre la rejilla, en coordenadas de casilla (0..8)
    const rejilla = tableroEl.querySelector('.rejilla');
    rejilla.insertAdjacentHTML('beforeend',
      '<svg class="flecha" viewBox="0 0 8 8"><defs><marker id="punta" viewBox="0 0 4 4" refX="2" refY="2" markerWidth="2.4" markerHeight="2.4" orient="auto">' +
      '<path d="M0,0 L4,2 L0,4 z"/></marker></defs><line marker-end="url(#punta)"/></svg>');
    const flecha = rejilla.querySelector('.flecha'), flechaLinea = flecha.querySelector('line');
    const centro = sq => [(sq.charCodeAt(0) - 97) + 0.5, 8 - Number(sq[1]) + 0.5];
    const secuencia = document.getElementById('secuencia');

    // una capa por grabación, visibles por turno (visibility, no display: el lienzo conserva su tamaño)
    const vistas = {};
    for (const nombre of ['v4', 'opera11']) {
      const capa = document.createElement('div');
      capa.className = 'capa';
      contenedor.appendChild(capa);
      const grab = G[nombre];
      vistas[nombre] = { capa, grab, escena: crearEscena(capa, grab, { vista: 'v4' }), reloj: Arbol.reloj(grab, 1) };
    }

    const r = Guion.resumen([G.v4.meta, G.opera11.meta]);
    resumenEl.innerHTML =
      r.lineas.map(l => '<div class="fila"><b>' + l.jugada + '</b><span>' + l.texto.replace(/[\d.,]+( millones)?/g, '<em>$&</em>') + '</span></div>').join('') +
      '<div class="extra podas">' + r.podas + '</div><div class="extra estimado">' + r.sinPoda + '</div>';

    let t0 = null, previstaPintada, secuenciaPintada;
    function pintar(ahora) {
      if (t0 === null) t0 = ahora;
      // window.tVideo (s) lo fija un script que exporta fotograma a fotograma; ?t= congela; si no, reloj real
      const t = window.tVideo ?? (congelado !== null ? Number(congelado) : (ahora - t0) / 1000);
      const e = Guion.estado(t);
      let cuenta = '';
      for (const [nombre, v] of Object.entries(vistas)) {
        const activa = nombre === e.escena;
        v.capa.style.visibility = activa ? 'visible' : 'hidden';
        if (!activa) continue;
        const total = v.grab.meta.tiempo_real_s;
        const n = v.reloj.visibles(e.progreso * total);
        v.escena.mostrarHasta(n);
        if (e.cuenta) cuenta = ' · profundidad ' + (n > 0 ? v.grab.nodos.iter[n - 1] : 0) + ' · ' + Guion.fmt.format(n) + ' posiciones';
        v.escena.iluminarLinea(e.linea || e.progreso >= 1);
        v.escena.recorrido(e.progreso, v.escena.info.radio);
        v.escena.actualizar(1 / 60);
      }
      velo.classList.toggle('activo', e.atenuar);
      titulo.textContent = e.titulo;
      subtitulo.textContent = (e.subtitulo || '') + cuenta;
      subtitulo.hidden = !e.subtitulo;
      resumenEl.hidden = !e.resumen;
      tableroEl.classList.toggle('oculto', e.resumen);   // la tarjeta ya dice la secuencia y taparía el tablero
      secuencia.classList.toggle('oculto', e.resumen);
      tablero.pintar(e.fen, e.jugada);
      if (e.prevista !== previstaPintada) {
        previstaPintada = e.prevista;
        flecha.classList.toggle('activa', !!e.prevista);
        if (e.prevista) {
          const [x1, y1] = centro(e.prevista.slice(0, 2)), [x2, y2] = centro(e.prevista.slice(2, 4));
          flechaLinea.setAttribute('x1', x1); flechaLinea.setAttribute('y1', y1);
          flechaLinea.setAttribute('x2', x2 - (x2 - x1) * 0.12); flechaLinea.setAttribute('y2', y2 - (y2 - y1) * 0.12);
        }
      }
      const sec = e.jugadas.join(' ');
      if (sec !== secuenciaPintada) {
        secuenciaPintada = sec;
        secuencia.innerHTML = e.jugadas.map((j, i) => '<span' + (i === e.jugadas.length - 1 ? ' class="ultima"' : '') + '>' + j + '</span>').join(' ');
      }
      requestAnimationFrame(pintar);
    }
    // el reloj arranca cuando las dos escenas pueden dibujar (sin GPU, rótulos y tablero siguen en marcha)
    Promise.all(Object.values(vistas).map(v => v.escena.listo)).catch(window.avisarError).then(() => requestAnimationFrame(pintar));
  }

  window.iniciarVideo = iniciarVideo;
})();
