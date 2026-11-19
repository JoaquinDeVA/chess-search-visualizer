const test = require('node:test');
const assert = require('node:assert');
const Camara = require('../camara/camara.js');

test('el objetivo se proyecta al centro y por delante', () => {
  const c = Camara.crear({ aspecto: 1.5 });
  c.objetivo = [3, -2, 7];
  const p = c.proyectar(c.objetivo);
  assert.ok(Math.abs(p.x - 0.5) < 1e-5 && Math.abs(p.y - 0.5) < 1e-5);
  assert.ok(p.w > 0);
});

test('un punto a la derecha del objetivo cae a la derecha en pantalla', () => {
  const c = Camara.crear();
  c.yaw = 0; c.pitch = 0;   // mira hacia -z desde +z: la derecha es +x
  assert.ok(c.proyectar([5, 0, 0]).x > 0.5);
  assert.ok(c.proyectar([0, 5, 0]).y < 0.5);   // arriba en el mundo, arriba en pantalla
});

test('encuadrar mete todos los puntos en pantalla', () => {
  const c = Camara.crear({ aspecto: 1.8 });
  const pos = new Float32Array([-40, 0, 0, 40, -30, 10, 5, 20, -25, 0, -50, 0]);
  c.encuadrar(pos);
  for (let i = 0; i < pos.length; i += 3) {
    const p = c.proyectar([pos[i], pos[i + 1], pos[i + 2]]);
    assert.ok(p.w > 0 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1, `punto ${i / 3} fuera: ${JSON.stringify(p)}`);
  }
});

test('acercar reduce la distancia y orbitar acota el pitch', () => {
  const c = Camara.crear();
  const d = c.dist;
  c.acercar(0.5);
  assert.strictEqual(c.dist, d / 2);
  c.orbitar(0, 10);
  assert.ok(c.pitch < Math.PI / 2);
  c.orbitar(0, -20);
  assert.ok(c.pitch > -Math.PI / 2);
});

test('acercar tiene tope: no se aleja más del triple del encuadre ni baja de 0,5', () => {
  const c = Camara.crear({ aspecto: 1.5 });
  c.encuadrar(new Float32Array([-10, 0, 0, 10, 0, 0, 0, 0, 10]));
  const d0 = c.dist;
  for (let i = 0; i < 50; i++) c.acercar(2);
  assert.ok(Math.abs(c.dist - 3 * d0) < 1e-9);
  for (let i = 0; i < 200; i++) c.acercar(0.5);
  assert.equal(c.dist, 0.5);
});

test('desplazar mueve el objetivo en el plano de la pantalla', () => {
  const c = Camara.crear();
  c.yaw = 0; c.pitch = 0;
  c.desplazar(0.5, 0);   // arrastrar a la derecha mueve la escena a la derecha: el objetivo, a la izquierda
  assert.ok(c.objetivo[0] < 0 && Math.abs(c.objetivo[1]) < 1e-9 && Math.abs(c.objetivo[2]) < 1e-9);
});

test('corte: sin encuadre no hay corte; al acercarse se reduce el grosor visible detrás del objetivo', () => {
  const c = Camara.crear();
  assert.strictEqual(c.corte(), Infinity);
  c.encuadrar(new Float32Array([-40, 0, 0, 40, 0, 0, 0, 30, 0]));
  const lejos = c.corte() - c.dist, d0 = c.dist;
  assert.ok(Math.abs(lejos - c.radio) < 1e-6);   // con todo el árbol a la vista llega al fondo
  c.dist = d0 / 4;
  assert.ok(Math.abs(c.corte() - c.dist - c.radio / 4) < 1e-6);
  c.dist = d0 * 2;
  assert.ok(Math.abs(c.corte() - c.dist - c.radio) < 1e-6);   // alejarse no engrosa más allá del árbol
});

test('acercarA mantiene fijo en pantalla el punto del plano del objetivo bajo el cursor', () => {
  const c = Camara.crear({ aspecto: 1.5 });
  c.encuadrar(new Float32Array([-10, 0, 0, 10, 0, 0, 0, 0, 10]));
  c.yaw = 0.7; c.pitch = 0.3;
  const nx = 0.8, ny = 0.3;
  const sonda = Camara.crear({ aspecto: 1.5 });   // mismo punto de vista; desplazarla lleva su objetivo al punto bajo el cursor
  Object.assign(sonda, { yaw: c.yaw, pitch: c.pitch, dist: c.dist, objetivo: c.objetivo.slice() });
  sonda.desplazar(-(2 * nx - 1), 1 - 2 * ny);
  const P = sonda.objetivo, d0 = c.dist;
  const antes = c.proyectar(P);
  assert.ok(Math.abs(antes.x - nx) < 1e-5 && Math.abs(antes.y - ny) < 1e-5);
  c.acercarA(0.5, nx, ny);
  assert.ok(Math.abs(c.dist - d0 / 2) < 1e-9);
  const despues = c.proyectar(P);
  assert.ok(Math.abs(despues.x - nx) < 1e-5 && Math.abs(despues.y - ny) < 1e-5);
});

test('acercarA al centro no mueve el objetivo y en el tope tampoco', () => {
  const c = Camara.crear({ aspecto: 1.5 });
  c.encuadrar(new Float32Array([-10, 0, 0, 10, 0, 0, 0, 0, 10]));
  const o = c.objetivo.slice();
  c.acercarA(0.5, 0.5, 0.5);
  assert.deepEqual(c.objetivo.map(x => +x.toFixed(9)), o.map(x => +x.toFixed(9)));
  for (let i = 0; i < 300; i++) c.acercarA(0.5, 0.9, 0.1);
  const t = c.objetivo.slice();
  c.acercarA(0.5, 0.9, 0.1);
  assert.deepEqual(c.objetivo, t);
});

test('acercarA se frena a `margen` de un nodo en la línea de mira y no lo atraviesa', () => {
  const c = Camara.crear();
  c.yaw = 0; c.pitch = 0; c.objetivo = [0, 0, 0]; c.dist = 50; c.dist0 = 50;
  c.obstaculos = new Float32Array([0, 0, 20]);   // entre la cámara (z = 50) y el objetivo
  for (let i = 0; i < 200; i++) c.acercarA(0.9, 0.5, 0.5);
  const p = c.posicion();
  assert.ok(Math.hypot(p[0], p[1], p[2] - 20) >= c.margen - 1e-9, 'dentro del margen');
  assert.ok(p[2] > 20, 'cruzó el nodo');
  assert.ok(p[2] - 20 < c.margen + 1e-6, 'se frenó antes de tocarlo');
});

test('acercarA con un paso enorme tampoco salta un nodo, y sin obstáculos llega al tope', () => {
  const c = Camara.crear();
  c.yaw = 0; c.pitch = 0; c.objetivo = [0, 0, 0]; c.dist = 50; c.dist0 = 50;
  c.obstaculos = new Float32Array([0.1, 0, 20]);
  c.acercarA(0.01, 0.5, 0.5);
  assert.ok(c.posicion()[2] > 20);
  const d = Camara.crear();
  d.dist = 50; d.dist0 = 50; d.acercarA(0.001, 0.5, 0.5);
  assert.equal(d.dist, 0.5);
});

test('un nodo dentro del margen no impide alejarse', () => {
  const c = Camara.crear();
  c.yaw = 0; c.pitch = 0; c.objetivo = [0, 0, 0]; c.dist = 5; c.dist0 = 50;
  c.obstaculos = new Float32Array([0, 0, 5.1]);
  c.acercar(2);
  assert.equal(c.dist, 10);
});

test('acercarA con una nube aleatoria: la cámara nunca queda a menos de `margen` de un nodo', () => {
  const m = 3000, P = new Float32Array(3 * m);
  let s = 11; for (let i = 0; i < P.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; P[i] = (s / 2 ** 32) * 20 - 10; }
  const minimo = () => { const p = c.posicion(); let r = Infinity; for (let i = 0; i < P.length; i += 3) r = Math.min(r, Math.hypot(P[i] - p[0], P[i + 1] - p[1], P[i + 2] - p[2])); return r; };
  const c = Camara.crear({ aspecto: 1.5 });
  c.encuadrar(P); c.obstaculos = P; c.yaw = 0.3; c.pitch = 0.2;
  assert.ok(minimo() > c.margen);
  let frenos = 0;
  for (let paso = 0; paso < 600; paso++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const antes = c.dist;
    c.acercarA(paso % 5 === 0 ? 0.6 : 0.97, (s % 1000) / 1000, ((s >> 10) % 1000) / 1000);
    assert.ok(minimo() >= c.margen - 1e-4, `paso ${paso}: ${minimo()}`);
    if (c.dist > antes - 1e-9) frenos++;
    if (paso % 100 === 99) { c.acercar(4); c.orbitar(0.7, 0.1); if (minimo() < c.margen) c.acercar(4); }   // se aleja y gira
  }
  assert.ok(frenos > 0, 'nunca se frenó: la nube no estorba');
});

test('un nodo grande (margen propio en `grandes`) frena a su margen, no al general', () => {
  const c = Camara.crear();
  c.yaw = 0; c.pitch = 0; c.objetivo = [0, 0, 0]; c.dist = 50; c.dist0 = 50;
  c.obstaculos = new Float32Array([100, 0, 0]);   // lejos: solo cuenta el grande
  c.grandes = new Float32Array([0, 0, 20, 1]);
  for (let i = 0; i < 200; i++) c.acercarA(0.9, 0.5, 0.5);
  const dz = c.posicion()[2] - 20;
  assert.ok(dz >= 1 - 1e-9 && dz < 1 + 1e-6, 'debe quedar a 1 del centro, quedó a ' + dz);
});
