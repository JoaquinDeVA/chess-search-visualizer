// Cámara orbital para WebGPU: órbita, zoom, desplazamiento y matriz vista-proyección (profundidad 0..1,
// columnas seguidas como pide WGSL). Sin DOM ni GPU. Script clásico: window.Camara / module.exports.
(function () {
  'use strict';

  const LIMITE_PITCH = Math.PI / 2 - 0.01;

  function multiplicar(a, b) {   // a · b, ambas 4x4 por columnas
    const r = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + f] * b[c * 4 + k];
      r[c * 4 + f] = s;
    }
    return r;
  }

  function crear({ fov = 45, aspecto = 1, cerca = 0.1, lejos = 4000 } = {}) {
    const cam = { fov, aspecto, cerca, lejos, objetivo: [0, 0, 0], yaw: 0.5, pitch: 0.4, dist: 50, radio: 0, dist0: 50,
      obstaculos: null, margen: 0.3, grandes: null };   // obstaculos: x,y,z seguidos de los nodos que el zoom no atraviesa

    cam.posicion = () => {
      const cp = Math.cos(cam.pitch);
      return [cam.objetivo[0] + cam.dist * cp * Math.sin(cam.yaw),
              cam.objetivo[1] + cam.dist * Math.sin(cam.pitch),
              cam.objetivo[2] + cam.dist * cp * Math.cos(cam.yaw)];
    };

    // ejes de la cámara: derecha y arriba, en el mundo
    function ejes() {
      const e = cam.posicion(), t = cam.objetivo;
      let f = [t[0] - e[0], t[1] - e[1], t[2] - e[2]];
      const lf = Math.hypot(...f); f = f.map(x => x / lf);
      let d = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0];   // f × (0,1,0)
      const ld = Math.hypot(...d); d = d.map(x => x / ld);
      const u = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]];   // d × f
      return { e, f, d, u };
    }

    cam.matriz = () => {
      const { e, f, d, u } = ejes();
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const vista = new Float32Array([
        d[0], u[0], -f[0], 0,
        d[1], u[1], -f[1], 0,
        d[2], u[2], -f[2], 0,
        -dot(d, e), -dot(u, e), dot(f, e), 1,
      ]);
      const g = 1 / Math.tan(cam.fov * Math.PI / 360), n = cam.cerca, l = cam.lejos;
      const proy = new Float32Array([
        g / cam.aspecto, 0, 0, 0,
        0, g, 0, 0,
        0, 0, l / (n - l), -1,
        0, 0, n * l / (n - l), 0,
      ]);
      return multiplicar(proy, vista);
    };

    // punto del mundo -> { x, y en 0..1 con y hacia abajo, w } (w <= 0: detrás de la cámara)
    cam.proyectar = p => {
      const m = cam.matriz();
      const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w;
      const y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
      return { x: x * 0.5 + 0.5, y: 0.5 - y * 0.5, w };
    };

    cam.orbitar = (dYaw, dPitch) => {
      cam.yaw += dYaw;
      cam.pitch = Math.max(-LIMITE_PITCH, Math.min(LIMITE_PITCH, cam.pitch + dPitch));
    };
    // distancia entre 0,5 y el triple de la del encuadre: más lejos el árbol se pierde y no hay vuelta
    cam.acercar = factor => { cam.dist = Math.min(3 * cam.dist0, Math.max(0.5, cam.dist * factor)); };
    // Como acercar, pero el punto del plano del objetivo que está bajo (nx, ny) (0..1, y hacia abajo) se
    // queda bajo el cursor: el objetivo se mueve la diferencia de lo que ese punto se separa del centro.
    cam.acercarA = (factor, nx, ny) => {
      const antes = cam.dist, o0 = cam.objetivo.slice(), p0 = cam.posicion();
      cam.acercar(factor);
      const k = antes - cam.dist;   // el ancho y el alto visibles son proporcionales a la distancia
      if (k === 0) return;
      const { d, u } = ejes();
      const alto = 2 * Math.tan(cam.fov * Math.PI / 360), ancho = alto * cam.aspecto;
      const ex = (2 * nx - 1) * ancho / 2 * k, ey = (1 - 2 * ny) * alto / 2 * k;
      for (let i = 0; i < 3; i++) cam.objetivo[i] += ex * d[i] + ey * u[i];
      // al acercarse, la cámara se frena al tocar un nodo: la posición es lineal en (objetivo, dist), así que
      // basta repartir el paso con la fracción t del trayecto que queda libre
      if (k > 0 && cam.obstaculos) {
        const t = tramoLibre(p0, cam.posicion());
        if (t < 1) {
          cam.dist = antes + (cam.dist - antes) * t;
          for (let i = 0; i < 3; i++) cam.objetivo[i] = o0[i] + (cam.objetivo[i] - o0[i]) * t;
        }
      }
    };
    // Rejilla hash de los obstáculos (celda 2·margen), construida la primera vez que hace falta: así un paso de
    // rueda mira solo las celdas que toca su trayecto y no los ~500 k nodos.
    let rejilla = null;
    function construir(P, margen) {
      const C = 2 * margen, m = P.length / 3, H = 2 ** Math.ceil(Math.log2(Math.max(2, 2 * m)));
      const cabeza = new Int32Array(H).fill(-1), sig = new Int32Array(m);
      for (let i = 0; i < m; i++) {
        const h = cubo(Math.floor(P[3 * i] / C), Math.floor(P[3 * i + 1] / C), Math.floor(P[3 * i + 2] / C), H);
        sig[i] = cabeza[h]; cabeza[h] = i;
      }
      return { P, margen, C, H, cabeza, sig };
    }
    const cubo = (a, b, c, H) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (H - 1);

    // construye la rejilla antes del primer zoom (la escena lo pide en un momento ocioso)
    cam.preparar = () => { if (cam.obstaculos && (!rejilla || rejilla.P !== cam.obstaculos)) rejilla = construir(cam.obstaculos, cam.margen); };

    // Fracción (0..1) del trayecto a→b que se recorre sin acercar la cámara a menos de `margen` de un nodo.
    // Un nodo que ya estaba dentro del margen solo bloquea si el trayecto sigue acercándose a él.
    function tramoLibre(a, b) {
      const P = cam.obstaculos, mg2 = cam.margen * cam.margen;
      const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
      if (l2 === 0) return 1;
      const l = Math.sqrt(l2);
      let mejor = 1;
      // nodos de disco mayor que el margen (raíz, ply 1…): lista corta con su propio margen (x, y, z, margen)
      function grandes() {
        const G = cam.grandes;
        if (G) for (let i = 0; i < G.length; i += 4) probar(i, G, G[i + 3] * G[i + 3]);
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
      if (!rejilla || rejilla.P !== P || rejilla.margen !== cam.margen) rejilla = construir(P, cam.margen);
      const { C, H, cabeza, sig } = rejilla, mg = cam.margen;
      const lo = [0, 1, 2].map(k => Math.floor((Math.min(a[k], b[k]) - mg) / C)), hi = [0, 1, 2].map(k => Math.floor((Math.max(a[k], b[k]) + mg) / C));
      if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 2000) {   // trayecto largo: más barato mirarlos todos
        for (let i = 0; i < P.length; i += 3) probar(i, P, mg2);
        return grandes();
      }
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        for (let j = cabeza[cubo(x, y, z, H)]; j >= 0; j = sig[j]) probar(3 * j, P, mg2);
      }
      return grandes();
    }
    // desplazamiento en fracciones de pantalla (de -1 a 1 es el ancho/alto visible a la distancia del objetivo)
    cam.desplazar = (dx, dy) => {
      const { d, u } = ejes();
      const alto = 2 * cam.dist * Math.tan(cam.fov * Math.PI / 360), ancho = alto * cam.aspecto;
      for (let k = 0; k < 3; k++) cam.objetivo[k] += (-dx * ancho * d[k] + dy * alto * u[k]) / 2;
    };

    // Encuadra los puntos (x,y,z seguidos) con margen < 1: objetivo en el centro de su caja y distancia que
    // meta la esfera que los contiene.
    cam.encuadrar = (pos, margen = 0.9) => {
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
        if (pos[i + k] < mn[k]) mn[k] = pos[i + k];
        if (pos[i + k] > mx[k]) mx[k] = pos[i + k];
      }
      cam.objetivo = mn.map((v, k) => (v + mx[k]) / 2);
      let r2 = 1;
      for (let i = 0; i < pos.length; i += 3) {
        r2 = Math.max(r2, (pos[i] - cam.objetivo[0]) ** 2 + (pos[i + 1] - cam.objetivo[1]) ** 2 + (pos[i + 2] - cam.objetivo[2]) ** 2);
      }
      const medio = Math.min(cam.fov * Math.PI / 360, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspecto));
      cam.dist = Math.sqrt(r2) / Math.sin(medio) / margen;
      cam.lejos = Math.max(cam.lejos, cam.dist * 4);
      cam.radio = Math.sqrt(r2); cam.dist0 = cam.dist;
    };

    // Profundidad máxima (distancia a lo largo de la mirada) que se dibuja. Con el árbol entero a la vista
    // llega al fondo; al acercarse, el grosor detrás del objetivo se reduce en proporción y la parte de
    // atrás deja de dibujarse. Sin encuadre previo, sin corte.
    cam.corte = () => cam.radio > 0 ? cam.dist + cam.radio * Math.min(1, cam.dist / cam.dist0) : Infinity;

    return cam;
  }

  const Camara = { crear, multiplicar };
  if (typeof module !== 'undefined' && module.exports) module.exports = Camara;
  else window.Camara = Camara;
})();
