const test = require('node:test');
const assert = require('node:assert');
const D = require('../datos.js');
const A = require('../arbol.js');

test('Arbol reexporta la capa de datos sin duplicarla', () => {
  for (const f of ['abrir', 'uci', 'conEval', 'preparar', 'fen']) assert.strictEqual(A[f], D[f]);
});

test('datos.js no depende de la disposición ni del color', () => {
  assert.deepStrictEqual(Object.keys(D).sort(), ['abrir', 'conEval', 'fen', 'preparar', 'uci']);
});
