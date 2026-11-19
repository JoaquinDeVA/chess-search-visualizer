const test = require('node:test');
const assert = require('node:assert');

global.window = {};
require('../render/render.js');
const { cota, instancias } = global.window.Render;

test('cota: primer índice con valor >= x en una lista ordenada', () => {
  const ids = [2, 5, 5, 9];
  assert.strictEqual(cota(ids, 0), 0);
  assert.strictEqual(cota(ids, 2), 0);
  assert.strictEqual(cota(ids, 3), 1);
  assert.strictEqual(cota(ids, 5), 1);
  assert.strictEqual(cota(ids, 10), 4);
  assert.strictEqual(cota([], 3), 0);
});

test('instancias: tramo de la lista para los nodos [desde, hasta), desplazado por el inicio del tramo', () => {
  const t = { inicio: 10, ids: [2, 5, 9, 14] };
  assert.deepStrictEqual(instancias(t, 0, 100), [10, 4]);
  assert.deepStrictEqual(instancias(t, 5, 14), [11, 2]);   // 5 y 9; el 14 queda fuera
  assert.deepStrictEqual(instancias(t, 6, 8), [12, 0]);
});
