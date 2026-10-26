// Lógica pura del visor (sin three.js): estructura del árbol, disposición,
// reloj de reproducción, contadores y color. Script clásico: window.Arbol / module.exports.
(function () {
  'use strict';

  const ALTO = 6;     // bajada en y por ply normal
  const ALTO_Q = 3;   // bajada en y por ply de quiescencia
  const RADIO = 5;    // radio por ply

  // Construye la estructura derivada de una grabación.
  function preparar(grabacion) {
    const c = grabacion.nodos;
    const n = c.padre.length;

    // hijos en formato CSR: un solo buffer y vistas por nodo
    const cuenta = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) if (c.padre[i] >= 0) cuenta[c.padre[i] + 1]++;
    for (let i = 0; i < n; i++) cuenta[i + 1] += cuenta[i];
    const buffer = new Int32Array(cuenta[n]);
    const cursor = cuenta.slice(0, n);
    for (let i = 0; i < n; i++) {
      const p = c.padre[i];
      if (p >= 0) buffer[cursor[p]++] = i;
    }
    const hijos = new Array(n);
    for (let i = 0; i < n; i++) hijos[i] = buffer.subarray(cuenta[i], cuenta[i + 1]);

    // variante principal: se sigue meta.linea desde la raíz de la última iteración
    const esLinea = new Uint8Array(n);
    const iters = grabacion.meta.iteraciones;
    if (n > 0 && iters.length > 0) {
      let actual = iters[iters.length - 1].primero;
      esLinea[actual] = 1;
      for (const uci of grabacion.meta.linea || []) {
        let sig = -1;
        for (const h of hijos[actual]) if (c.jugada[h] === uci) { sig = h; break; }
        if (sig < 0) break;
        esLinea[sig] = 1;
        actual = sig;
      }
    }

    return {
      n, hijos, esLinea, grabacion,
      // k es la profundidad de la iteración (1..D), como la columna «iter»
      iteracion(k) {
        const it = iters.find(x => x.profundidad === k);
        return it ? { primero: it.primero, ultimo: it.ultimo } : null;
      },
      // jugadas descartadas en el nodo (solo si se abrió)
      podas(i) {
        return c.abiertos[i] > 0 ? Math.max(0, c.legales[i] - c.abiertos[i]) : 0;
      },
    };
  }

  // Disposición radial en cono de los nodos primero..ultimo (ambos incluidos).
  // Devuelve x, y, z por nodo, en el orden del rango.
  function disponer(arbol, primero, ultimo) {
    const c = arbol.grabacion.nodos;
    const m = ultimo - primero + 1;
    const pos = new Float32Array(m * 3);

    // hojas del subárbol: los hijos siempre tienen índice mayor que el padre
    const hojas = new Float64Array(m);
    for (let i = m - 1; i >= 0; i--) {
      let h = 0;
      for (const j of arbol.hijos[primero + i]) h += hojas[j - primero];
      hojas[i] = h === 0 ? 1 : h;
    }

    // sector angular [a0, a1] de cada nodo; la raíz ocupa la circunferencia entera
    const a0 = new Float64Array(m);
    const a1 = new Float64Array(m);
    const y = new Float64Array(m);
    a1[0] = 2 * Math.PI;
    for (let i = 0; i < m; i++) {
      const g = primero + i;
      const medio = (a0[i] + a1[i]) / 2;
      const r = RADIO * c.ply[g];
      pos[3 * i] = r * Math.cos(medio) + 0;  // + 0 evita -0
      pos[3 * i + 1] = y[i];
      pos[3 * i + 2] = r * Math.sin(medio) + 0;
      let desde = a0[i];
      const ancho = a1[i] - a0[i];
      for (const j of arbol.hijos[g]) {
        const k = j - primero;
        a0[k] = desde;
        desde += ancho * hojas[k] / hojas[i];
        a1[k] = desde;
        y[k] = y[i] - (c.tipo[j] === 1 ? ALTO_Q : ALTO);
      }
    }
    return pos;
  }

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

  // Cuentas acumuladas sobre los nodos 0..hasta-1.
  function contadores(grabacion, hasta) {
    const c = grabacion.nodos;
    const r = { evaluados: 0, quiescencia: 0, podas: 0, tabla: 0, terminales: 0, finales: 0, nulas: 0, iteracion: 0 };
    for (let i = 0; i < hasta; i++) {
      if (c.eval[i] !== null) r.evaluados++;
      if (c.tipo[i] === 1) r.quiescencia++;
      else if (c.tipo[i] === 2) r.tabla++;
      else if (c.tipo[i] === 3) r.terminales++;
      else if (c.tipo[i] === 4) r.nulas++;
      if (c.final && c.final[i]) r.finales++;
      if (c.abiertos[i] > 0) r.podas += Math.max(0, c.legales[i] - c.abiertos[i]);
    }
    if (hasta > 0) r.iteracion = c.iter[hasta - 1];
    return r;
  }

  const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(x => x / 255);
  const AZUL = hex(0x003CA3), GRIS = hex(0x9AA3B2), NARANJA = hex(0xF28C38), SIN_EVAL = hex(0x667085);

  // Naranja (0) -> gris (0.5) -> azul (1), lineal por tramos.
  function colorEval(v) {
    if (v === null || v === undefined) return SIN_EVAL.slice();
    v = Math.min(1, Math.max(0, v));
    const [a, b, f] = v < 0.5 ? [NARANJA, GRIS, v * 2] : [GRIS, AZUL, (v - 0.5) * 2];
    return a.map((x, i) => x + (b[i] - x) * f);
  }

  const Arbol = { ALTO, ALTO_Q, RADIO, preparar, disponer, reloj, contadores, colorEval };
  if (typeof module !== 'undefined' && module.exports) module.exports = Arbol;
  else window.Arbol = Arbol;
})();
