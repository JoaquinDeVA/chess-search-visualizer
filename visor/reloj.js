// Reloj de reproducción y contadores acumulados sobre las grabaciones. Script clásico: window.Reloj / module.exports.
(function () {
  'use strict';

  const { conEval } = typeof module !== 'undefined' && module.exports ? require('./datos.js') : window.Datos;

  // Conversión lineal entre tiempo de reproducción y tiempo real.
  function reloj(grabacion, duracionReproduccion_s) {
    const total = grabacion.meta.tiempo_real_s;
    const t = grabacion.nodos.t;
    return {
      aReal: tRepro => tRepro * total / duracionReproduccion_s,
      aRepro: tReal => tReal * duracionReproduccion_s / total,
      // nodos (en orden) con t <= tReal, por búsqueda binaria
      visibles(tReal) {
        let lo = 0, hi = t.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (t[mid] <= tReal) lo = mid + 1; else hi = mid;
        }
        return lo;
      },
    };
  }

  // Cuentas acumuladas sobre los nodos 0..hasta-1. Se siguen desde la última llamada con la misma
  // grabación (la reproducción avanza), y se rehacen desde 0 solo al volver atrás.
  const cacheContadores = new WeakMap();
  function contadores(grabacion, hasta) {
    const c = grabacion.nodos;
    let cache = cacheContadores.get(c);
    if (!cache || cache.hasta > hasta) {
      cache = { hasta: 0, r: { evaluados: 0, quiescencia: 0, podas: 0, tabla: 0, terminales: 0, finales: 0, nulas: 0, rfp: 0, cortas: 0, futiles: 0, iteracion: 0 } };
      cacheContadores.set(c, cache);
    }
    const r = cache.r;
    for (let i = cache.hasta; i < hasta; i++) {
      if (conEval(c.eval[i])) r.evaluados++;
      if (c.tipo[i] === 1) r.quiescencia++;
      else if (c.tipo[i] === 2) r.tabla++;
      else if (c.tipo[i] === 3) r.terminales++;
      else if (c.tipo[i] === 4) r.nulas++;
      else if (c.tipo[i] === 6) r.rfp++;
      else if (c.tipo[i] === 5 || c.tipo[i] === 7) r.cortas++;
      if (c.final && c.final[i]) r.finales++;
      if (c.abiertos[i] > 0) r.podas += Math.max(0, c.legales[i] - c.abiertos[i]);
      if (c.futiles) r.futiles += c.futiles[i];   // las podas por futility (suman las re-búsquedas del nodo; `podas` puede quedar por debajo en unos pocos)
    }
    cache.hasta = hasta;
    r.iteracion = hasta > 0 ? c.iter[hasta - 1] : 0;
    return Object.assign({}, r);
  }

  const Reloj = { reloj, contadores };
  if (typeof module !== 'undefined' && module.exports) module.exports = Reloj;
  else window.Reloj = Reloj;
})();
