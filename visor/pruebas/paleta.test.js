const test = require('node:test');
const assert = require('node:assert');
const P = require('../paleta.js');

test('colorEval', () => {
  const cerca = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  const h = x => [x >> 16 & 255, x >> 8 & 255, x & 255].map(v => v / 255);
  assert.ok(cerca(P.colorEval(1), h(0x4D97FF)));
  assert.ok(cerca(P.colorEval(0.5), h(0xB8BDC9)));
  assert.ok(cerca(P.colorEval(0), h(0xF28C38)));
  assert.ok(cerca(P.colorEval(null), h(0x6A7690)));
});

test('colorEval: NaN como sin evaluación', () => {
  assert.deepStrictEqual(P.colorEval(NaN), P.colorEval(null));
});
