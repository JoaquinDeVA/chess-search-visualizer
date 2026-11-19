const test = require('node:test');
const assert = require('node:assert');
global.Paleta = require('../render/paleta.js');
const F = require('../interfaz/formato.js');

test('num y dec usan el formato español', () => {
  assert.strictEqual(F.num(1234567), '1.234.567');
  assert.strictEqual(F.dec(0.5, 2), '0,50');
});

test('grande dice billones y miles de millones; lo estimado lleva «unos/unas»', () => {
  assert.strictEqual(F.grande(196697745533025, false), '197 billones de');
  assert.strictEqual(F.grande(196697745533025, true), 'unos 197 billones de');
  assert.strictEqual(F.grande(5e9, false), '5 mil millones de');
  assert.strictEqual(F.grande(12345, true), 'unas 12.345');
});

test('sanEs traduce solo las piezas', () => {
  assert.strictEqual(F.sanEs('Nxb5'), 'Cxb5');
  assert.strictEqual(F.sanEs('Qh5+'), 'Dh5+');
  assert.strictEqual(F.sanEs('O-O'), 'O-O');
  assert.strictEqual(F.sanEs('exd5'), 'exd5');
});

test('esc escapa HTML y etiquetaJugada nombra raíz, jugada y paso de turno', () => {
  assert.strictEqual(F.esc('<a&b>'), '&lt;a&amp;b&gt;');
  assert.strictEqual(F.etiquetaJugada({ clase: 'raiz' }), 'Raíz');
  assert.strictEqual(F.etiquetaJugada({ clase: 'abierta', uci: 'b1c3', pieza: 'Caballo' }), 'Caballo b1 → c3');
  assert.strictEqual(F.etiquetaJugada({ clase: 'nula', uci: null }), 'Pasa el turno');
});

test('textoNodo: la tarjeta cuenta clase, distancia, valor, descartes y línea', () => {
  const d = { clase: 'evaluada', uci: 'e2e4', pieza: 'Peón', ply: 1, valor: 0.5, descartadas: 3, legales: 20, futiles: 1 };
  const t = F.textoNodo(d, true);
  assert.match(t, /Peón e2 → e4/);
  assert.match(t, /A 1 jugada de la posición de partida/);
  assert.match(t, /Valoración: <b>0,50<\/b>/);
  assert.match(t, /Descartó 3 de 20 jugadas \(1 por futility\)/);
  assert.match(t, /En la línea elegida/);
  assert.doesNotMatch(F.textoNodo({ clase: 'raiz', ply: 0, valor: null, descartadas: 0 }, false), /<b>/);
});

test('htmlJugadas: migas, filas y mensaje cuando no hay más jugadas', () => {
  const d = { clase: 'abierta', uci: 'g1f3', pieza: 'Caballo', valor: 0.4 };
  const h = F.htmlJugadas({ camino: [{ g: 0, d: { clase: 'raiz' } }, { g: 5, d: d }], filas: [{ g: 9, d, nodos: 12345, enLinea: true }] });
  assert.match(h, /data-g="-1">Raíz/);
  assert.match(h, /data-g="5">Caballo g1 → f3/);
  assert.match(h, /class="jug linea" data-g="9"/);
  assert.match(h, /<b>12\.345<\/b>/);
  assert.match(F.htmlJugadas({ camino: [], filas: [] }), /No miró más allá/);
  assert.match(F.htmlJugadas({ camino: [], filas: [] }), /Elige una jugada/);
});
