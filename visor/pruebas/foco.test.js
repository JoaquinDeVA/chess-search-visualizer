const test = require('node:test');
const assert = require('node:assert');
const F = require('../modelo/foco.js');

// árbol en profundidad: 0 -> {1 -> {2, 3}, 4 -> {5}}
const padre = [-1, 0, 1, 1, 0, 4], ply = [0, 1, 2, 2, 1, 2];
const c = { padre, ply };
const hijos = { 0: [1, 4], 1: [2, 3], 4: [5], 2: [], 3: [], 5: [] };
const arbol = { hijos: g => hijos[g], esLinea: [1, 0, 0, 0, 1, 0] };
const iters = [{ primero: 0, ultimo: 5 }];

test('finSubarbol: el primer nodo que no cuelga de g', () => {
  assert.strictEqual(F.finSubarbol(arbol, c, iters, 0), 6);
  assert.strictEqual(F.finSubarbol(arbol, c, iters, 1), 4);
  assert.strictEqual(F.finSubarbol(arbol, c, iters, 3), 4);   // último hijo de 1: acaba donde su padre
  assert.strictEqual(F.finSubarbol(arbol, c, iters, 4), 6);
});

test('finFoco recorre los descendientes seguidos y se detiene en el rango', () => {
  assert.strictEqual(F.finFoco(c, 1, 5), 4);
  assert.strictEqual(F.finFoco(c, 4, 5), 6);
  assert.strictEqual(F.finFoco(c, 5, 5), 6);
});

test('hijosOrdenados: de mayor a menor subárbol, y a igualdad por índice', () => {
  const h = F.hijosOrdenados(arbol, c, iters, 0, 0);
  assert.deepStrictEqual(h.map(x => x.g), [1, 4]);
  assert.deepStrictEqual(h.map(x => x.nodos), [3, 2]);
  assert.deepStrictEqual(h.map(x => x.enLinea), [false, true]);
  assert.deepStrictEqual(F.hijosOrdenados(arbol, c, iters, 1, 0).map(x => x.g), [2, 3]);
  assert.deepStrictEqual(F.hijosOrdenados(arbol, c, iters, -1, 0).map(x => x.g), [1, 4]);   // g < 0: la raíz de la última iteración
});

test('camino: de la raíz a g; vacío si g < 0', () => {
  assert.deepStrictEqual(F.camino(c, 5), [0, 4, 5]);
  assert.deepStrictEqual(F.camino(c, -1), []);
});
