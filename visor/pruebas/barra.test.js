const test = require('node:test');
const assert = require('node:assert');
const B = require('../interfaz/barra.js');

const grab = (t, profundidades) => ({
  meta: { iteraciones: profundidades.map((p, i) => ({ profundidad: p, primero: i })) },
  nodos: { t: new Float64Array(t) },
});

test('calcularMarcas: posición en tiempo de reproducción, y número solo si no pisa el anterior', () => {
  const g = grab([0, 0.1, 5], [1, 2, 3]);
  const r = B.calcularMarcas([g], 10, 10);   // DUR 10, fin real 10: tr = t
  assert.deepStrictEqual(r.map(m => m.tr), [0, 0.1, 5]);
  assert.deepStrictEqual(r.map(m => m.numero), [true, false, true]);   // 0,1 está a menos de 0,025·DUR de la anterior
  assert.deepStrictEqual(r.map(m => m.profundidad), [1, 2, 3]);
});

test('calcularMarcas: escala al tiempo de reproducción y marca la segunda grabación', () => {
  const r = B.calcularMarcas([grab([0, 4], [1, 2]), grab([0, 2], [1, 2])], 10, 20);
  assert.deepStrictEqual(r.map(m => m.tr), [0, 2, 0, 1]);
  assert.deepStrictEqual(r.map(m => m.vista), [0, 0, 1, 1]);
});

test('ordenadas: los instantes de las marcas, de menor a mayor', () => {
  const r = B.calcularMarcas([grab([0, 4], [1, 2]), grab([0, 2], [1, 2])], 10, 20);
  assert.deepStrictEqual(B.ordenadas(r), [0, 0, 1, 2]);
});

test('htmlBarra trae el deslizador y el botón de ayuda', () => {
  assert.match(B.htmlBarra(), /id="lt-barra"/);
  assert.match(B.htmlBarra(), /id="lt-ayuda"/);
  assert.match(B.htmlBarra(), /id="lt-mitad"/);
});
