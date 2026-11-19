const test = require('node:test');
const assert = require('node:assert');
const E = require('../modelo/empaquetado.js');
const D = require('../modelo/datos.js');

global.window = {};
require('../render/render.js');
require('../render/shaders.wgsl.js');
const { FLOATS_U } = global.window.Render;
const { WGSL } = global.window.Shaders;

test('empaquetar y leer son inversos y no se pisan los campos', () => {
  const m = E.empaquetar(37, 2, 1, 41, 200);
  assert.strictEqual(E.leer('ply', m), 37);
  assert.strictEqual(E.leer('tipo', m), 2);
  assert.strictEqual(E.leer('linea', m), 1);
  assert.strictEqual(E.leer('peso', m), 41);
  assert.strictEqual(E.leer('vecino', m), 200);
  const w = E.conVecino(m, 7);
  assert.strictEqual(E.leer('vecino', w), 7);
  assert.strictEqual(w & 0xFFFFFF, m & 0xFFFFFF);
});

test('los campos no se solapan y caben en 32 bits', () => {
  let usados = 0;
  for (const [desp, anch] of Object.values(E.BITS)) {
    const mascara = ((1 << anch) - 1) << desp;
    assert.strictEqual(usados & mascara, 0);
    usados |= mascara;
  }
  assert.ok(E.empaquetar(255, 255, 1, 63, 255) >= 0);   // sin signo
});

test('el WGSL lee meta con los mismos desplazamientos y anchuras', () => {
  const B = E.BITS;
  const mascara = anch => (2 ** anch - 1);
  assert.match(WGSL, new RegExp(`datosNodo\\[i\\] >> ${B.linea[0]}u\\) & ${mascara(B.linea[1])}u`));
  assert.match(WGSL, new RegExp(`datosNodo\\[i\\] >> ${B.peso[0]}u\\) & ${mascara(B.peso[1])}u`));
  assert.match(WGSL, new RegExp(`ply = m & ${mascara(B.ply[1])}u`));
  assert.match(WGSL, new RegExp(`tipo = \\(m >> ${B.tipo[0]}u\\) & ${mascara(B.tipo[1])}u`));
  assert.match(WGSL, new RegExp(`vecino = m >> ${B.vecino[0]}u`));
  assert.strictEqual(B.vecino[0] + B.vecino[1], 32);
});

test('el struct U del WGSL suma los floats que reserva render.js', () => {
  const cuerpo = WGSL.match(/struct U \{([^}]*)\}/)[1];
  const tam = { mat4x4f: 16, vec2f: 2, vec4f: 4, f32: 1 };
  let suma = 0;
  for (const linea of cuerpo.split('\n')) {
    const t = linea.match(/^\s*\w+:\s*(\w+),/);
    if (t) { assert.ok(t[1] in tam, 'tipo sin contar: ' + t[1]); suma += tam[t[1]]; }
  }
  assert.strictEqual(suma, FLOATS_U);
});

test('invariantes: una grabación coherente no avisa; las rotas, sí', () => {
  const buena = { meta: { iteraciones: [{ profundidad: 1, primero: 0, ultimo: 2 }, { profundidad: 2, primero: 3, ultimo: 4 }] },
    nodos: { padre: [-1, 0, 0, -1, 3], ply: [0, 1, 1, 0, 1] } };
  assert.deepStrictEqual(D.invariantes(buena), []);
  assert.strictEqual(D.invariantes({ ...buena, nodos: { padre: [-1, 2, 0, -1, 3], ply: [0, 1, 1, 0, 1] } }).length, 1);   // padre posterior
  assert.strictEqual(D.invariantes({ ...buena, nodos: { padre: [-1, 0, 0, -1, 3], ply: [0, 1, 1, 0, 3] } }).length, 1);   // ply roto
  assert.strictEqual(D.invariantes({ meta: { iteraciones: [{ profundidad: 1, primero: 0, ultimo: 9 }] }, nodos: buena.nodos }).length, 1);
});
