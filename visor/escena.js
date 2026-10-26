// Escena three.js: nodos, aristas, podas y línea elegida. Script clásico: window.crearEscena.
(function () {
  'use strict';

  const COLOR_QUIESCENCIA = [0x1F / 255, 0x9E / 255, 0x89 / 255];
  const COLOR_BLANCO = [1, 1, 1];
  const FONDO = [0x0D / 255, 0x11 / 255, 0x17 / 255];
  const COLOR_TABLA = COLOR_BLANCO.map((b, i) => 0.5 * b + 0.5 * FONDO[i]);   // blanco al 50 % sobre el fondo
  const COLOR_FINAL = [0x9B / 255, 0x6B / 255, 0xDF / 255];   // violeta: posiciones que ya cubren las tablas de finales
  const COLOR_NULA = [0xE8 / 255, 0xC5 / 255, 0x47 / 255];   // amarillo: el motor pasa el turno (null move)
  const DURACION_FUNDIDO = 0.4;

  function radio(ply, tipo) {
    if (tipo === 1) return 0.14;
    const r = ply === 0 ? 0.9 : ply === 1 ? 0.45 : ply === 2 ? 0.3 : 0.18;
    return tipo === 3 ? r * 1.6 : r;
  }

  // contenedor: elemento HTML; opciones: { autoGirar: bool }
  function crearEscena(contenedor, grabacion, opciones) {
    opciones = opciones || {};
    const c = grabacion.nodos;
    const arbol = Arbol.preparar(grabacion);
    const iters = grabacion.meta.iteraciones;
    const ultima = iters[iters.length - 1];

    // ---- renderer, cámara, luces
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x0D1117, 1);
    contenedor.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
    const controles = new THREE.OrbitControls(camara, renderer.domElement);
    controles.enableDamping = true;
    controles.dampingFactor = 0.08;
    controles.autoRotate = !!opciones.autoGirar;
    controles.autoRotateSpeed = 0.6;
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const sol = new THREE.DirectionalLight(0xffffff, 0.6);
    sol.position.set(0.4, 1, 0.8);
    scene.add(sol);

    // ---- capacidad: la mayor iteración
    let capacidad = 1;
    for (const it of iters) capacidad = Math.max(capacidad, it.ultimo - it.primero + 1);

    // nodos: una sola malla instanciada de esferas de poca resolución
    const matNodos = new THREE.MeshLambertMaterial({ transparent: true });
    const nodos = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), matNodos, capacidad);
    nodos.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacidad * 3), 3);
    nodos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    nodos.frustumCulled = false;
    nodos.count = 0;
    scene.add(nodos);

    // aristas: un segmento por nodo (la raíz queda degenerada), en el orden del rango
    const geoAristas = new THREE.BufferGeometry();
    geoAristas.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacidad * 6), 3));
    const matAristas = new THREE.LineBasicMaterial({ color: 0x3A4458, transparent: true, opacity: 0.5 });
    const aristas = new THREE.LineSegments(geoAristas, matAristas);
    aristas.frustumCulled = false;
    scene.add(aristas);

    // podas: un segmento corto hacia fuera en cada nodo con ramas descartadas
    const geoPodas = new THREE.BufferGeometry();
    geoPodas.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacidad * 6), 3));
    const matPodas = new THREE.LineBasicMaterial({ color: 0x667085, transparent: true, opacity: 0.4 });
    const podas = new THREE.LineSegments(geoPodas, matPodas);
    podas.frustumCulled = false;
    scene.add(podas);

    // línea elegida: tubo azul con un halo más ancho (sin luces)
    const lineaGrupo = new THREE.Group();
    lineaGrupo.visible = false;
    scene.add(lineaGrupo);

    // ---- estado de la iteración cargada
    let iterCargada = 0, primero = 0, cuenta = 0, posiciones = null;
    let nodoPoda = new Int32Array(0);   // índices locales con podas, ascendentes
    let visibles = 0;
    let fundido = 1;
    const cacheUbicaciones = {};

    function ubicar(k) {
      if (!cacheUbicaciones[k]) {
        const r = arbol.iteracion(k);
        cacheUbicaciones[k] = Arbol.disponer(arbol, r.primero, r.ultimo);
      }
      return cacheUbicaciones[k];
    }

    function cargarIteracion(k) {
      const r = arbol.iteracion(k);
      if (!r) return;
      iterCargada = k; primero = r.primero; cuenta = r.ultimo - r.primero + 1;
      posiciones = ubicar(k);
      const m = nodos.instanceMatrix.array, col = nodos.instanceColor.array;
      const a = geoAristas.attributes.position.array, p = geoPodas.attributes.position.array;
      const conPoda = [];
      let np = 0;
      for (let i = 0; i < cuenta; i++) {
        const g = primero + i, ply = c.ply[g], tipo = c.tipo[g];
        const x = posiciones[3 * i], y = posiciones[3 * i + 1], z = posiciones[3 * i + 2];
        const s = radio(ply, tipo), o = 16 * i;
        m[o] = s; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
        m[o + 4] = 0; m[o + 5] = s; m[o + 6] = 0; m[o + 7] = 0;
        m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = s; m[o + 11] = 0;
        m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
        const rgb = tipo === 3 ? COLOR_BLANCO : tipo === 4 ? COLOR_NULA : c.final && c.final[g] ? COLOR_FINAL : tipo === 1 ? COLOR_QUIESCENCIA
          : tipo === 2 ? COLOR_TABLA : Arbol.colorEval(c.eval[g]);
        col[3 * i] = rgb[0]; col[3 * i + 1] = rgb[1]; col[3 * i + 2] = rgb[2];
        const pa = c.padre[g] >= 0 ? c.padre[g] - primero : i;
        a[6 * i] = posiciones[3 * pa]; a[6 * i + 1] = posiciones[3 * pa + 1]; a[6 * i + 2] = posiciones[3 * pa + 2];
        a[6 * i + 3] = x; a[6 * i + 4] = y; a[6 * i + 5] = z;
        const n = arbol.podas(g);
        if (n > 0) {
          // hacia fuera (radial) y un poco hacia abajo; la raíz va recta hacia abajo
          let dx = x, dz = z;
          const h = Math.hypot(dx, dz);
          if (h > 1e-6) { dx /= h; dz /= h; } else { dx = 0; dz = 0; }
          const dy = -0.6, l = Math.hypot(dx, dy, dz), len = 1 + Math.log2(n);
          const o2 = 6 * np++;
          p[o2] = x; p[o2 + 1] = y; p[o2 + 2] = z;
          p[o2 + 3] = x + dx / l * len; p[o2 + 4] = y + dy / l * len; p[o2 + 5] = z + dz / l * len;
          conPoda.push(i);
        }
      }
      nodoPoda = Int32Array.from(conPoda);
      nodos.instanceMatrix.needsUpdate = true;
      nodos.instanceColor.needsUpdate = true;
      geoAristas.attributes.position.needsUpdate = true;
      geoPodas.attributes.position.needsUpdate = true;
    }

    let margenIzq = 0, margenDer = 0;   // píxeles de los lados tapados por el panel: el encuadre usa el resto

    // datos para el recorrido de cámara
    const info = { centro: new THREE.Vector3(), radio: 1, raiz: new THREE.Vector3(), finLinea: null };

    // línea elegida: solo existe en la última iteración
    (function crearLinea() {
      const pos = ubicar(ultima.profundidad);
      const pts = [];
      for (let i = 0; i <= ultima.ultimo - ultima.primero; i++) {
        if (arbol.esLinea[ultima.primero + i]) pts.push(new THREE.Vector3(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]));
      }
      if (pts.length < 2) return;
      const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const nucleo = new THREE.Mesh(new THREE.TubeGeometry(curva, 12 * pts.length, 0.3, 8, false),
        new THREE.MeshBasicMaterial({ color: 0x4F8BFF }));
      const halo = new THREE.Mesh(new THREE.TubeGeometry(curva, 12 * pts.length, 0.8, 8, false),
        new THREE.MeshBasicMaterial({ color: 0x4F8BFF, transparent: true, opacity: 0.25, depthWrite: false }));
      lineaGrupo.add(halo, nucleo);
      info.finLinea = pts[pts.length - 1].clone();
    })();

    // ---- cámara: encuadra la última iteración (la mayor), igual para todas
    function encuadrar() {
      const pos = ubicar(ultima.profundidad);
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i += 3) {
        for (let d = 0; d < 3; d++) { mn[d] = Math.min(mn[d], pos[i + d]); mx[d] = Math.max(mx[d], pos[i + d]); }
      }
      const centro = new THREE.Vector3((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2);
      controles.target.copy(centro);
      ajustarTamano();
      // dirección de mirada fija; la distancia sale de ajustar todos los nodos al encuadre con margen
      const dir = new THREE.Vector3(0.55, 0.45, 1).normalize();
      camara.position.copy(centro).add(dir);
      camara.lookAt(centro);
      camara.updateMatrixWorld();
      const ejeX = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0);
      const ejeY = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
      const tanV = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)), tanH = tanV * camara.aspect;
      const margen = 0.9;
      let dist = 1;
      for (let i = 0; i < pos.length; i += 3) {
        const dx = pos[i] - centro.x, dy = pos[i + 1] - centro.y, dz = pos[i + 2] - centro.z;
        const px = dx * ejeX.x + dy * ejeX.y + dz * ejeX.z;
        const py = dx * ejeY.x + dy * ejeY.y + dz * ejeY.z;
        const pz = dx * dir.x + dy * dir.y + dz * dir.z;   // hacia la cámara
        dist = Math.max(dist, pz + Math.abs(px) / (tanH * margen), pz + Math.abs(py) / (tanV * margen));
      }
      camara.position.copy(centro).addScaledVector(dir, dist);
      camara.far = dist * 6 + 100;
      camara.updateProjectionMatrix();
      controles.update();
      // datos para el recorrido de cámara: radio de la esfera que contiene el árbol, raíz y final de la línea
      info.centro.copy(centro);
      let r2 = 1;
      for (let i = 0; i < pos.length; i += 3) {
        r2 = Math.max(r2, (pos[i] - centro.x) ** 2 + (pos[i + 1] - centro.y) ** 2 + (pos[i + 2] - centro.z) ** 2);
      }
      info.radio = Math.sqrt(r2);
      info.raiz.set(pos[0], pos[1], pos[2]);
    }
    encuadrar();

    function ajustarTamano() {
      const w = Math.max(1, contenedor.clientWidth), h = Math.max(1, contenedor.clientHeight);
      const libre = Math.max(1, w - margenIzq - margenDer);
      renderer.setSize(w, h);
      camara.aspect = libre / h;
      if (margenIzq > 0 || margenDer > 0) camara.setViewOffset(libre, h, -margenIzq, 0, w, h); else camara.clearViewOffset();
      camara.updateProjectionMatrix();
    }
    window.addEventListener('resize', ajustarTamano);

    function aplicarVisibles() {
      nodos.count = visibles;
      aristas.geometry.setDrawRange(0, 2 * visibles);
      let lo = 0, hi = nodoPoda.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (nodoPoda[mid] < visibles) lo = mid + 1; else hi = mid; }
      podas.geometry.setDrawRange(0, 2 * lo);
    }

    function aplicarOpacidad() {
      matNodos.opacity = fundido;
      matAristas.opacity = 0.5 * fundido;
      matPodas.opacity = 0.4 * fundido;
      const transp = fundido < 1;
      if (matNodos.transparent !== transp) { matNodos.transparent = transp; matNodos.needsUpdate = true; }
    }

    const escena = {
      camara, controles, renderer, info,

      // Recalcula tamaño y encuadre (cuando el contenedor cambia de sitio o de tamaño).
      ajustar(mi, md) { margenIzq = mi || 0; margenDer = md || 0; ajustarTamano(); encuadrar(); },

      // i = nodos de la grabación ya visitados (como en Arbol.contadores): se dibujan los
      // de la iteración en curso y los de las anteriores se ocultan, con un fundido de 0,4 s.
      mostrarHasta(i) {
        if (i <= 0) { visibles = 0; aplicarVisibles(); return; }
        const k = c.iter[Math.min(i, arbol.n) - 1];
        if (k !== iterCargada) {
          cargarIteracion(k);
          fundido = 0;
        }
        visibles = Math.min(cuenta, Math.max(0, i - primero));
        aplicarVisibles();
      },

      iluminarLinea(activo) { lineaGrupo.visible = !!activo && lineaGrupo.children.length > 0; },

      // Nodo global más cercano al punto (x, y) en píxeles del contenedor, o -1.
      nodoBajoRaton(x, y) {
        if (!visibles) return -1;
        const w = contenedor.clientWidth, h = contenedor.clientHeight;
        camara.updateMatrixWorld();
        const vp = new THREE.Matrix4().multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse).elements;
        let mejor = -1, mejorD = 12 * 12, mejorZ = Infinity;
        for (let i = 0; i < visibles; i++) {
          const px = posiciones[3 * i], py = posiciones[3 * i + 1], pz = posiciones[3 * i + 2];
          const cw = vp[3] * px + vp[7] * py + vp[11] * pz + vp[15];
          if (cw <= 0) continue;
          const sx = ((vp[0] * px + vp[4] * py + vp[8] * pz + vp[12]) / cw * 0.5 + 0.5) * w;
          const sy = (0.5 - (vp[1] * px + vp[5] * py + vp[9] * pz + vp[13]) / cw * 0.5) * h;
          const d = (sx - x) * (sx - x) + (sy - y) * (sy - y);
          // gana el más cercano al cursor; a igualdad aproximada, el más próximo a la cámara
          if (d < mejorD && (d < mejorD * 0.5 || cw < mejorZ || mejor < 0)) { mejorD = d; mejorZ = cw; mejor = i; }
        }
        return mejor < 0 ? -1 : primero + mejor;
      },

      actualizar(dt) {
        if (fundido < 1) { fundido = Math.min(1, fundido + dt / DURACION_FUNDIDO); }
        aplicarOpacidad();
        controles.update();
        renderer.render(scene, camara);
      },
    };
    return escena;
  }

  window.crearEscena = crearEscena;
})();
