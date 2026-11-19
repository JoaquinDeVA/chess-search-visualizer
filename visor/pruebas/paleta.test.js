const test = require('node:test');
const assert = require('node:assert');
const P = require('../render/paleta.js');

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

const arrays = (tipo, ev, ply) => ({ tipo: Uint8Array.from(tipo), eval: Float32Array.from(ev), ply: Uint8Array.from(ply) });

test('contexto: el semiancho sale de los percentiles de los nodos valorados y tiene mínimo', () => {
  const ev = Array.from({ length: 100 }, (_, i) => 0.5 + (i - 50) / 500);   // 0,4..0,598
  const c = arrays(ev.map(() => 0), ev, ev.map(() => 1));
  const ctx = P.contexto(c, 100);
  assert.ok(Math.abs(ctx.semiancho - 0.09) < 0.011, ctx.semiancho);
  const plano = arrays([0, 0], [0.5, 0.5], [1, 1]);
  assert.strictEqual(P.contexto(plano, 2).semiancho, 0.05);
});

test('colorNodo con contexto: estira la evaluación y atenúa con la profundidad', () => {
  const c = arrays([0, 0, 0, 3], [0.55, 0.55, 0.55, 0], [1, 5, 5, 5]);
  const ctx = { semiancho: 0.05, plyMaximo: 5 };
  const sin = P.colorNodo(c, 0), con = P.colorNodo(c, 0, ctx);
  assert.notStrictEqual(sin, con);   // 0,55 con ±0,05 llega al azul pleno
  assert.strictEqual(con & 255, Math.round(0x4D * (1 - 0.70 * 1 / 5)));
  const hondo = P.colorNodo(c, 1, ctx);
  assert.ok((hondo & 255) < (con & 255));   // más profundo, más oscuro
  assert.ok((P.colorNodo(c, 3, ctx) & 255) < 0xD8);   // los terminales también se atenúan
});

test('colorNodo sin contexto conserva los colores de tipo y de evaluación', () => {
  const c = arrays([3, 4], [0, 0], [1, 1]);
  assert.strictEqual(P.colorNodo(c, 0), P.hex(0xD8D2BF));
  assert.strictEqual(P.colorNodo(c, 1), P.hex(0xF5D547));
});

test('COLORES coincide con las variables de estilo.css', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../estilo.css'), 'utf8');
  for (const [k, v] of Object.entries(P.COLORES)) {
    const m = css.match(new RegExp('--' + k + ':\\s*#([0-9A-Fa-f]{6})'));
    assert.ok(m, 'falta --' + k + ' en estilo.css');
    assert.strictEqual(parseInt(m[1], 16), v, '--' + k);
  }
});

test('sin evaluación (null o NaN) no cuenta en el rango y sale gris pizarra con contexto', () => {
  const c = { tipo: Uint8Array.from([0, 0, 0]), eval: [null, NaN, 0.6], ply: Uint8Array.from([1, 1, 1]) };
  const ctx = P.contexto(c, 3);
  assert.ok(Math.abs(ctx.semiancho - 0.1) < 1e-6, ctx.semiancho);
  const gris = P.colorNodo({ ...c, eval: [null] , tipo: [0], ply: [0] }, 0, { semiancho: 0.1, plyMaximo: 1 });
  assert.strictEqual(gris, P.empaquetar(P.colorEval(null)));
  assert.strictEqual(P.colorNodo({ tipo: [0], eval: [NaN], ply: [0] }, 0, { semiancho: 0.1, plyMaximo: 1 }), gris);
});
