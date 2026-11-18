// Medidas para la consola del navegador (window.visor): GPU por fotograma, intervalos entre fotogramas y camino crítico de la
// carga. No participan en el uso normal del visor. Script clásico: window.Bench.
(function () {
  'use strict';

  // Medida de la GPU (ms por fotograma) sin depender de requestAnimationFrame: cambia de iteración y de foco
  // y dibuja k veces esperando a la GPU; deja el estado como estaba. fija: no cambia de iteración (peor caso: la última).
  // capas: máscara de lo que se dibuja (ver render.dibujar); sin ella, todo.
  async function medirGpu(escena, k, fija, capas) {
    const { estado, rango, uniformes, render, profundidad } = escena.paraMedir();
    const it0 = estado.get('iteracion'), f0 = estado.get('foco');
    const t = performance.now();
    for (let i = 0; i < k; i++) {
      if (!fija) estado.iteracion(1 + (i % profundidad));
      const r = rango();
      estado.enfocar(r.primero + Math.floor(Math.random() * (r.ultimo - r.primero + 1)));
      render.dibujar({ ...uniformes(), capas });
      await render.terminar();
    }
    const ms = (performance.now() - t) / k;
    estado.iteracion(it0); if (f0 >= 0) estado.enfocar(f0); else estado.desenfocar();
    return ms;
  }

  // activas: función que da las vistas en pantalla; pedir: pide un fotograma
  function instalar(activas, pedir) {
    // para medir desde la consola: await window.visor.medirGpu(30) → ms de GPU por fotograma de la primera vista
    // (medirGpu(30, true): sin cambiar de iteración, peor caso)
    window.visor = { medirGpu: (k, fija, capas) => medirGpu(activas()[0].escena, k, fija, capas).then(ms => { pedir(); return ms; }) };

    // Mide los intervalos entre fotogramas (ms) con la ventana delante (detrás, requestAnimationFrame va a ~3/s).
    // Por cada zoom, relativo a la distancia de encuadre, dibuja n fotogramas forzando un redibujado cada uno
    // (una rueda mínima en cada lienzo) y, con rotar, un arrastre simulado de 8 px por fotograma.
    // Devuelve { raf_por_s, zoom: { 'x3': { mediana, p95, max, pct_hasta_17ms, n }, … } } y lo deja en visor.ultimo
    // (la consola de algunos navegadores no muestra bien una promesa).
    const esperar = ms => new Promise(r => setTimeout(r, ms));
    window.visor.medirFotogramas = async ({ zoom = [3, 1, 0.3, 0.1], rotar = false, n = 240 } = {}) => {
      const lienzos = [...document.querySelectorAll('#vistas canvas')];
      const centro = l => { const r = l.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const rueda = (l, dy) => { const [x, y] = centro(l); l.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: x, clientY: y, bubbles: true, cancelable: true })); };
      const ptr = (l, tipo, dx) => { const [x, y] = centro(l); l.dispatchEvent(new PointerEvent(tipo, { pointerId: 1, clientX: x + dx, clientY: y, bubbles: true, button: 0 })); };
      const todos = dy => lienzos.forEach(l => rueda(l, dy));
      const marcos = () => new Promise(res => {
        const dts = []; let prev = null, k = 0;
        if (rotar) lienzos.forEach(l => ptr(l, 'pointerdown', 0));
        const f = t => {
          if (prev !== null) dts.push(t - prev);
          prev = t; k++;
          if (rotar) lienzos.forEach(l => ptr(l, 'pointermove', 8 * k));
          todos(k % 2 ? 1 : -1);
          if (dts.length < n) requestAnimationFrame(f);
          else { if (rotar) lienzos.forEach(l => ptr(l, 'pointerup', 0)); res(dts); }
        };
        requestAnimationFrame(f);
      });
      const resumen = d => {
        d = d.slice(5).sort((a, b) => a - b);
        const q = p => d[Math.min(d.length - 1, Math.floor(p * d.length))];
        return { mediana: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +d[d.length - 1].toFixed(1),
          pct_hasta_17ms: Math.round(100 * d.filter(x => x <= 17.5).length / d.length), n: d.length };
      };
      let raf = 0;
      const t0 = performance.now();
      await new Promise(res => { const f = () => { raf++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      const out = { ventana: [innerWidth, innerHeight], rotar, raf_por_s: raf, zoom: {} };
      todos(8000); await esperar(500);   // tope de alejamiento: 3 × la distancia de encuadre
      let actual = 3;
      for (const z of zoom) {
        todos(-1000 * Math.log(actual / z)); actual = z; await esperar(400);
        out.zoom['x' + z] = resumen(await marcos());
      }
      window.visor.ultimo = out;
      return out;
    };

    // Camino crítico de la carga: hitos de navegación y de pintado, y peso de los datos. Ver visor.medirCarga().
    window.visor.medirCarga = () => {
      const nav = performance.getEntriesByType('navigation')[0];
      const recursos = performance.getEntriesByType('resource');
      return {
        domContentLoaded_ms: Math.round(nav.domContentLoadedEventEnd), load_ms: Math.round(nav.loadEventEnd),
        pintado: Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)])),
        scripts_de_datos_MB: +(recursos.filter(r => /\/datos\//.test(r.name)).reduce((s, r) => s + r.encodedBodySize, 0) / 1e6).toFixed(1),
        elementos_dom: document.getElementsByTagName('*').length,
      };
    };
  }

  window.Bench = { instalar, medirGpu };
})();
