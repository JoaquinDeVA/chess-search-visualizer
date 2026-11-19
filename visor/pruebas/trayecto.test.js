const test = require('node:test');
const assert = require('node:assert');
const T = require('../camara/trayecto.js');

const cam = () => ({ objetivo: [0, 0, 0], dist: 10, yaw: 0, pitch: 0.4 });
const info = { centro: [10, 0, 0], radio: 20, raiz: [0, 0, 0], finLinea: [5, 5, 5] };

test('vuelo: parte de la pose de la cámara y llega a la del destino', () => {
  const v = T.crearVuelo(cam(), [4, 0, 0], 20, 1, 0.2);
  let p = T.avanzarVuelo(v, 0);
  assert.deepStrictEqual(p.objetivo, [0, 0, 0]);
  assert.strictEqual(p.fin, false);
  p = T.avanzarVuelo(v, 10);
  assert.deepStrictEqual(p.objetivo, [4, 0, 0]);
  assert.ok(Math.abs(p.dist - 20) < 1e-9 && Math.abs(p.yaw - 1) < 1e-9 && Math.abs(p.pitch - 0.2) < 1e-9);
  assert.strictEqual(p.fin, true);
});

test('vuelo: el giro toma el camino angular más corto', () => {
  const c = cam(); c.yaw = 3;
  const v = T.crearVuelo(c, [0, 0, 0], 10, -3, 0.4);   // de 3 a -3 rad: por 2π−6 ≈ 0,28, no por −6
  assert.ok(Math.abs(v.dy) < 0.3, v.dy);
});

test('recorrido: p = 0 mira desde la raíz a 15 y p = 1 desde arriba al centro', () => {
  const a = T.poseRecorrido(info, 0, 30, 1.5);
  assert.deepStrictEqual(a.objetivo, [0, 0, 0]);
  assert.strictEqual(a.dist, 15);
  const z = T.poseRecorrido(info, 1, 30, 1.5);
  assert.deepStrictEqual(z.objetivo, [10, 0, 0]);
  assert.ok(Math.abs(z.dist - 45) < 1e-9);
  assert.ok(z.pitch > 1);   // vista casi cenital
});

test('recorrido: un lienzo estrecho aleja la cámara y p fuera de 0..1 se acota', () => {
  const ancho = T.poseRecorrido(info, 1, 30, 1.5), estrecho = T.poseRecorrido(info, 1, 30, 0.5);
  assert.ok(estrecho.dist > ancho.dist);
  assert.deepStrictEqual(T.poseRecorrido(info, 7, 30, 1.5), T.poseRecorrido(info, 1, 30, 1.5));
  assert.deepStrictEqual(T.poseRecorrido(info, -3, 30, 1.5), T.poseRecorrido(info, 0, 30, 1.5));
});

test('limitarPaso: al acercarse frena en la fracción libre; al alejarse no frena', () => {
  const antes = { objetivo: [0, 0, 0], dist: 10 };
  const pose = { objetivo: [4, 0, 0], dist: 6, yaw: 1, pitch: 0.5, fin: false };
  const libre = t => () => t;
  const frena = T.limitarPaso(antes, pose, libre(0.5));
  assert.strictEqual(frena.frenado, true);
  assert.deepStrictEqual(frena.pose.objetivo, [2, 0, 0]);
  assert.strictEqual(frena.pose.dist, 8);
  assert.strictEqual(frena.pose.yaw, 1);
  assert.strictEqual(T.limitarPaso(antes, pose, libre(1)).frenado, false);
  const aleja = T.limitarPaso(antes, { ...pose, dist: 12 }, () => { throw new Error('no debe consultar la colisión'); });
  assert.strictEqual(aleja.frenado, false);
});
