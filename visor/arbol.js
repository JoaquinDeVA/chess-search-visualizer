// Lógica pura del visor sobre la capa de datos (datos.js): disposición, reloj de reproducción,
// contadores y color. Script clásico: window.Arbol / module.exports.
(function () {
  'use strict';

  const ALTO = 6;     // bajada en y por ply normal
  const ALTO_Q = 3;   // bajada en y por ply de quiescencia
  const RADIO = 5;    // radio por ply

  const { abrir, uci, conEval, preparar, fen } = typeof module !== 'undefined' && module.exports ? require('./datos.js') : window.Datos;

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
      for (const j of arbol.hijos(primero + i)) h += hojas[j - primero];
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
      for (const j of arbol.hijos(g)) {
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

  const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(x => x / 255);
  // Paleta divergente para fondo oscuro, legible con daltonismo (eje azul-naranja) y con los dos
  // extremos igual de visibles: el azul de marca #003CA3 apenas se veía sobre el negro.
  const AZUL = hex(0x4D97FF), GRIS = hex(0xB8BDC9), NARANJA = hex(0xF28C38), SIN_EVAL = hex(0x6A7690);

  // Valor para el bando que busca (las blancas): naranja (0, mejor para negras) -> gris (0.5) ->
  // azul (1, mejor para blancas), lineal por tramos. Sin evaluación: gris pizarra (posición abierta).
  function colorEval(v) {
    if (!conEval(v)) return SIN_EVAL.slice();
    v = Math.min(1, Math.max(0, v));
    const [a, b, f] = v < 0.5 ? [NARANJA, GRIS, v * 2] : [GRIS, AZUL, (v - 0.5) * 2];
    return a.map((x, i) => x + (b[i] - x) * f);
  }

  const PIEZAS = { p: 'Peón', n: 'Caballo', b: 'Alfil', r: 'Torre', q: 'Dama', k: 'Rey' };

  // Nombre de la pieza que hay en la casilla ("e4") de un FEN, o null si está vacía.
  function piezaEn(fenTxt, casilla) {
    const filas = fenTxt.split(' ')[0].split('/');
    let col = 0;
    for (const ch of filas[8 - Number(casilla[1])] || '') {
      if (ch >= '1' && ch <= '8') col += Number(ch);
      else { if (col === casilla.charCodeAt(0) - 97) return PIEZAS[ch.toLowerCase()]; col++; }
    }
    return null;
  }

  // Qué es el nodo g, con los mismos criterios que el color (paleta.js): lo que enseña la tarjeta.
  function describir(grabacion, g) {
    const c = grabacion.nodos, tipo = c.tipo[g];
    const abiertos = c.abiertos[g], legales = c.legales[g];
    const mov = uci(c, g);
    const ev = c.eval[g];
    const clase = c.ply[g] === 0 ? 'raiz' : tipo === 3 ? 'terminal' : tipo === 4 ? 'nula' : c.final && c.final[g] ? 'final'
      : tipo === 1 ? 'quiescencia' : tipo === 2 ? 'tabla' : tipo === 6 ? 'rfp' : tipo === 5 || tipo === 7 ? 'corta'
      : conEval(ev) ? 'evaluada' : 'abierta';
    return {
      clase, ply: c.ply[g], uci: mov,
      pieza: mov ? piezaEn(fen(grabacion, g), mov.slice(2, 4)) : null,
      valor: conEval(ev) ? ev : null,
      descartadas: abiertos > 0 ? Math.max(0, legales - abiertos) : 0, legales,
      futiles: c.futiles ? c.futiles[g] : 0,
    };
  }

  const Arbol = { ALTO, ALTO_Q, RADIO, abrir, uci, conEval, preparar, disponer, reloj, contadores, colorEval, fen, describir, piezaEn };
  if (typeof module !== 'undefined' && module.exports) module.exports = Arbol;
  else window.Arbol = Arbol;
})();
