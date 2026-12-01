const test = require('node:test');
const assert = require('node:assert');
const G = require('../app/guion.js');

test('a 0,5 s: rótulo sobre el árbol final de la jugada 11, atenuado, con la posición de la jugada 10', () => {
  const e = G.estado(0.5);
  assert.strictEqual(e.escena, 'opera11');
  assert.ok(e.atenuar && !e.resumen);
  assert.strictEqual(e.fen, G.FEN.jugada10);
  assert.match(e.titulo, /Ópera/);
});

test('a 4 s: la búsqueda de la jugada 10 va por el 60 %', () => {
  const e = G.estado(4);
  assert.strictEqual(e.escena, 'v4');
  assert.ok(Math.abs(e.progreso - 0.6) < 1e-9);
  assert.ok(!e.linea && e.prevista === null);
  assert.strictEqual(e.jugada, 'b7b5');   // sigue marcada la última jugada de la partida, 9…b5
});

test('a 6,5 s: búsqueda acabada, enseña la jugada elegida sin hacerla todavía', () => {
  const e = G.estado(6.5);
  assert.strictEqual(e.fen, G.FEN.jugada10);
  assert.strictEqual(e.prevista, 'c3b5');
  assert.deepStrictEqual(e.jugadas, []);
  assert.ok(!e.cuenta);
});

test('a 8,5 s: ya jugó 10…cxb5 y se ve la línea de la búsqueda acabada', () => {
  const e = G.estado(8.5);
  assert.strictEqual(e.escena, 'v4');
  assert.strictEqual(e.progreso, 1);
  assert.ok(e.linea);
  assert.strictEqual(e.fen, G.FEN.jugada11);
  assert.strictEqual(e.jugada, 'c6b5');
  assert.strictEqual(e.prevista, null);
  assert.deepStrictEqual(e.jugadas, ['10.Cxb5', 'cxb5']);
});

test('a 11,5 s: la búsqueda de la jugada 11 va por la mitad, con la cuenta en vivo y la última jugada marcada', () => {
  const e = G.estado(11.5);
  assert.ok(e.cuenta);
  assert.strictEqual(e.jugada, 'c6b5');
  assert.strictEqual(e.escena, 'opera11');
  assert.ok(Math.abs(e.progreso - 0.5) < 1e-9);
  assert.ok(!e.atenuar);
});

test('a 17 s: resumen sobre el árbol final de la jugada 11, con la secuencia completa', () => {
  const e = G.estado(17);
  assert.deepStrictEqual(e.jugadas, ['10.Cxb5', 'cxb5', '11.Axb5+']);
  assert.ok(e.resumen && e.atenuar);
  assert.strictEqual(e.fen, G.FEN.trasAxb5);
});

test('el bucle empalma: el final y el principio enseñan el mismo árbol completo y atenuado', () => {
  const fin = G.estado(G.DURACION - 1e-6), ini = G.estado(G.DURACION);
  assert.deepStrictEqual([fin.escena, fin.progreso, fin.atenuar], [ini.escena, ini.progreso, ini.atenuar]);
  assert.deepStrictEqual(G.estado(G.DURACION + 4), G.estado(4));
  assert.deepStrictEqual(G.estado(-1), G.estado(G.DURACION - 1));
});

test('el avance de cada búsqueda crece de 0 a 1 sin saltos hacia atrás', () => {
  let antes = { escena: null, progreso: 0 };
  for (let t = 0; t < G.DURACION; t += 0.05) {
    const e = G.estado(t);
    assert.ok(e.progreso >= 0 && e.progreso <= 1);
    if (e.escena === antes.escena && !e.atenuar && !antes.atenuar) assert.ok(e.progreso >= antes.progreso - 1e-9, 't=' + t);
    antes = e;
  }
});

test('resumen: cifras de las dos grabaciones y la estimación marcada', () => {
  const r = G.resumen([
    { nodos_reales: 1141349, profundidad: 14, tiempo_real_s: 0.9491, podas_reales: 21682930, sin_poda: 2.6094907787151899e22, sin_poda_estimado: true },
    { nodos_reales: 1353424, profundidad: 11, tiempo_real_s: 1.016, podas_reales: 24019499, sin_poda: 3.28e17, sin_poda_estimado: true },
  ]);
  assert.deepStrictEqual(r.lineas.map(l => l.jugada), ['10.Cxb5', '11.Axb5+']);
  assert.strictEqual(r.lineas[0].texto, '1,14 millones de posiciones · profundidad 14 · 0,95 s');
  assert.strictEqual(r.podas, '45,7 millones de ramas descartadas por el camino');
  assert.strictEqual(r.sinPoda, 'Sin descartar nada: unos 26.000 trillones de posiciones (estimado)');
});

test('enorme: dos cifras significativas', () => {
  assert.strictEqual(G.enorme(3.28e17), '330.000 billones');
  assert.strictEqual(G.enorme(2.6094e22), '26.000 trillones');
  assert.strictEqual(G.enorme(4.7e13), '47 billones');
});
