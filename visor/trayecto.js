// Movimiento de la cámara: vuelo suave entre dos poses y recorrido automático. Solo matemática, sin DOM ni GPU.
// Script clásico: window.Trayecto / module.exports.
(function () {
  'use strict';

  const DURACION_VUELO = 0.8;
  const suave = x => x * x * (3 - 2 * x);   // smoothstep
  const mezclar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };

  // direcciones de mirada del recorrido automático
  const DIR0 = norm([0.55, 0.45, 1]);
  const DIR1 = norm([0.9, 0.35, 0.6]);
  const DIR2 = norm([-0.5, 0.3, 1]);
  const DIR3 = norm([0.25, 0.9, 0.45]);   // ligeramente cenital

  // Vuelo desde la pose de la cámara (objetivo, dist, yaw, pitch) hasta la dada, por el camino angular más corto.
  function crearVuelo(camara, objetivo, dist, yaw, pitch) {
    let dy = yaw - camara.yaw;
    dy -= 2 * Math.PI * Math.round(dy / (2 * Math.PI));
    return { t: 0, o0: camara.objetivo.slice(), d0: camara.dist, y0: camara.yaw, p0: camara.pitch, o1: objetivo, d1: dist, dy, p1: pitch };
  }

  // Avanza el vuelo dt segundos (lo modifica) y devuelve la pose { objetivo, dist, yaw, pitch, fin }.
  function avanzarVuelo(vuelo, dt) {
    vuelo.t = Math.min(1, vuelo.t + dt / DURACION_VUELO);
    const f = suave(vuelo.t);
    return {
      objetivo: mezclar(vuelo.o0, vuelo.o1, f),
      dist: vuelo.d0 + (vuelo.d1 - vuelo.d0) * f,
      yaw: vuelo.y0 + vuelo.dy * f,
      pitch: vuelo.p0 + (vuelo.p1 - vuelo.p0) * f,
      fin: vuelo.t >= 1,
    };
  }

  // Frena un paso del vuelo si, al acercarse, la cámara tocaría un nodo (como el zoom de camara.js).
  // antes y pose: { objetivo, dist, pose de la cámara en `posicion` }; libre(t) = fracción libre del tramo.
  // Devuelve la pose recortada y si se frenó. Al alejarse nunca frena: así «volver a casa» sale de dentro del árbol.
  function limitarPaso(antes, pose, tramoLibre) {
    if (pose.dist >= antes.dist) return { pose, frenado: false };
    const t = tramoLibre();
    if (t >= 1) return { pose, frenado: false };
    return { pose: { ...pose, objetivo: mezclar(antes.objetivo, pose.objetivo, t), dist: antes.dist + (pose.dist - antes.dist) * t }, frenado: true };
  }

  // Pose del recorrido automático, p en 0..1: raíz → conjunto → final de la línea → vista cenital.
  // info = { centro, raiz, finLinea }; radio: el mayor de las vistas que se ven (misma escala en todas);
  // aspecto: ancho/alto del lienzo (en uno estrecho hace falta más distancia para que quepa).
  function poseRecorrido(info, p, radio, aspecto) {
    radio *= aspecto < 1 ? 1.7 : 1;
    const rama = info.finLinea || info.centro;
    const ks = [
      { t: 0, o: info.raiz, dir: DIR0, dist: 15 },
      { t: 0.3, o: info.centro, dir: DIR1, dist: 1.5 * radio },
      { t: 0.7, o: rama, dir: DIR2, dist: Math.min(70, Math.max(25, 0.4 * radio)) },
      { t: 1, o: info.centro, dir: DIR3, dist: 1.5 * radio },
    ];
    let i = 0;
    while (i < ks.length - 2 && p > ks[i + 1].t) i++;
    const a = ks[i], b = ks[i + 1];
    const f = suave(Math.min(1, Math.max(0, (p - a.t) / (b.t - a.t))));
    const dir = norm(mezclar(a.dir, b.dir, f));
    return { objetivo: mezclar(a.o, b.o, f), dist: a.dist + (b.dist - a.dist) * f, pitch: Math.asin(dir[1]), yaw: Math.atan2(dir[0], dir[2]) };
  }

  const Trayecto = { crearVuelo, avanzarVuelo, limitarPaso, poseRecorrido };
  if (typeof module !== 'undefined' && module.exports) module.exports = Trayecto;
  else window.Trayecto = Trayecto;
})();
