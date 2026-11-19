// Colisión de la cámara con los nodos: fracción de un trayecto que se recorre sin acercarse a menos de `margen` de
// un nodo. Sin DOM ni GPU. Script clásico: window.Colision / module.exports.
(function () {
  'use strict';

  const cubo = (a, b, c, H) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (H - 1);

  // Rejilla hash de los obstáculos P (x,y,z seguidos; celda 2·margen): un paso mira solo las celdas que toca su
  // trayecto y no los ~500 k nodos.
  function construir(P, margen) {
    const C = 2 * margen, m = P.length / 3, H = 2 ** Math.ceil(Math.log2(Math.max(2, 2 * m)));
    const cabeza = new Int32Array(H).fill(-1), sig = new Int32Array(m);
    for (let i = 0; i < m; i++) {
      const h = cubo(Math.floor(P[3 * i] / C), Math.floor(P[3 * i + 1] / C), Math.floor(P[3 * i + 2] / C), H);
      sig[i] = cabeza[h]; cabeza[h] = i;
    }
    return { P, margen, C, H, cabeza, sig };
  }

  // Cada colisión guarda su rejilla, que se construye la primera vez que hace falta (o con preparar).
  function crear() {
    let rejilla = null;
    const preparar = (P, margen) => { if (P && (!rejilla || rejilla.P !== P || rejilla.margen !== margen)) rejilla = construir(P, margen); };

    // Fracción (0..1) del trayecto a→b que se recorre sin acercar la cámara a menos de `margen` de un nodo.
    // Un nodo que ya estaba dentro del margen solo bloquea si el trayecto sigue acercándose a él.
    // grandes: nodos de disco mayor que el margen (raíz, ply 1…), lista corta (x, y, z, margen) o null.
    function tramoLibre(P, margen, grandes, a, b) {
      const mg2 = margen * margen;
      const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
      if (l2 === 0) return 1;
      const l = Math.sqrt(l2);
      let mejor = 1;
      function probarGrandes() {
        if (grandes) for (let i = 0; i < grandes.length; i += 4) probar(i, grandes, grandes[i + 3] * grandes[i + 3]);
        return mejor;
      }
      function probar(i, P, m2) {
        const wx = P[i] - a[0], wy = P[i + 1] - a[1], wz = P[i + 2] - a[2];
        const w2 = wx * wx + wy * wy + wz * wz;
        const s = (wx * v[0] + wy * v[1] + wz * v[2]) / l2;   // proyección del nodo sobre el trayecto
        if (s <= 0 && w2 >= m2) return;   // detrás del punto de partida
        const sc = s < 0 ? 0 : s > 1 ? 1 : s;
        const dx = wx - sc * v[0], dy = wy - sc * v[1], dz = wz - sc * v[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= m2) return;
        const t = w2 < m2 ? (s > 0 ? 0 : 1) : Math.max(0, s - Math.sqrt(m2 - d2) / l);
        if (t < mejor) mejor = t;
      }
      preparar(P, margen);
      const { C, H, cabeza, sig } = rejilla;
      const lo = [0, 1, 2].map(k => Math.floor((Math.min(a[k], b[k]) - margen) / C)), hi = [0, 1, 2].map(k => Math.floor((Math.max(a[k], b[k]) + margen) / C));
      if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 2000) {   // trayecto largo: más barato mirarlos todos
        for (let i = 0; i < P.length; i += 3) probar(i, P, mg2);
        return probarGrandes();
      }
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        for (let j = cabeza[cubo(x, y, z, H)]; j >= 0; j = sig[j]) probar(3 * j, P, mg2);
      }
      return probarGrandes();
    }

    return { preparar, tramoLibre };
  }

  const Colision = { crear };
  if (typeof module !== 'undefined' && module.exports) module.exports = Colision;
  else window.Colision = Colision;
})();
