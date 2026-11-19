const test = require('node:test');
const assert = require('node:assert');
const T = require('../interfaz/teclado.js');

const VISTAS = { '1': 'curso', '5': 'v4', '6': 'comparar' };
const tecla = (key, extra = {}) => T.accionDeTecla({ key, shiftKey: false, repeat: false, ...extra }, VISTAS);

test('teclas de reproducción', () => {
  assert.deepStrictEqual(tecla(' '), { accion: 'alternar', prevenir: true });
  assert.deepStrictEqual(tecla(' ', { repeat: true }), { accion: null, prevenir: true });
  assert.strictEqual(tecla('r').accion, 'reiniciar');
  assert.strictEqual(tecla('R').accion, 'reiniciar');
  assert.deepStrictEqual(tecla('ArrowLeft'), { accion: 'saltar', segundos: -1 });
  assert.deepStrictEqual(tecla('ArrowRight'), { accion: 'saltar', segundos: 1 });
});

test('con Mayús las flechas saltan de marca en marca', () => {
  assert.deepStrictEqual(tecla('ArrowLeft', { shiftKey: true }), { accion: 'marca', sentido: -1 });
  assert.deepStrictEqual(tecla('ArrowRight', { shiftKey: true }), { accion: 'marca', sentido: 1 });
});

test('los números eligen vista y el resto de teclas se ignoran', () => {
  assert.deepStrictEqual(tecla('5'), { accion: 'vista', vista: 'v4' });
  assert.deepStrictEqual(tecla('6'), { accion: 'vista', vista: 'comparar' });
  assert.strictEqual(tecla('9'), null);
  assert.strictEqual(tecla('x'), null);
});

test('exploración: cámara, línea, subir, ayuda, escape y pantalla completa', () => {
  assert.strictEqual(tecla('c').accion, 'camara');
  assert.strictEqual(tecla('L').accion, 'linea');
  assert.strictEqual(tecla('M').accion, 'mitad');
  assert.strictEqual(tecla('Home').accion, 'casa');
  assert.strictEqual(tecla('0').accion, 'casa');
  assert.strictEqual(tecla('f').accion, 'pantalla');
  assert.deepStrictEqual(tecla('ArrowDown'), { accion: 'linea-paso', paso: 1, prevenir: true });
  assert.deepStrictEqual(tecla('ArrowUp'), { accion: 'linea-paso', paso: -1, prevenir: true });
  assert.deepStrictEqual(tecla('Backspace'), { accion: 'subir', prevenir: true });
  assert.strictEqual(tecla('h').accion, 'ayuda');
  assert.strictEqual(tecla('Escape').accion, 'escape');
});

test('saltoMarca: a la marca anterior o siguiente, con holgura de 0,05 s', () => {
  const m = [2, 5, 9];
  assert.strictEqual(T.saltoMarca(m, 6, -1, 17), 5);
  assert.strictEqual(T.saltoMarca(m, 5, -1, 17), 2);   // la marca en la que ya está no cuenta
  assert.strictEqual(T.saltoMarca(m, 1, -1, 17), 0);   // sin marca anterior: el principio
  assert.strictEqual(T.saltoMarca(m, 5, 1, 17), 9);
  assert.strictEqual(T.saltoMarca(m, 9, 1, 17), 17);   // sin marca siguiente: el final
});
