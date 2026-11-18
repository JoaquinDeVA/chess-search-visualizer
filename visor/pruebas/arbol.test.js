const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../arbol.js');

// Sintética de 7 nodos, dos iteraciones. Nodo 2 = quiescencia, 3 = tabla, 6 = terminal.
//  it.1: 0 -> 1(e2a)
//  it.2: 2 raíz -> 3(e2e4)[normal], 4(d2d4)[normal] -> 5(q), 6(terminal)
function sintetica() {
  return {
    meta: {
      tiempo_real_s: 2, linea: ['e2e4'],
      iteraciones: [
        { profundidad: 1, primero: 0, ultimo: 1, interrumpida: false },
        { profundidad: 2, primero: 2, ultimo: 6, interrumpida: false },
      ],
    },
    nodos: {
      padre:    [-1, 0, -1, 2, 2, 4, 4],
      jugada:   ['', 'e2e4', '', 'e2e4', 'd2d4', 'e7e5', 'a7a6'],
      ply:      [0, 1, 0, 1, 1, 2, 2],
      iter:     [1, 1, 2, 2, 2, 2, 2],
      tipo:     [0, 0, 0, 0, 0, 1, 3],
      final:    [0, 0, 0, 0, 0, 1, 1],
      eval:     [null, 0.5, null, 0.7, null, 0.3, null],
      t:        [0, 0.2, 1, 1.2, 1.4, 1.6, 2],
      legales:  [20, 0, 20, 0, 18, 0, 0],
      abiertos: [1, 0, 2, 0, 2, 0, 0],
      fen:      ['', '', '', '', '', '', ''],
    },
  };
}

test('preparar calcula hijos y podas', () => {
  const a = A.preparar(sintetica());
  assert.deepStrictEqual(Array.from(a.hijos(2)), [3, 4]);
  assert.deepStrictEqual(Array.from(a.hijos(4)), [5, 6]);
  assert.strictEqual(a.podas(2), 20 - 2);
  assert.strictEqual(a.podas(3), 0);
  assert.deepStrictEqual(a.iteracion(2), { primero: 2, ultimo: 6 });
  assert.deepStrictEqual(Array.from(a.esLinea), [0, 0, 1, 1, 0, 0, 0]);
});

test('disponer coloca la raíz en el origen y cada rama mide ALTO (ALTO_Q en quiescencia)', () => {
  const a = A.preparar(sintetica());
  const p = A.disponer(a, 2, 6), n = a.grabacion.nodos;
  assert.deepStrictEqual(Array.from(p.slice(0, 3)), [0, 0, 0]);
  for (let g = 3; g <= 6; g++) {
    const i = g - 2, q = n.padre[g] - 2;
    const largo = Math.hypot(p[3 * i] - p[3 * q], p[3 * i + 1] - p[3 * q + 1], p[3 * i + 2] - p[3 * q + 2]);
    assert.ok(Math.abs(largo - (n.tipo[g] === 1 ? A.ALTO_Q : A.ALTO)) < 1e-4, `rama del nodo ${g}: ${largo}`);
  }
});

test('disponer separa a los hermanos: ningún par de hijos de un nodo coincide', () => {
  const N = 40, padre = [-1], ply = [0];
  for (let i = 1; i < N; i++) { padre.push(i <= 30 ? 0 : i - 30); ply.push(i <= 30 ? 1 : 2); }
  const rec = { meta: { iteraciones: [], linea: [] }, nodos: {
    padre, jugada: padre.map(() => 'x'), ply, iter: ply.map(() => 1), tipo: ply.map(() => 0),
    eval: ply.map(() => null), t: ply.map(() => 0), legales: ply.map(() => 0), abiertos: ply.map(() => 0), fen: [] } };
  const p = A.disponer(A.preparar(rec), 0, N - 1);
  let min = Infinity;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    min = Math.min(min, Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]));
  }
  assert.ok(min > 0.5, `distancia mínima ${min}`);
});

test('disponer es determinista', () => {
  const a = A.preparar(sintetica());
  assert.deepStrictEqual(A.disponer(a, 2, 6), A.disponer(a, 2, 6));
});

test('layout con 1 nodo y con 50.000 nodos', () => {
  const uno = A.preparar({ meta: { iteraciones: [], linea: [] },
    nodos: { padre: [-1], jugada: [''], ply: [0], iter: [1], tipo: [0], eval: [null], t: [0], legales: [0], abiertos: [0], fen: [''] } });
  assert.deepStrictEqual(Array.from(A.disponer(uno, 0, 0)), [0, 0, 0]);

  const N = 50000, padre = [-1], ply = [0];
  for (let i = 1; i < N; i++) { padre.push(Math.floor((i - 1) / 3)); ply.push(ply[padre[i]] + 1); }
  const rec = { meta: { iteraciones: [], linea: [] }, nodos: {
    padre, jugada: padre.map(() => 'x'), ply, iter: ply.map(() => 1), tipo: ply.map(() => 0),
    eval: ply.map(() => null), t: ply.map(() => 0), legales: ply.map(() => 0), abiertos: ply.map(() => 0), fen: [] } };
  const t0 = performance.now();
  const p = A.disponer(A.preparar(rec), 0, N - 1);
  assert.ok(performance.now() - t0 < 500);
  assert.ok(!p.some(Number.isNaN));
});

test('reloj ida y vuelta', () => {
  const g = sintetica();
  const r = A.reloj(g, 10);
  assert.ok(Math.abs(r.aReal(r.aRepro(1.2)) - 1.2) < 1e-9);
  assert.strictEqual(r.aRepro(2), 10);
  assert.strictEqual(r.visibles(0), 1);
  assert.strictEqual(r.visibles(1.3), 4);
  assert.strictEqual(r.visibles(2), 7);
});

test('contadores', () => {
  const c = A.contadores(sintetica(), 7);
  assert.deepStrictEqual(c, { evaluados: 3, quiescencia: 1, podas: 19 + 18 + 16, tabla: 0, terminales: 1, finales: 2, nulas: 0, rfp: 0, cortas: 0, futiles: 0, iteracion: 2 });
  assert.strictEqual(A.contadores(sintetica(), 2).iteracion, 1);
});

test('colorEval', () => {
  const cerca = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  const h = x => [x >> 16 & 255, x >> 8 & 255, x & 255].map(v => v / 255);
  assert.ok(cerca(A.colorEval(1), h(0x4D97FF)));
  assert.ok(cerca(A.colorEval(0.5), h(0xB8BDC9)));
  assert.ok(cerca(A.colorEval(0), h(0xF28C38)));
  assert.ok(cerca(A.colorEval(null), h(0x6A7690)));
});

test('grabación real python.js: preparar + disponer de la última iteración', () => {
  const txt = fs.readFileSync(path.join(__dirname, '../../datos/python.js'), 'utf8').split('\n')[1];
  const g = JSON.parse(txt.slice(txt.indexOf('= ') + 2).replace(/;\s*$/, ''));
  const t0 = performance.now();
  const a = A.preparar(g);
  const its = g.meta.iteraciones, u = its[its.length - 1];
  const p = A.disponer(a, u.primero, u.ultimo);
  assert.ok(performance.now() - t0 < 2000);
  assert.strictEqual(p.length, (u.ultimo - u.primero + 1) * 3);
  assert.ok(!p.some(Number.isNaN));
  assert.ok(a.esLinea[u.primero] === 1);
});

// Grabación compacta como la escribe grabar_rust_nucleo.py: columnas seguidas, gzip y base64.
function compacta(columnas, meta) {
  const tipos = [['padre', 'i32'], ['jugada', 'u16'], ['ply', 'u8'], ['iter', 'u8'], ['tipo', 'u8'],
    ['eval', 'f32'], ['t', 'f32'], ['legales', 'u8'], ['abiertos', 'u8'], ['final', 'u8']];
  const T = { i32: Int32Array, u16: Uint16Array, u8: Uint8Array, f32: Float32Array };
  const partes = tipos.map(([n, t]) => Buffer.from(new T[t](columnas[n]).buffer));
  const datos = require('node:zlib').gzipSync(Buffer.concat(partes)).toString('base64');
  return { meta, nodos: { formato: 'columnas-gzip', n: columnas.padre.length, columnas: tipos, datos } };
}
const cod = (de, a, prom = 0) => {
  const s = x => (x.charCodeAt(0) - 97) + 8 * (Number(x[1]) - 1);
  return s(de) + 64 * s(a) + 4096 * prom;
};

test('abrir lee el formato compacto; uci, NaN y línea', async () => {
  // raíz -> e1g1 (enroque) -> e7e5 ; raíz -> pasa el turno
  const g = await A.abrir(compacta({
    padre: [-1, 0, 1, 0], jugada: [0, cod('e1', 'g1'), cod('e7', 'e5'), 0], ply: [0, 1, 2, 1],
    iter: [2, 2, 2, 2], tipo: [0, 0, 0, 4], eval: [NaN, 0.25, NaN, 0.5], t: [0, 0.1, 0.2, 0.3],
    legales: [3, 2, 0, 0], abiertos: [2, 1, 0, 0], final: [0, 0, 0, 0],
  }, { fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', tiempo_real_s: 0.3, linea: ['e1g1', 'e7e5'],
    iteraciones: [{ profundidad: 2, primero: 0, ultimo: 3, interrumpida: false }] }));
  assert.ok(g.nodos.padre instanceof Int32Array);
  assert.deepStrictEqual([0, 1, 2, 3].map(i => A.uci(g.nodos, i)), [null, 'e1g1', 'e7e5', null]);
  assert.deepStrictEqual(Array.from(A.preparar(g).esLinea), [1, 1, 1, 0]);
  assert.strictEqual(A.contadores(g, 4).evaluados, 2);
  assert.strictEqual(A.contadores(g, 4).nulas, 1);
  assert.deepStrictEqual(A.colorEval(NaN), A.colorEval(null));
  assert.strictEqual(A.fen(g, 1), 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R4RK1 b');
  assert.strictEqual(A.fen(g, 2), 'r3k2r/pppp1ppp/8/4p3/8/8/PPPPPPPP/R4RK1 w');
  assert.strictEqual(A.fen(g, 3), 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b');
});

test('fen: captura al paso y coronación', async () => {
  const g = await A.abrir(compacta({
    padre: [-1, 0, 0], jugada: [0, cod('e5', 'd6'), cod('a7', 'a8', 4)], ply: [0, 1, 1], iter: [1, 1, 1],
    tipo: [0, 0, 0], eval: [NaN, NaN, NaN], t: [0, 0, 0], legales: [0, 0, 0], abiertos: [0, 0, 0], final: [0, 0, 0],
  }, { fen: '4k3/P7/8/3pP3/8/8/8/4K3 w - d6 0 1', iteraciones: [], linea: [] }));
  assert.strictEqual(A.fen(g, 1), '4k3/P7/3P4/8/8/8/8/4K3 b');
  assert.strictEqual(A.fen(g, 2), 'Q3k3/8/8/3pP3/8/8/8/4K3 b');
});

test('contadores siguen desde la última llamada y vuelven atrás', () => {
  const g = sintetica();
  const completo = A.contadores(g, 7);
  assert.deepStrictEqual(A.contadores(g, 3), A.contadores(sintetica(), 3));
  assert.deepStrictEqual(A.contadores(g, 7), completo);
});

test('grabación real ampliado.js: se abre y la línea se encuentra', async () => {
  const txt = fs.readFileSync(path.join(__dirname, '../../datos/ampliado.js'), 'utf8').split('\n')[1];
  const g = await A.abrir(JSON.parse(txt.slice(txt.indexOf('= ') + 2).replace(/;\s*$/, '')));
  const a = A.preparar(g);
  const u = g.meta.iteraciones[g.meta.iteraciones.length - 1];
  let enLinea = 0;
  for (let i = u.primero; i <= u.ultimo; i++) enLinea += a.esLinea[i];
  // la línea puede seguir más allá del árbol: el final sale de la tabla de transposición
  assert.ok(enLinea >= 3 && enLinea <= g.meta.linea.length + 1);
  assert.strictEqual(A.uci(g.nodos, a.hijos(u.primero)[0]).length, 4);
  // el tablero de un nodo profundo de la línea tiene las mismas piezas o menos
  const p = A.disponer(a, u.primero, u.ultimo);
  assert.ok(!p.some(Number.isNaN));
});

test('piezaEn lee la pieza de una casilla del FEN', () => {
  const f = 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10';
  assert.strictEqual(A.piezaEn(f, 'g5'), 'Alfil');
  assert.strictEqual(A.piezaEn(f, 'e1'), 'Rey');
  assert.strictEqual(A.piezaEn(f, 'a8'), 'Torre');
  assert.strictEqual(A.piezaEn(f, 'h8'), 'Torre');
  assert.strictEqual(A.piezaEn(f, 'd4'), null);
  assert.strictEqual(A.piezaEn('', 'd4'), null);
});

test('describir dice qué es un nodo con los criterios del color', () => {
  const g = sintetica();
  g.nodos.fen[3] = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  const raiz = A.describir(g, 2);
  assert.deepStrictEqual([raiz.clase, raiz.ply, raiz.uci, raiz.valor, raiz.descartadas, raiz.legales], ['raiz', 0, null, null, 18, 20]);
  const e4 = A.describir(g, 3);
  assert.deepStrictEqual([e4.clase, e4.uci, e4.pieza, e4.valor], ['evaluada', 'e2e4', 'Peón', 0.7]);
  assert.strictEqual(A.describir(g, 4).clase, 'abierta');      // sin evaluación propia y con hijos
  assert.strictEqual(A.describir(g, 5).clase, 'final');        // la marca de final gana a la quiescencia
  assert.strictEqual(A.describir(g, 6).clase, 'terminal');     // y el terminal, a la de final
  g.nodos.futiles = [0, 0, 5, 0, 0, 0, 0];
  assert.strictEqual(A.describir(g, 2).futiles, 5);
});

test('radiosVecino: 255 si no hay vecino a menos del tope y proporcional a la distancia si lo hay', () => {
  const pos = new Float32Array([0, 0, 0, 0.2, 0, 0, 5, 5, 5, -5.1, 0, 0, -5.1, 0, 0.0004]);
  const q = A.radiosVecino(pos, 5);
  assert.strictEqual(q[2], 255);
  assert.strictEqual(q[0], Math.floor(0.2 / A.TOPE_VECINO * 255));
  assert.strictEqual(q[1], q[0]);
  assert.strictEqual(q[3], 1);   // casi coincidentes: el mínimo es 1, nunca 0
});

test('radiosVecino coincide con la fuerza bruta en una nube aleatoria', () => {
  const m = 400, pos = new Float32Array(3 * m);
  let s = 7; for (let i = 0; i < pos.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; pos[i] = (s / 2 ** 32) * 6 - 3; }
  const q = A.radiosVecino(pos, m);
  for (let i = 0; i < m; i++) {
    let mejor = Infinity;
    for (let j = 0; j < m; j++) if (j !== i) mejor = Math.min(mejor, Math.hypot(pos[3 * i] - pos[3 * j], pos[3 * i + 1] - pos[3 * j + 1], pos[3 * i + 2] - pos[3 * j + 2]));
    const esperado = mejor >= A.TOPE_VECINO ? 255 : Math.max(1, Math.floor(mejor / A.TOPE_VECINO * 255));
    assert.strictEqual(q[i], esperado, `nodo ${i}`);
  }
});

test('pesos: 2·log2 del tamaño del subárbol; umbralPeso deja como mucho `objetivo` nodos', () => {
  // 0 → {1 → {2}, 3}: tamaños 4, 2, 1, 1
  assert.deepStrictEqual(Array.from(A.pesos([-1, 0, 1, 0], 4)), [4, 2, 0, 0]);
  const meta = Uint32Array.from([4, 2, 0, 0], p => p << 17);
  assert.strictEqual(A.umbralPeso(meta, 0, 4, 10), 0);   // caben todos
  assert.strictEqual(A.umbralPeso(meta, 0, 4, 2), 1);    // sobreviven los de peso ≥ 1: dos nodos
  assert.strictEqual(A.umbralPeso(meta, 0, 4, 1), 3);    // solo la raíz
});
