// Capa de datos del visor: decodifica la grabación, indexa los hijos por padre, marca la línea
// principal y rehace la posición de un nodo. Sin DOM ni GPU. Script clásico: window.Datos / module.exports.
(function () {
  'use strict';

  const TIPOS = { i32: Int32Array, u16: Uint16Array, u8: Uint8Array, f32: Float32Array };

  // Las grabaciones grandes (grabar_rust_nucleo.py) traen los nodos en binario: columnas seguidas,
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

  // Invariantes de una grabación; devuelve la lista de avisos (vacía si todo cuadra). preparar solo los muestra:
  // una grabación rara se sigue pudiendo ver, pero no en silencio.
  function invariantes(grabacion) {
    const c = grabacion.nodos, n = c.padre.length, avisos = [];
    for (let i = 0; i < n; i++) {
      const p = c.padre[i];
      if (p >= i) { avisos.push('nodo ' + i + ': el padre (' + p + ') no es anterior'); break; }
      if (p >= 0 && c.ply && c.ply[i] !== c.ply[p] + 1) { avisos.push('nodo ' + i + ': ply ' + c.ply[i] + ' no sigue al del padre'); break; }
    }
    let previo = -1;
    for (const it of (grabacion.meta && grabacion.meta.iteraciones) || []) {
      if (it.primero !== previo + 1 || it.ultimo < it.primero || it.ultimo >= n) { avisos.push('iteración ' + it.profundidad + ': rango ' + it.primero + '..' + it.ultimo + ' fuera de sitio'); break; }
      previo = it.ultimo;
    }
    return avisos;
  }

  // Construye la estructura derivada de una grabación.
  function preparar(grabacion) {
    const c = grabacion.nodos;
    const n = c.padre.length;
    for (const a of invariantes(grabacion)) console.warn('grabación ' + ((grabacion.meta || {}).nombre || '?') + ': ' + a);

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

    // línea elegida: se sigue meta.linea desde la raíz de la última iteración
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
      // de ellas, las que saltó la futility (0 en las grabaciones sin esa columna)
      futiles(i) { return c.futiles ? c.futiles[i] : 0; },
      // jugadas descartadas en el nodo (solo si se abrió)
      podas(i) {
        return c.abiertos[i] > 0 ? Math.max(0, c.legales[i] - c.abiertos[i]) : 0;
      },
    };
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

  const Datos = { abrir, uci, conEval, preparar, invariantes, fen };
  if (typeof module !== 'undefined' && module.exports) module.exports = Datos;
  else window.Datos = Datos;
})();
