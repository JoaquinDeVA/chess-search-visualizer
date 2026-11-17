const test = require('node:test');
const assert = require('node:assert');
const Estado = require('../estado.js');

const nuevo = () => Estado.crear({ vista: 'v4', iteraciones: 5, duracion_s: 10 });

test('vista desconocida falla', () => {
  assert.throws(() => Estado.crear({ vista: 'x' }));
});

test('empieza en la última iteración, sin foco y parado', () => {
  const e = nuevo();
  assert.strictEqual(e.get('iteracion'), 5);
  assert.strictEqual(e.get('foco'), -1);
  assert.strictEqual(e.get('reproduciendo'), false);
});

test('avanzar solo mueve el tiempo si se reproduce y se detiene al final', () => {
  const e = nuevo();
  e.avanzar(3);
  assert.strictEqual(e.get('tiempo'), 0);
  e.reproducir();
  e.avanzar(4);
  assert.strictEqual(e.get('tiempo'), 4);
  e.avanzar(100);
  assert.strictEqual(e.get('tiempo'), 10);
  assert.strictEqual(e.get('reproduciendo'), false);
  e.reproducir();   // al final, reinicia
  assert.strictEqual(e.get('tiempo'), 0);
});

test('irA y iteracion acotan sus valores', () => {
  const e = nuevo();
  e.irA(-3); assert.strictEqual(e.get('tiempo'), 0);
  e.irA(99); assert.strictEqual(e.get('tiempo'), 10);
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
  const src = require('node:fs').readFileSync(require.resolve('../estado.js'), 'utf8');
  assert.doesNotMatch(src, /document|window\.(?!Estado)|navigator|THREE/);
});
