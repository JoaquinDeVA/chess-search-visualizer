// Banco de pruebas del render WebGPU: carga la grabación v4, sube todos los nodos una vez y deja mover la
// cámara, cambiar de iteración (←/→) y enfocar (clic). window.prueba.medir(s) mide fps recorriendo iteraciones y focos.
(async function () {
  'use strict';
  const info = document.getElementById('info'), lienzo = document.getElementById('lienzo');
  try {
    const grab = await Arbol.abrir(window.GRABACIONES.v4);
    const c = grab.nodos, arbol = Arbol.preparar(grab), iters = grab.meta.iteraciones, n = arbol.n;

    // disposición de cada iteración, una vez; todo por nodo global
    const t0 = performance.now();
    const pos = new Float32Array(3 * n);
    for (const it of iters) pos.set(Arbol.disponer(arbol, it.primero, it.ultimo), 3 * it.primero);
    const meta = new Uint32Array(n), color = new Uint32Array(n), poda = new Float32Array(n), futiles = new Float32Array(n);
    const ctxColor = Paleta.contexto(c, n);
    for (let g = 0; g < n; g++) { meta[g] = Empaquetado.empaquetar(c.ply[g], c.tipo[g], arbol.esLinea[g], 0); color[g] = Paleta.colorNodo(c, g, ctxColor); poda[g] = arbol.podas(g); futiles[g] = arbol.futiles(g); }
    const tPrep = performance.now() - t0;

    const render = await Render.crear(lienzo);
    render.subir({ pos, meta, color, padre: Int32Array.from(c.padre), poda, futiles });

    const estado = Estado.crear({ vista: 'v4', iteraciones: iters.length });
    const camara = Camara.crear();
    const ultima = iters[iters.length - 1];
    const ajustarCamara = () => {
      camara.aspecto = lienzo.clientWidth / Math.max(1, lienzo.clientHeight);
      camara.encuadrar(pos.subarray(3 * ultima.primero, 3 * (ultima.ultimo + 1)));
    };
    ajustarCamara();
    // al redimensionar solo se reencuadra si el usuario aún no ha movido la cámara
    let tocada = false;
    const reiniciar = () => { camara.yaw = 0.5; camara.pitch = 0.4; ajustarCamara(); tocada = false; pedir(); };
    window.addEventListener('resize', () => {
      if (tocada) camara.aspecto = lienzo.clientWidth / Math.max(1, lienzo.clientHeight); else ajustarCamara();
      pedir();
    });
    render.perdido.then(i => { info.textContent = 'Se perdió la GPU (' + (i.message || i.reason) + '). Recarga la página.'; });

    const rango = () => iters.find(i => i.profundidad === estado.get('iteracion'));
    let fundido = 1;
    estado.suscribir('iteracion', () => { fundido = 0; pedir(); });
    estado.suscribir('foco', () => pedir());
    const uniformes = () => {
      const r = rango(), f = estado.get('foco');
      let foco1 = -1;
      if (f >= 0) { foco1 = f + 1; while (foco1 <= r.ultimo && c.ply[foco1] > c.ply[f]) foco1++; }
      return { vp: camara.matriz(), primero: r.primero, cuenta: r.ultimo - r.primero + 1, visibles: r.ultimo + 1,
               plyMax: 99, foco0: f, foco1, fundido, corte: camara.corte() };
    };

    // ratón: arrastrar gira, mayús o botón derecho desplaza, rueda acerca, clic enfoca
    let arrastre = null;
    lienzo.addEventListener('pointerdown', e => { arrastre = { x: e.clientX, y: e.clientY, movido: 0, mover: e.shiftKey || e.button === 2 }; lienzo.setPointerCapture(e.pointerId); });
    lienzo.addEventListener('pointermove', e => {
      if (!arrastre) return;
      const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      arrastre.x = e.clientX; arrastre.y = e.clientY; arrastre.movido += Math.abs(dx) + Math.abs(dy); tocada = true;
      if (arrastre.mover) camara.desplazar(-2 * dx / lienzo.clientWidth, 2 * dy / lienzo.clientHeight);
      else camara.orbitar(-dx * 0.005, dy * 0.005);
      pedir();
    });
    lienzo.addEventListener('pointerup', async e => {
      const clic = arrastre && arrastre.movido < 4 && !arrastre.mover; arrastre = null;
      if (!clic) return;
      const g = await render.identificar(uniformes(), e.offsetX, e.offsetY);
      if (g >= 0) estado.enfocar(g);   // un clic en el vacío no suelta el foco: Esc
    });
    lienzo.addEventListener('pointercancel', () => { arrastre = null; });
    lienzo.addEventListener('contextmenu', e => e.preventDefault());
    // deltaMode: 0 píxeles, 1 líneas (Firefox), 2 páginas; ctrl es el gesto de pellizco del trackpad
    lienzo.addEventListener('wheel', e => {
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1) * (e.ctrlKey ? 10 : 1);
      camara.acercar(Math.exp(px * 0.001)); tocada = true; pedir(); e.preventDefault();
    }, { passive: false });
    window.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') estado.iteracion(estado.get('iteracion') + 1);
      if (e.key === 'ArrowLeft') estado.iteracion(estado.get('iteracion') - 1);
      if (e.key === 'Escape') estado.desenfocar();
      if (e.key === 'Home' || e.key === '0') reiniciar();
    });

    // Se dibuja solo cuando algo cambia (cámara, iteración, foco, fundido o una medición): en reposo no hay
    // fotogramas ni trabajo de CPU. pedir() pide uno; el bucle sigue solo mientras haya animación.
    let previo = performance.now(), fps = 0, accion = null, pendiente = false;
    const tiempos = [];
    function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(cuadro); } }
    function cuadro(ahora) {
      pendiente = false;
      const dt = Math.min(0.1, (ahora - previo) / 1000); previo = ahora;
      tiempos.push(dt * 1000); if (tiempos.length > 120) tiempos.shift();
      fundido = Math.min(1, fundido + dt / 0.4);
      if (accion) accion(ahora);
      if (!window.prueba.pausa) render.dibujar(uniformes());
      const sigue = fundido < 1 || accion !== null;
      fps = 1000 / (tiempos.reduce((a, b) => a + b, 0) / tiempos.length);
      info.textContent = `v4: ${n.toLocaleString()} nodos · iteración ${estado.get('iteracion')}/${iters.length}` +
        ` · ${sigue ? fps.toFixed(0) + ' fps' : 'en reposo'} · preparación ${tPrep.toFixed(0)} ms\n← → iteración · clic enfoca · Esc suelta · arrastrar gira · mayús desplaza · rueda acerca · Inicio reencuadra`;
      if (sigue) pedir();
    }
    pedir();

    // Mide s segundos recorriendo iteraciones cada 120 ms y cambiando de foco cada 200 ms; devuelve fps medios,
    // peor fotograma y fotogramas por encima de 20 ms.
    window.prueba = {
      n, preparacion_ms: tPrep, render, uniformes, pausa: false,
      // Tiempo de GPU por fotograma sin depender de requestAnimationFrame: dibuja k veces seguidas y espera.
      async gpu(k) {
        const t = performance.now();
        for (let i = 0; i < k; i++) { render.dibujar(uniformes()); await render.terminar(); }
        return (performance.now() - t) / k;
      },
      medir: s => new Promise(res => {
        const ts = [], ini = performance.now(); let ultimaIt = 0, ultimoFoco = 0, k = 0;
        pedir();
        accion = ahora => {
          if (ahora - ultimaIt > 120) { ultimaIt = ahora; estado.iteracion(1 + (k++ % iters.length)); }
          if (ahora - ultimoFoco > 200) {
            ultimoFoco = ahora;
            const r = rango(); estado.enfocar(r.primero + Math.floor(Math.random() * (r.ultimo - r.primero + 1)));
          }
          ts.push(tiempos[tiempos.length - 1]);
          if (ahora - ini > s * 1000) {
            accion = null; estado.desenfocar();
            const t = ts.slice(2);
            res({ fps: 1000 / (t.reduce((a, b) => a + b, 0) / t.length), peor_ms: Math.max(...t), sobre20ms: t.filter(x => x > 20).length, cuadros: t.length });
          }
        };
      }),
    };
    window.prueba.listo = true;
  } catch (err) {
    info.textContent = 'Error: ' + err.message;
    console.error(err);
  }
})();
