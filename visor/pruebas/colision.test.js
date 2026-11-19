const test = require('node:test');
const assert = require('node:assert');
const Colision = require('../camara/colision.js');

const P = new Float32Array([0, 0, 10]);   // un nodo en el eje z

test('el trayecto hacia un nodo se corta a `margen` de él', () => {
  const t = Colision.crear().tramoLibre(P, 1, null, [0, 0, 0], [0, 0, 20]);
  assert.ok(Math.abs(t - 0.45) < 1e-6, t);   // 9 de 20
});

test('un trayecto que no pasa cerca de ningún nodo queda libre', () => {
  assert.strictEqual(Colision.crear().tramoLibre(P, 1, null, [5, 0, 0], [5, 0, 20]), 1);
});

test('trayecto de longitud cero: libre; nodo detrás: no bloquea', () => {
  const c = Colision.crear();
  assert.strictEqual(c.tramoLibre(P, 1, null, [0, 0, 0], [0, 0, 0]), 1);
  assert.strictEqual(c.tramoLibre(P, 1, null, [0, 0, 11], [0, 0, 30]), 1);
});

test('un nodo grande usa su propio margen', () => {
  const G = new Float32Array([0, 0, 10, 4]);
  const t = Colision.crear().tramoLibre(new Float32Array(0), 1, G, [0, 0, 0], [0, 0, 20]);
  assert.ok(Math.abs(t - 0.3) < 1e-6, t);   // 6 de 20
});
