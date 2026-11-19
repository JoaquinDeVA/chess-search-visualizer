const test = require('node:test');
const assert = require('node:assert');
const Estado = require('../modelo/estado.js');

const nuevo = () => Estado.crear({ vista: 'v4', iteraciones: 5 });

test('vista desconocida falla', () => {
  assert.throws(() => Estado.crear({ vista: 'x' }));
});

test('empieza en la última iteración y sin foco', () => {
  const e = nuevo();
  assert.strictEqual(e.get('iteracion'), 5);
  assert.strictEqual(e.get('foco'), -1);
});

test('iteracion acota su valor', () => {
  const e = nuevo();
  e.iteracion(0); assert.strictEqual(e.get('iteracion'), 1);
  e.iteracion(9); assert.strictEqual(e.get('iteracion'), 5);
});

test('cambiar de iteración quita el foco; el mismo valor no avisa', () => {
  const e = nuevo();
  e.enfocar(42);
  const avisos = [];
  e.suscribir('*', (c, v) => avisos.push([c, v]));
  e.iteracion(5);
  assert.deepStrictEqual(avisos, []);
  e.iteracion(3);
  assert.deepStrictEqual(avisos, [['foco', -1], ['iteracion', 3]]);
});

test('cancelar la suscripción deja de avisar', () => {
  const e = nuevo();
  let n = 0;
  const cancelar = e.suscribir('foco', () => n++);
  e.enfocar(1);
  cancelar();
  e.enfocar(2);
  assert.strictEqual(n, 1);
});

test('estado.js no toca DOM ni GPU', () => {
  const src = require('node:fs').readFileSync(require.resolve('../modelo/estado.js'), 'utf8');
  assert.doesNotMatch(src, /document|window\.(?!Estado)|navigator|THREE/);
});
