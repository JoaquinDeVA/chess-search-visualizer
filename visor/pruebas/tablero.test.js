const test = require('node:test');
const assert = require('node:assert');
const T = require('../interfaz/tablero.js');

const INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('casilla: a8 es 0 y h1 es 63', () => {
  assert.strictEqual(T.casilla('a8'), 0);
  assert.strictEqual(T.casilla('h8'), 7);
  assert.strictEqual(T.casilla('e4'), 36);
  assert.strictEqual(T.casilla('h1'), 63);
});

test('fenACeldas reparte las 64 casillas de la posición inicial', () => {
  const c = T.fenACeldas(INICIAL);
  assert.strictEqual(c.length, 64);
  assert.strictEqual(c[0], 'r');
  assert.strictEqual(c[4], 'k');
  assert.strictEqual(c[8], 'p');
  assert.strictEqual(c[16], '');
  assert.strictEqual(c[60], 'K');
  assert.strictEqual(c.filter(x => x).length, 32);
});

test('fenACeldas respeta los huecos de un FEN a medias', () => {
  const c = T.fenACeldas('4k3/8/8/8/4P3/8/8/4K3 w - - 0 1');
  assert.strictEqual(c.filter(x => x).length, 3);
  assert.strictEqual(c[T.casilla('e4')], 'P');
  assert.strictEqual(c[T.casilla('e8')], 'k');
});
