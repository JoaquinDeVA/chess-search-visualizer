const test = require('node:test');
const assert = require('node:assert');
const C = require('../app/catalogo.js');

const textos = nombre => C.tecnicasDe(nombre).map(t => t.fila + ' ' + t.ayuda).join(' ');

test('cada grabación lleva etiqueta, commit y técnicas conocidas', () => {
  const ids = new Set(C.TECNICAS.flatMap(t => t.ids));
  for (const n of C.NOMBRES) {
    const g = C.CATALOGO[n];
    assert.ok(g.etiqueta && /^[0-9a-f]{7}$/.test(g.commit), n);
    for (const t of g.tecnicas) assert.ok(ids.has(t), n + ': técnica desconocida ' + t);
  }
});

test('Rust 2.0 no menciona RFP, LMR, IIR ni futility; Rust (17 nov.) sí', () => {
  assert.doesNotMatch(textos('rust'), /RFP|LMR|IIR|futility/i);
  assert.match(textos('v4'), /RFP/);
  assert.match(textos('v4'), /LMR/);
  assert.match(textos('v4'), /futility/);
});

test('tecnicasDeVarias une sin repetir y en el orden de las filas', () => {
  const u = C.tecnicasDeVarias(['rust', 'v4']);
  assert.strictEqual(new Set(u).size, u.length);
  assert.deepStrictEqual(u, C.tecnicasDe('v4'));
  assert.deepStrictEqual(C.tecnicasDeVarias(['curso']), []);
});
