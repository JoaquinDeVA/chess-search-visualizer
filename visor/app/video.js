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
    const tablero = Tablero.crear(document.getElementById('tablero-video'));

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
      r.lineas.map(l => '<div class="fila"><b>' + l.jugada + '</b><span>' + l.texto + '</span></div>').join('') +
      '<div class="extra">' + r.podas + '</div><div class="extra estimado">' + r.sinPoda + '</div>';

    let t0 = null;
    function pintar(ahora) {
      if (t0 === null) t0 = ahora;
      const t = congelado !== null ? Number(congelado) : (ahora - t0) / 1000;
      const e = Guion.estado(t);
      for (const [nombre, v] of Object.entries(vistas)) {
        const activa = nombre === e.escena;
        v.capa.style.visibility = activa ? 'visible' : 'hidden';
        if (!activa) continue;
        const total = v.grab.meta.tiempo_real_s;
        v.escena.mostrarHasta(v.reloj.visibles(e.progreso * total));
        v.escena.iluminarLinea(e.linea || e.progreso >= 1);
        v.escena.recorrido(e.progreso, v.escena.info.radio);
        v.escena.actualizar(1 / 60);
      }
      velo.classList.toggle('activo', e.atenuar);
      titulo.textContent = e.titulo;
      subtitulo.textContent = e.subtitulo || '';
      subtitulo.hidden = !e.subtitulo;
      resumenEl.hidden = !e.resumen;
      tablero.pintar(e.fen, e.jugada);
      requestAnimationFrame(pintar);
    }
    // el reloj arranca cuando las dos escenas pueden dibujar (sin GPU, rótulos y tablero siguen en marcha)
    Promise.all(Object.values(vistas).map(v => v.escena.listo)).catch(window.avisarError).then(() => requestAnimationFrame(pintar));
  }

  window.iniciarVideo = iniciarVideo;
})();
