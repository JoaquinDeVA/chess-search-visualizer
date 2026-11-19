const test = require('node:test');
const assert = require('node:assert');
const E = require('../modelo/esqueleto.js');

test('zoomUmbral: 1 a la distancia de referencia, 0 a una décima, y no pasa de ahí', () => {
  assert.strictEqual(E.zoomUmbral(100, 100), 1);
  assert.strictEqual(E.zoomUmbral(500, 100), 1);
  assert.ok(Math.abs(E.zoomUmbral(10, 100)) < 1e-12);
  assert.strictEqual(E.zoomUmbral(1, 100), 0);
  assert.ok(Math.abs(E.zoomUmbral(50, 100) - (1 + Math.log10(0.5))) < 1e-12);
});

test('margenGrande: depende de ply y tipo; la quiescencia es pequeña y el final de partida, grande', () => {
  assert.ok(E.margenNodo(0, 0) > E.margenNodo(1, 0));
  assert.ok(E.margenNodo(1, 0) > E.margenNodo(2, 0));
  assert.ok(E.margenNodo(2, 0) > E.margenNodo(5, 0));
  assert.ok(E.margenNodo(5, 3) > E.margenNodo(5, 0));
  assert.ok(E.margenNodo(1, 1) < E.margenNodo(1, 0));
});

test('nodosGrandes: solo los nodos cuyo margen supera el de la cámara, con su margen propio', () => {
  const c = { ply: [0, 1, 5], tipo: [0, 0, 0] };
  const pos = Float32Array.from([0, 0, 0, 1, 1, 1, 2, 2, 2]);
  const g = E.nodosGrandes(c, pos, { primero: 0, ultimo: 2 }, 0.3);
  assert.strictEqual(g.length, 8);   // raíz y ply 1; el ply 5 (0,18·1,1) no llega a 0,3
  assert.deepStrictEqual(Array.from(g.slice(0, 3)), [0, 0, 0]);
  assert.ok(Math.abs(g[3] - 1.1 * 0.9) < 1e-6);
});

test('obstaculosDelEsqueleto: con umbral 0 son todos los nodos; con umbral, solo los de peso suficiente', () => {
  const pos = Float32Array.from([0, 0, 0, 1, 1, 1, 2, 2, 2]);
  const meta = Uint32Array.from([0, 0, 0]);
  const todos = E.obstaculosDelEsqueleto(pos, meta, { primero: 0, ultimo: 2 }, 0);
  assert.strictEqual(todos.length, 9);
  const Empaquetado = require('../modelo/empaquetado.js');
  const m = [5, 20, 40].map(p => Empaquetado.empaquetar(1, 0, 0, p));
  const algunos = E.obstaculosDelEsqueleto(pos, Uint32Array.from(m), { primero: 0, ultimo: 2 }, 30);   // mínimo 15
  assert.deepStrictEqual(Array.from(algunos), [1, 1, 1, 2, 2, 2]);
});
