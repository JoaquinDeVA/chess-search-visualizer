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
  assert.deepStrictEqual(Array.from(a.hijos[2]), [3, 4]);
  assert.deepStrictEqual(Array.from(a.hijos[4]), [5, 6]);
  assert.strictEqual(a.podas(2), 20 - 2);
  assert.strictEqual(a.podas(3), 0);
  assert.deepStrictEqual(a.iteracion(2), { primero: 2, ultimo: 6 });
  assert.deepStrictEqual(Array.from(a.esLinea), [0, 0, 1, 1, 0, 0, 0]);
});

test('disponer coloca la raíz en el origen y baja por ply', () => {
  const a = A.preparar(sintetica());
  const p = A.disponer(a, 2, 6);
  assert.deepStrictEqual(Array.from(p.slice(0, 3)), [0, 0, 0]);
  assert.strictEqual(p[3 * 1 + 1], -6);   // nodo 3, ply 1
  assert.strictEqual(p[3 * 2 + 1], -6);   // nodo 4, ply 1
  assert.strictEqual(p[3 * 3 + 1], -9);   // nodo 5 (quiescencia): -6 - ALTO_Q
  assert.strictEqual(p[3 * 4 + 1], -12);  // nodo 6 (terminal), ply 2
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
  assert.deepStrictEqual(c, { evaluados: 3, quiescencia: 1, podas: 19 + 18 + 16, tabla: 0, terminales: 1, finales: 2, nulas: 0, iteracion: 2 });
  assert.strictEqual(A.contadores(sintetica(), 2).iteracion, 1);
});

test('colorEval', () => {
  const cerca = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  const h = x => [x >> 16 & 255, x >> 8 & 255, x & 255].map(v => v / 255);
  assert.ok(cerca(A.colorEval(1), h(0x003CA3)));
  assert.ok(cerca(A.colorEval(0.5), h(0x9AA3B2)));
  assert.ok(cerca(A.colorEval(0), h(0xF28C38)));
  assert.ok(cerca(A.colorEval(null), h(0x667085)));
});

test('grabación real nuevo.js: preparar + disponer de la última iteración', () => {
  const txt = fs.readFileSync(path.join(__dirname, '../../datos/nuevo.js'), 'utf8').split('\n')[1];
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
