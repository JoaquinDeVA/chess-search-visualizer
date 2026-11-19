const test = require('node:test');
const assert = require('node:assert');

// DOM mínimo: la escena solo crea un lienzo y se suscribe al ratón; sin WebGPU no dibuja.
const lienzo = () => ({
  style: {}, clientWidth: 800, clientHeight: 600, setAttribute() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), focus() {},
});
global.window = { addEventListener() {} };
global.document = { createElement: lienzo };
global.Arbol = require('../modelo/arbol.js');
global.Camara = require('../camara/camara.js');
global.Estado = require('../modelo/estado.js');
global.Paleta = require('../render/paleta.js');
global.Empaquetado = require('../modelo/empaquetado.js');
global.Trayecto = require('../camara/trayecto.js');
global.Esqueleto = require('../modelo/esqueleto.js');
global.Foco = require('../modelo/foco.js');
global.Render = { crear: () => new Promise(() => {}) };   // la GPU nunca llega
require('../app/escena.js');
const { crearEscena } = global.window;

// 0 -> 1 -> 2 (línea elegida e2e4 e7e5); 0 -> 3. Una sola iteración.
function grabacion() {
  return {
    meta: { linea: ['e2e4', 'e7e5'], iteraciones: [{ profundidad: 2, primero: 0, ultimo: 3, interrumpida: false }] },
    nodos: {
      padre: [-1, 0, 1, 0], jugada: ['', 'e2e4', 'e7e5', 'd2d4'], ply: [0, 1, 2, 1], iter: [2, 2, 2, 2],
      tipo: [0, 0, 0, 0], final: [0, 0, 0, 0], eval: [null, 0.5, 0.5, 0.4], t: [0, 0.1, 0.2, 0.3],
      legales: [20, 20, 0, 0], abiertos: [2, 1, 0, 0], fen: ['', '', '', ''],
    },
  };
}

test('la línea elegida de la escena son los nodos de meta.linea desde la raíz', () => {
  const e = crearEscena({ appendChild() {} }, grabacion(), { vista: 'curso' });
  assert.deepStrictEqual(e.lineaNodos, [0, 1, 2]);
  assert.strictEqual(e.plyMaximo, 2);
});

test('enfocar y soltarFoco cambian el foco y ponen la cámara en vuelo', () => {
  const e = crearEscena({ appendChild() {} }, grabacion(), { vista: 'curso' });
  e.mostrarHasta(4);   // como hace comparar.js: sin iteración en curso no hay rango que enfocar
  assert.strictEqual(e.foco, -1);
  e.enfocar(1);
  assert.strictEqual(e.foco, 1);
  assert.strictEqual(e.animando(), true);
  e.soltarFoco();
  assert.strictEqual(e.foco, -1);
});

test('mostrarHasta acepta más nodos de los que hay y deja enfocar el último', () => {
  const e = crearEscena({ appendChild() {} }, grabacion(), { vista: 'curso' });
  assert.doesNotThrow(() => e.mostrarHasta(99));
  e.enfocar(3);
  assert.strictEqual(e.foco, 3);
});

test('recorrido cancela el vuelo y admite p fuera de 0..1', () => {
  const e = crearEscena({ appendChild() {} }, grabacion(), { vista: 'curso' });
  e.mostrarHasta(4);
  e.enfocar(1);
  assert.strictEqual(e.animando(), true);
  e.recorrido(0, 10);
  assert.strictEqual(e.animando(), false);   // el recorrido cancela el vuelo
  assert.doesNotThrow(() => { e.recorrido(-1, 10); e.recorrido(2, 10); });   // p fuera de 0..1 se recorta
});

test('hijosOrdenados da las jugadas siguientes por tamaño de subárbol y camino sube hasta la raíz', () => {
  const e = crearEscena({ appendChild() {} }, grabacion(), { vista: 'curso' });
  e.mostrarHasta(4);
  assert.deepStrictEqual(e.hijosOrdenados(-1), [{ g: 1, nodos: 2, enLinea: true }, { g: 3, nodos: 1, enLinea: false }]);
  assert.deepStrictEqual(e.hijosOrdenados(1), [{ g: 2, nodos: 1, enLinea: true }]);
  assert.deepStrictEqual(e.camino(2), [0, 1, 2]);
  assert.deepStrictEqual(e.camino(-1), []);
});
