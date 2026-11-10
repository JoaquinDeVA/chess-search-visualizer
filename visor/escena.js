// Escena three.js: nodos, aristas, podas y línea elegida. Script clásico: window.crearEscena.
(function () {
  'use strict';

  // Colores de los tipos de nodo; los mismos que las muestras de estilo.css (leyenda del panel y la ayuda).
  // La evaluación (Arbol.colorEval) usa el eje azul-naranja; estos se distinguen de ella por tono,
  // brillo o tamaño también con daltonismo.
  const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(x => x / 255);
  const COLOR_QUIESCENCIA = rgb(0x3FCBAA);   // verde agua: capturas revisadas a fondo (y esferas más pequeñas)
  const COLOR_BLANCO = rgb(0xFFFFFF);        // fin de partida (y esferas más grandes)
  const FONDO = rgb(0x0D1117);
  const COLOR_TABLA = rgb(0x46506A);         // apagado: ya vista por otro camino, no se vuelve a mirar
  const COLOR_FINAL = rgb(0xE27BD9);         // magenta: posiciones que ya cubren las tablas de finales
  const COLOR_NULA = rgb(0xF5D547);          // amarillo: el motor pasa el turno (null move)
  const COLOR_RFP = rgb(0x9B7BFF);           // violeta: valorada de un vistazo, sin mirar sus jugadas (RFP)
  const COLOR_CORTA = rgb(0xA6E05A);         // lima: mirada menos a fondo (LMR e IIR)
  const COLOR_ARISTA = rgb(0x2A3242);       // oscuras: el color de los nodos manda sobre las ramas
  const COLOR_PODA = 0x7A8499;
  const COLOR_LINEA = 0xFFFFFF;              // línea elegida: blanca, lo más brillante de la escena
  const APAGADO = 0.85;            // fuera del subárbol enfocado, el color se acerca al fondo
  const DURACION_FUNDIDO = 0.4;
  const DURACION_VUELO = 0.8;
  const PLY_ESFERAS = 3;           // hasta este ply, esferas; más abajo, puntos (con millones de nodos)
  const TAM_PUNTO = 0.36;          // diámetro de un punto, como una esfera de ply 3

  function radio(ply, tipo) {
    if (tipo === 1) return 0.14;
    const r = ply === 0 ? 0.9 : ply === 1 ? 0.45 : ply === 2 ? 0.3 : 0.18;
    return tipo === 3 ? r * 1.6 : r;
  }

  // Cuántos valores de la lista ascendente son menores que v.
  function menores(lista, v) {
    let lo = 0, hi = lista.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (lista[mid] < v) lo = mid + 1; else hi = mid; }
    return lo;
  }

  // Textura de un círculo para que los puntos sean redondos.
  function texturaCirculo() {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = 64;
    const g = lienzo.getContext('2d');
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(32, 32, 30, 0, 2 * Math.PI); g.fill();
    return new THREE.CanvasTexture(lienzo);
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

    // ---- capacidad: la mayor iteración (y, para las esferas, la que más nodos altos tiene)
    let capacidad = 1, capEsferas = 1, plyMaximo = 0;
    for (const it of iters) {
      capacidad = Math.max(capacidad, it.ultimo - it.primero + 1);
      let e = 0;
      for (let g = it.primero; g <= it.ultimo; g++) {
        if (c.ply[g] <= PLY_ESFERAS) e++;
        if (c.ply[g] > plyMaximo) plyMaximo = c.ply[g];
      }
      capEsferas = Math.max(capEsferas, e);
    }

    // nodos altos: una sola malla instanciada de esferas de poca resolución
    const matNodos = new THREE.MeshLambertMaterial({ transparent: true });
    const nodos = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), matNodos, capEsferas);
    nodos.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capEsferas * 3), 3);
    nodos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    nodos.frustumCulled = false;
    nodos.count = 0;
    scene.add(nodos);

    // nodos profundos: puntos redondos, de al menos 2,5 píxeles para que no desaparezcan de lejos
    // (en el proyector, uno de 1,5 píxeles se emborrona con el fondo y su color no se distingue)
    const geoPuntos = new THREE.BufferGeometry();
    geoPuntos.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacidad * 3), 3));
    geoPuntos.setAttribute('color', new THREE.BufferAttribute(new Float32Array(capacidad * 3), 3));
    const matPuntos = new THREE.PointsMaterial({ size: TAM_PUNTO, vertexColors: true, map: texturaCirculo(),
      alphaTest: 0.5, transparent: true });
    matPuntos.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>',
        'gl_PointSize = max(gl_PointSize, 2.5);\n#include <logdepthbuf_vertex>');
    };
    const puntos = new THREE.Points(geoPuntos, matPuntos);
    puntos.frustumCulled = false;
    scene.add(puntos);

    // aristas: un segmento por nodo con padre, con color propio para poder apagarlas
    const geoAristas = new THREE.BufferGeometry();
    geoAristas.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacidad * 6), 3));
    geoAristas.setAttribute('color', new THREE.BufferAttribute(new Float32Array(capacidad * 6), 3));
    const matAristas = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5 });
    const aristas = new THREE.LineSegments(geoAristas, matAristas);
    aristas.frustumCulled = false;
    scene.add(aristas);

    // podas: un segmento corto hacia fuera en cada nodo con ramas descartadas
    const geoPodas = new THREE.BufferGeometry();
    geoPodas.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacidad * 6), 3));
    const matPodas = new THREE.LineBasicMaterial({ color: COLOR_PODA, transparent: true, opacity: 0.45 });
    const podas = new THREE.LineSegments(geoPodas, matPodas);
    podas.frustumCulled = false;
    scene.add(podas);

    // línea elegida: tubo blanco con un halo más ancho (sin luces)
    const lineaGrupo = new THREE.Group();
    lineaGrupo.visible = false;
    scene.add(lineaGrupo);

    // ---- estado de la iteración cargada
    let iterCargada = 0, primero = 0, cuenta = 0, posiciones = null;
    // índices locales (ascendentes) de lo que hay en cada buffer, para cortar por «visibles»
    let idxEsferas = new Int32Array(0), idxPuntos = new Int32Array(0), idxAristas = new Int32Array(0), idxPodas = new Int32Array(0);
    let visibles = 0;
    let fundido = 1;
    let plyFiltro = plyMaximo;     // se dibuja hasta este ply
    let foco = -1, focoFin = -1;   // subárbol enfocado: nodos globales foco..focoFin-1
    const cacheUbicaciones = {};

    function ubicar(k) {
      if (!cacheUbicaciones[k]) {
        const r = arbol.iteracion(k);
        cacheUbicaciones[k] = Arbol.disponer(arbol, r.primero, r.ultimo);
      }
      return cacheUbicaciones[k];
    }

    function colorNodo(g) {
      const tipo = c.tipo[g];
      return tipo === 3 ? COLOR_BLANCO : tipo === 4 ? COLOR_NULA : c.final && c.final[g] ? COLOR_FINAL : tipo === 1 ? COLOR_QUIESCENCIA
        : tipo === 2 ? COLOR_TABLA : tipo === 6 ? COLOR_RFP : tipo === 5 || tipo === 7 ? COLOR_CORTA : Arbol.colorEval(c.eval[g]);
    }

    // Escribe rgb en arr[o..o+2], apagado si hay foco y el nodo global g queda fuera.
    function pintar(arr, o, rgb, g) {
      const f = foco >= 0 && (g < foco || g >= focoFin) ? APAGADO : 0;
      arr[o] = rgb[0] + (FONDO[0] - rgb[0]) * f;
      arr[o + 1] = rgb[1] + (FONDO[1] - rgb[1]) * f;
      arr[o + 2] = rgb[2] + (FONDO[2] - rgb[2]) * f;
    }

    function colorear() {
      const ce = nodos.instanceColor.array, cp = geoPuntos.attributes.color.array, ca = geoAristas.attributes.color.array;
      for (let j = 0; j < idxEsferas.length; j++) { const g = primero + idxEsferas[j]; pintar(ce, 3 * j, colorNodo(g), g); }
      for (let j = 0; j < idxPuntos.length; j++) { const g = primero + idxPuntos[j]; pintar(cp, 3 * j, colorNodo(g), g); }
      for (let j = 0; j < idxAristas.length; j++) {
        const g = primero + idxAristas[j];
        pintar(ca, 6 * j, COLOR_ARISTA, g); pintar(ca, 6 * j + 3, COLOR_ARISTA, g);
      }
      nodos.instanceColor.needsUpdate = true;
      geoPuntos.attributes.color.needsUpdate = true;
      geoAristas.attributes.color.needsUpdate = true;
    }

    function cargarIteracion(k) {
      const r = arbol.iteracion(k);
      if (!r) return;
      if (k !== iterCargada && (foco < r.primero || foco > r.ultimo)) foco = -1;   // el foco era de otra iteración
      iterCargada = k; primero = r.primero; cuenta = r.ultimo - r.primero + 1;
      posiciones = ubicar(k);
      const m = nodos.instanceMatrix.array, pp = geoPuntos.attributes.position.array;
      const a = geoAristas.attributes.position.array, p = geoPodas.attributes.position.array;
      const esf = [], pun = [], ari = [], pod = [];
      for (let i = 0; i < cuenta; i++) {
        const g = primero + i, ply = c.ply[g], tipo = c.tipo[g];
        if (ply > plyFiltro) continue;
        const x = posiciones[3 * i], y = posiciones[3 * i + 1], z = posiciones[3 * i + 2];
        if (ply <= PLY_ESFERAS) {
          const s = radio(ply, tipo), o = 16 * esf.length;
          m[o] = s; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
          m[o + 4] = 0; m[o + 5] = s; m[o + 6] = 0; m[o + 7] = 0;
          m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = s; m[o + 11] = 0;
          m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
          esf.push(i);
        } else {
          const o = 3 * pun.length;
          pp[o] = x; pp[o + 1] = y; pp[o + 2] = z;
          pun.push(i);
        }
        if (c.padre[g] >= 0) {
          const pa = c.padre[g] - primero, o = 6 * ari.length;
          a[o] = posiciones[3 * pa]; a[o + 1] = posiciones[3 * pa + 1]; a[o + 2] = posiciones[3 * pa + 2];
          a[o + 3] = x; a[o + 4] = y; a[o + 5] = z;
          ari.push(i);
        }
        const n = arbol.podas(g);
        if (n > 0) {
          // hacia fuera (radial) y un poco hacia abajo; la raíz va recta hacia abajo
          let dx = x, dz = z;
          const h = Math.hypot(dx, dz);
          if (h > 1e-6) { dx /= h; dz /= h; } else { dx = 0; dz = 0; }
          const dy = -0.6, l = Math.hypot(dx, dy, dz), len = 1 + Math.log2(n);
          const o2 = 6 * pod.length;
          p[o2] = x; p[o2 + 1] = y; p[o2 + 2] = z;
          p[o2 + 3] = x + dx / l * len; p[o2 + 4] = y + dy / l * len; p[o2 + 5] = z + dz / l * len;
          pod.push(i);
        }
      }
      idxEsferas = Int32Array.from(esf); idxPuntos = Int32Array.from(pun);
      idxAristas = Int32Array.from(ari); idxPodas = Int32Array.from(pod);
      nodos.instanceMatrix.needsUpdate = true;
      geoPuntos.attributes.position.needsUpdate = true;
      geoAristas.attributes.position.needsUpdate = true;
      geoPodas.attributes.position.needsUpdate = true;
      colorear();
      aplicarVisibles();
    }

    let margenIzq = 0, margenDer = 0;   // píxeles de los lados tapados por el panel: el encuadre usa el resto

    // datos para el recorrido de cámara
    const info = { centro: new THREE.Vector3(), radio: 1, raiz: new THREE.Vector3(), finLinea: null };
    const casa = { objetivo: new THREE.Vector3(), posicion: new THREE.Vector3() };   // vista de encuadrar()

    // línea elegida: solo existe en la última iteración
    const lineaNodos = [];   // nodos globales de la línea, de la raíz hacia abajo
    for (let g = ultima.primero; g <= ultima.ultimo; g++) if (arbol.esLinea[g]) lineaNodos.push(g);
    (function crearLinea() {
      const pos = ubicar(ultima.profundidad);
      const pts = lineaNodos.map(g => { const i = g - ultima.primero; return new THREE.Vector3(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); });
      if (pts.length < 2) return;
      const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const nucleo = new THREE.Mesh(new THREE.TubeGeometry(curva, 12 * pts.length, 0.3, 8, false),
        new THREE.MeshBasicMaterial({ color: COLOR_LINEA }));
      const halo = new THREE.Mesh(new THREE.TubeGeometry(curva, 12 * pts.length, 0.8, 8, false),
        new THREE.MeshBasicMaterial({ color: COLOR_LINEA, transparent: true, opacity: 0.18, depthWrite: false }));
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
      casa.objetivo.copy(centro); casa.posicion.copy(camara.position);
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
      nodos.count = menores(idxEsferas, visibles);
      puntos.geometry.setDrawRange(0, menores(idxPuntos, visibles));
      aristas.geometry.setDrawRange(0, 2 * menores(idxAristas, visibles));
      podas.geometry.setDrawRange(0, 2 * menores(idxPodas, visibles));
    }

    function aplicarOpacidad() {
      matNodos.opacity = fundido;
      matPuntos.opacity = fundido;
      matAristas.opacity = 0.5 * fundido;
      matPodas.opacity = 0.45 * fundido;
      const transp = fundido < 1;
      if (matNodos.transparent !== transp) { matNodos.transparent = transp; matNodos.needsUpdate = true; }
    }

    // vuelo de cámara: de donde está a { objetivo, posicion } en DURACION_VUELO
    let vuelo = null;
    function volar(objetivo, posicion) {
      vuelo = { t: 0, o0: controles.target.clone(), p0: camara.position.clone(), o1: objetivo, p1: posicion };
    }

    const escena = {
      camara, controles, renderer, info, plyMaximo, lineaNodos,
      get foco() { return foco; },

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

      // Solo se dibuja hasta el ply dado.
      filtrar(ply) {
        if (ply === plyFiltro) return;
        plyFiltro = ply;
        if (iterCargada) cargarIteracion(iterCargada);
      },

      // Vuela hasta el nodo global g y apaga lo que no cuelga de él (sus descendientes van
      // seguidos: la búsqueda es en profundidad).
      enfocar(g) {
        if (c.iter[g] !== iterCargada) cargarIteracion(c.iter[g]);
        foco = g;
        focoFin = g + 1;
        while (focoFin <= primero + cuenta - 1 && c.ply[focoFin] > c.ply[g]) focoFin++;
        colorear();
        // la cámara mira al centro del subárbol desde la dirección de ahora, a una distancia que lo abarque
        const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        for (let j = g; j < focoFin; j++) {
          const i = 3 * (j - primero);
          for (let d = 0; d < 3; d++) { mn[d] = Math.min(mn[d], posiciones[i + d]); mx[d] = Math.max(mx[d], posiciones[i + d]); }
        }
        const centro = new THREE.Vector3((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2);
        const tam = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
        const dir = camara.position.clone().sub(controles.target).normalize();
        volar(centro, centro.clone().addScaledVector(dir, Math.max(8, 1.3 * tam)));
      },

      // Quita el foco y vuelve al encuadre de todo el árbol.
      soltarFoco() {
        if (foco >= 0) { foco = -1; colorear(); }
        volar(casa.objetivo.clone(), casa.posicion.clone());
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
          if (c.ply[primero + i] > plyFiltro) continue;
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

      // El usuario mueve la cámara: se corta el vuelo.
      pararVuelo() { vuelo = null; },

      actualizar(dt) {
        if (fundido < 1) { fundido = Math.min(1, fundido + dt / DURACION_FUNDIDO); }
        if (vuelo) {
          vuelo.t = Math.min(1, vuelo.t + dt / DURACION_VUELO);
          const f = vuelo.t * vuelo.t * (3 - 2 * vuelo.t);
          controles.target.lerpVectors(vuelo.o0, vuelo.o1, f);
          camara.position.lerpVectors(vuelo.p0, vuelo.p1, f);
          if (vuelo.t >= 1) vuelo = null;
        }
        aplicarOpacidad();
        controles.update();
        renderer.render(scene, camara);
      },
    };
    return escena;
  }

  window.crearEscena = crearEscena;
})();
