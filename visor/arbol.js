// Lógica pura del visor (sin three.js): lectura de grabaciones, estructura del árbol, disposición,
// reloj de reproducción, contadores, color y tablero de cada nodo. Script clásico: window.Arbol / module.exports.
(function () {
  'use strict';

  const ALTO = 6;     // bajada en y por ply normal
  const ALTO_Q = 3;   // bajada en y por ply de quiescencia
  const RADIO = 5;    // radio por ply

  const TIPOS = { i32: Int32Array, u16: Uint16Array, u8: Uint8Array, f32: Float32Array };

  // Las grabaciones grandes (grabar_rust_hoy.py) traen los nodos en binario: columnas seguidas,
  // en gzip y base64. Se pasan a arrays tipados; las de siempre (JSON) se dejan como están.
  async function abrir(grabacion) {
    const nd = grabacion.nodos;
    if (nd.formato !== 'columnas-gzip') return grabacion;
    const bin = atob(nd.datos);
    const comprimido = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) comprimido[i] = bin.charCodeAt(i);
    const flujo = new Blob([comprimido]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buf = await new Response(flujo).arrayBuffer();
    const columnas = { compacto: true };
    let o = 0;
    for (const [nombre, tipo] of nd.columnas) {
      const T = TIPOS[tipo];
      columnas[nombre] = new T(buf.slice(o, o + nd.n * T.BYTES_PER_ELEMENT));   // slice: alineado
      o += nd.n * T.BYTES_PER_ELEMENT;
    }
    grabacion.nodos = columnas;
    return grabacion;
  }

  // Jugada del nodo en UCI ("e2e4"), o null en la raíz y al pasar el turno. En las grabaciones
  // compactas va como origen + 64 · destino + 4096 · promoción (casillas con a1 = 0).
  const COLUMNAS = 'abcdefgh', PROMOCION = ['', 'n', 'b', 'r', 'q'];
  const nombreCasilla = s => COLUMNAS[s & 7] + ((s >> 3) + 1);
  function uci(c, i) {
    if (!c.compacto) return c.jugada[i] || null;
    const k = c.jugada[i];
    if (k === 0) return null;
    return nombreCasilla(k & 63) + nombreCasilla((k >> 6) & 63) + PROMOCION[k >> 12];
  }

  // Si el nodo tiene evaluación: null en las de JSON, NaN en las compactas.
  const conEval = v => v !== null && v !== undefined && v === v;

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
    // una vista por llamada: con millones de nodos, una por nodo ocuparía cientos de MB
    const hijos = i => buffer.subarray(cuenta[i], cuenta[i + 1]);

    // variante principal: se sigue meta.linea desde la raíz de la última iteración
    const esLinea = new Uint8Array(n);
    const iters = grabacion.meta.iteraciones;
    if (n > 0 && iters.length > 0) {
      let actual = iters[iters.length - 1].primero;
      esLinea[actual] = 1;
      for (const jugada of grabacion.meta.linea || []) {
        let sig = -1;
        for (const h of hijos(actual)) if (uci(c, h) === jugada) { sig = h; break; }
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
      cache = { hasta: 0, r: { evaluados: 0, quiescencia: 0, podas: 0, tabla: 0, terminales: 0, finales: 0, nulas: 0, rfp: 0, cortas: 0, iteracion: 0 } };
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
    }
    cache.hasta = hasta;
    r.iteracion = hasta > 0 ? c.iter[hasta - 1] : 0;
    return Object.assign({}, r);
  }

  const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(x => x / 255);
  // Paleta divergente para fondo oscuro, legible con daltonismo (eje azul-naranja) y con los dos
  // extremos igual de visibles: el azul de marca #003CA3 apenas se veía sobre el negro.
  const AZUL = hex(0x4D97FF), GRIS = hex(0x8A93A4), NARANJA = hex(0xF28C38), SIN_EVAL = hex(0x566074);

  // Valor para el bando que busca (las blancas): naranja (0, mejor para negras) -> gris (0.5) ->
  // azul (1, mejor para blancas), lineal por tramos. Sin evaluación: gris pizarra (posición abierta).
  function colorEval(v) {
    if (!conEval(v)) return SIN_EVAL.slice();
    v = Math.min(1, Math.max(0, v));
    const [a, b, f] = v < 0.5 ? [NARANJA, GRIS, v * 2] : [GRIS, AZUL, (v - 0.5) * 2];
    return a.map((x, i) => x + (b[i] - x) * f);
  }

  // Posición del nodo como FEN (tablero y turno). Las grabaciones compactas no la guardan: se
  // rehace aplicando las jugadas desde la raíz (enroque, captura al paso y coronación).
  function fen(grabacion, i) {
    const c = grabacion.nodos;
    if (!c.compacto) return c.fen[i];
    const camino = [];
    for (let k = i; c.padre[k] >= 0; k = c.padre[k]) camino.push(k);
    const [cuerpo, turno] = grabacion.meta.fen.split(' ');
    const tab = [];   // índice = casilla con a1 = 0
    cuerpo.split('/').forEach((fila, f) => {
      let col = 0;
      for (const ch of fila) {
        if (ch >= '1' && ch <= '8') { for (let k = 0; k < Number(ch); k++) tab[(7 - f) * 8 + col++] = ''; }
        else tab[(7 - f) * 8 + col++] = ch;
      }
    });
    let blancas = turno === 'w';
    for (let k = camino.length - 1; k >= 0; k--) {
      const cod = c.jugada[camino[k]];
      blancas = !blancas;
      if (cod === 0) continue;   // pasa el turno
      const de = cod & 63, a = (cod >> 6) & 63, prom = cod >> 12;
      const pieza = tab[de], tipo = pieza.toLowerCase();
      if (tipo === 'p' && (de & 7) !== (a & 7) && !tab[a]) tab[(de & ~7) | (a & 7)] = '';   // al paso
      if (tipo === 'k' && Math.abs((de & 7) - (a & 7)) === 2) {   // enroque: la torre salta al otro lado del rey
        const [tDe, tA] = (a & 7) === 6 ? [de | 7, de + 1] : [de & ~7, de - 1];
        tab[tA] = tab[tDe]; tab[tDe] = '';
      }
      tab[a] = prom ? (pieza === 'P' ? PROMOCION[prom].toUpperCase() : PROMOCION[prom]) : pieza;
      tab[de] = '';
    }
    const filas = [];
    for (let f = 7; f >= 0; f--) {
      let s = '', vacias = 0;
      for (let col = 0; col < 8; col++) {
        const p = tab[f * 8 + col];
        if (p) { if (vacias) s += vacias; vacias = 0; s += p; } else vacias++;
      }
      filas.push(vacias ? s + vacias : s);
    }
    return filas.join('/') + ' ' + (blancas ? 'w' : 'b');
  }

  const Arbol = { ALTO, ALTO_Q, RADIO, abrir, uci, conEval, preparar, disponer, reloj, contadores, colorEval, fen };
  if (typeof module !== 'undefined' && module.exports) module.exports = Arbol;
  else window.Arbol = Arbol;
})();
