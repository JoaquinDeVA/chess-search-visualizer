// Lógica pura del visor sobre la capa de datos (datos.js): disposición, reloj de reproducción,
// contadores y color. Script clásico: window.Arbol / module.exports.
(function () {
  'use strict';

  const ALTO = 8;     // longitud de la rama por ply normal
  const ALTO_Q = 4;   // longitud de la rama por ply de quiescencia
  const OMEGA0 = 2.6;      // semiapertura (rad) del cono de la raíz
  const OMEGA_MIN = 0.6;   // semiapertura mínima de un cono: reserva sitio a los hijos de una rama fina
  const AUREO = Math.PI * (3 - Math.sqrt(5));   // ángulo áureo: reparte los hijos sin alinearlos

  const { abrir, uci, conEval, preparar, fen } = typeof module !== 'undefined' && module.exports ? require('./datos.js') : window.Datos;

  // Disposición de los nodos primero..ultimo (ambos incluidos) con un cono por nodo: cada nodo tiene un eje y una
  // semiapertura; sus hijos se reparten por el casquete de esa apertura (espiral áurea, área proporcional a sus
  // hojas) y cada hijo parte en su dirección, con su propio cono (eje = esa dirección, apertura según su parte).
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

    const p = new Float64Array(3 * m);     // posición exacta; pos es su copia en float32
    const eje = new Float64Array(3 * m);   // dirección con la que cada nodo llegó (eje de su cono)
    const omega = new Float64Array(m);
    eje[1] = -1; omega[0] = OMEGA0;
    for (let i = 0; i < m; i++) {
      const hs = arbol.hijos(primero + i);
      const n = hs.length;
      if (n === 0) continue;
      const ax = eje[3 * i], ay = eje[3 * i + 1], az = eje[3 * i + 2];
      // base (u, v) perpendicular al eje
      let ux, uy, uz;
      if (Math.abs(ax) < 0.9) { ux = 0; uy = az; uz = -ay; } else { ux = -az; uy = 0; uz = ax; }   // eje × (1,0,0) o eje × (0,0,1)
      const lu = Math.hypot(ux, uy, uz); ux /= lu; uy /= lu; uz /= lu;
      const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
      let acum = 0, k = 0;
      for (const j of hs) {
        const jj = j - primero, parte = hojas[jj] / hojas[i];
        const theta = n === 1 ? 0 : omega[i] * Math.sqrt(acum + parte / 2), phi = AUREO * k++;
        acum += parte;
        const ct = Math.cos(theta), st = Math.sin(theta), a = st * Math.cos(phi), b = st * Math.sin(phi);
        const dx = ax * ct + ux * a + vx * b, dy = ay * ct + uy * a + vy * b, dz = az * ct + uz * a + vz * b;
        const L = c.tipo[j] === 1 ? ALTO_Q : ALTO;
        p[3 * jj] = p[3 * i] + L * dx; p[3 * jj + 1] = p[3 * i + 1] + L * dy; p[3 * jj + 2] = p[3 * i + 2] + L * dz;
        eje[3 * jj] = dx; eje[3 * jj + 1] = dy; eje[3 * jj + 2] = dz;
        omega[jj] = Math.max(OMEGA_MIN, n === 1 ? omega[i] : omega[i] * Math.sqrt(parte));
      }
    }
    for (let i = 0; i < 3 * m; i++) pos[i] = p[i] + 0;   // + 0 evita -0
    return pos;
  }

  // Distancia al vecino más cercano de cada nodo, en pasos de 1/255 de TOPE_VECINO (255 = a TOPE_VECINO o más).
  // Rejilla hash de celda 2·TOPE_VECINO: por eje, el nodo solo mira la celda vecina del lado en que está a menos
  // del tope del borde (de 27 celdas pasa a ~3,4 de media).
  const TOPE_VECINO = 0.4;
  function radiosVecino(pos, m) {
    const C = 2 * TOPE_VECINO, H = 2 ** Math.ceil(Math.log2(Math.max(2, 2 * m)));
    const cabeza = new Int32Array(H).fill(-1), sig = new Int32Array(m), ix = new Int32Array(3 * m);
    const cubo = (a, b, c) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (H - 1);
    for (let i = 0; i < m; i++) {
      for (let k = 0; k < 3; k++) ix[3 * i + k] = Math.floor(pos[3 * i + k] / C);
      const h = cubo(ix[3 * i], ix[3 * i + 1], ix[3 * i + 2]);
      sig[i] = cabeza[h]; cabeza[h] = i;
    }
    const q = new Uint8Array(m).fill(255), tope2 = TOPE_VECINO * TOPE_VECINO;
    const lado = (v, c) => { const f = v - c * C; return f < TOPE_VECINO ? -1 : f > C - TOPE_VECINO ? 1 : 0; };   // celda vecina a mirar (0: ninguna)
    for (let i = 0; i < m; i++) {
      const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
      const cx = ix[3 * i], cy = ix[3 * i + 1], cz = ix[3 * i + 2], lx = lado(x, cx), ly = lado(y, cy), lz = lado(z, cz);
      let mejor = tope2;
      for (let a = 0; a <= (lx ? 1 : 0); a++) for (let b = 0; b <= (ly ? 1 : 0); b++) for (let c = 0; c <= (lz ? 1 : 0); c++) {
        for (let j = cabeza[cubo(cx + a * lx, cy + b * ly, cz + c * lz)]; j >= 0; j = sig[j]) {
          if (j === i) continue;
          const dx = pos[3 * j] - x, dy = pos[3 * j + 1] - y, dz = pos[3 * j + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < mejor) mejor = d2;
        }
      }
      if (mejor < tope2) q[i] = Math.max(1, Math.floor(Math.sqrt(mejor) / TOPE_VECINO * 255));
    }
    return q;
  }

  // Disposición de todas las iteraciones (cada una por separado) y radio por vecino de cada nodo global.
  // El radio por vecino es lo más caro: con `diferido` no se calcula (255 en todos) y `completar()` lo calcula
  // y devuelve el Uint8Array entero.
  function disponerTodo(arbol, iters, n, diferido = false) {
    const pos = new Float32Array(3 * n), vecino = new Uint8Array(n).fill(255), cada = [];
    iters.forEach(it => {
      const p = disponer(arbol, it.primero, it.ultimo);
      pos.set(p, 3 * it.primero);
      const calcular = () => vecino.set(radiosVecino(p, it.ultimo - it.primero + 1), it.primero);
      if (diferido) cada.push(calcular); else calcular();
    });
    return { pos, vecino, completar: () => { cada.forEach(f => f()); return vecino; } };
  }

  // Peso de cada nodo = 2·log2 de los nodos de su subárbol (él incluido), redondeado y como mucho 63: cabe en 6 bits
  // de `meta` y sirve para dibujar de lejos solo el esqueleto (los nodos con subárbol grande). Los hijos siempre
  // tienen índice mayor que el padre, así que basta un recorrido hacia atrás.
  function pesos(padre, n) {
    const tam = new Float64Array(n).fill(1), w = new Uint8Array(n);
    for (let g = n - 1; g >= 0; g--) {
      w[g] = Math.min(63, Math.round(2 * Math.log2(tam[g])));
      if (padre[g] >= 0) tam[padre[g]] += tam[g];
    }
    return w;
  }

  // Menor umbral de peso con el que sobreviven como mucho `objetivo` nodos del rango [desde, hasta) de `meta`
  // (peso en los bits 17..22). 0 si ya caben todos.
  function umbralPeso(meta, desde, hasta, objetivo) {
    const hist = new Float64Array(65);
    for (let g = desde; g < hasta; g++) hist[(meta[g] >>> 17) & 63]++;
    let acum = 0;
    for (let u = 63; u >= 0; u--) {
      acum += hist[u];
      if (acum > objetivo) return u + 1;
    }
    return 0;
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

  const Arbol = { ALTO, ALTO_Q, abrir, uci, conEval, preparar, disponer, radiosVecino, disponerTodo, TOPE_VECINO, pesos, umbralPeso, reloj, contadores, colorEval, fen, describir, piezaEn };
  if (typeof module !== 'undefined' && module.exports) module.exports = Arbol;
  else window.Arbol = Arbol;
})();
