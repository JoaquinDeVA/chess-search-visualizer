const test = require('node:test');
const assert = require('node:assert');
const D = require('../modelo/datos.js');
const A = require('../modelo/arbol.js');

test('Arbol reexporta la capa de datos sin duplicarla', () => {
  for (const f of ['abrir', 'uci', 'conEval', 'preparar', 'fen']) assert.strictEqual(A[f], D[f]);
});

test('datos.js no depende de la disposición ni del color', () => {
  assert.deepStrictEqual(Object.keys(D).sort(), ['abrir', 'conEval', 'fen', 'invariantes', 'preparar', 'uci']);
});

test('futiles: cuenta por nodo y 0 en grabaciones sin la columna', () => {
  const nodos = (extra) => ({
    padre: Int32Array.from([-1, 0]), legales: Uint8Array.from([5, 0]), abiertos: Uint8Array.from([2, 0]),
    jugada: Uint16Array.from([0, 0]), compacto: true, ...extra,
  });
  const meta = { iteraciones: [], linea: [] };
  const con = D.preparar({ meta, nodos: nodos({ futiles: Uint8Array.from([2, 0]) }) });
  const sin = D.preparar({ meta, nodos: nodos({}) });
  assert.strictEqual(con.futiles(0), 2);
  assert.strictEqual(con.podas(0), 3);
  assert.strictEqual(sin.futiles(0), 0);
});
