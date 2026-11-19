// Escena de una grabación: adaptador entre comparar.js y las capas (arbol, estado, camara, render WebGPU).
// Un lienzo, un Render, una Camara y un Estado por grabación; no dibuja nada por sí misma.
// Script clásico: window.crearEscena.
(function () {
  'use strict';

  const DURACION_FUNDIDO = 0.4;

  // datos por nodo global: posición de cada iteración, tipo y color, podas y fútiles
  function empaquetar(c, arbol, iters, n) {
    const { pos, vecino } = Arbol.disponerTodo(arbol, iters, n);
    const meta = new Uint32Array(n), color = new Uint32Array(n), poda = new Float32Array(n), futiles = new Float32Array(n);
    const peso = Arbol.pesos(c.padre, n);
    const ctxColor = Paleta.contexto(c, n);
    let plyMaximo = 0;
    for (let g = 0; g < n; g++) {
      meta[g] = Empaquetado.empaquetar(c.ply[g], c.tipo[g], arbol.esLinea[g], peso[g], vecino[g]);
      color[g] = Paleta.colorNodo(c, g, ctxColor);
      poda[g] = arbol.podas(g);
      futiles[g] = arbol.futiles(g);
      if (c.ply[g] > plyMaximo) plyMaximo = c.ply[g];
    }
    return { pos, meta, color, poda, futiles, plyMaximo };
  }

  // contenedor: elemento HTML (se le añade un lienzo); opciones: { vista }
  function crearEscena(contenedor, grabacion, opciones) {
    const c = grabacion.nodos;
    const arbol = Arbol.preparar(grabacion);
    const iters = grabacion.meta.iteraciones;
    const ultima = iters[iters.length - 1];
    const n = arbol.n;

    // ---- datos por nodo global, una sola vez
    // (si la grabación viene del Worker de carga.js, ya están hechos)
    const { pos, meta, color, poda, futiles, plyMaximo } = grabacion.prep || empaquetar(c, arbol, iters, n);
    // línea elegida: solo existe en la última iteración
    const lineaNodos = [];   // nodos globales, de la raíz hacia abajo
    for (let g = ultima.primero; g <= ultima.ultimo; g++) if (arbol.esLinea[g]) lineaNodos.push(g);

    // ---- lienzo, cámara y estado
    const lienzo = document.createElement('canvas');
    lienzo.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab';
    lienzo.tabIndex = -1;
    lienzo.setAttribute('role', 'img');
    lienzo.setAttribute('aria-label', 'Árbol de búsqueda en 3D: arrastra para girar, rueda para acercar');
    contenedor.appendChild(lienzo);
    const camara = Camara.crear();
    const estado = Estado.crear({ vista: (opciones && opciones.vista) || 'curso', iteraciones: ultima.profundidad });
    // Esqueleto: de lejos solo se dibujan los nodos de subárbol grande (ver esqueleto.js)
    const OBJETIVO_ESQUELETO = Esqueleto.OBJETIVO_ESQUELETO;
    const umbrales = new Map();   // primero de cada iteración -> umbral del árbol entero
    const umbralIter = r => {
      if (!umbrales.has(r.primero)) umbrales.set(r.primero, Arbol.umbralPeso(meta, r.primero, r.ultimo + 1, OBJETIVO_ESQUELETO));
      return umbrales.get(r.primero);
    };
    let mitadOn = false;      // modo mitad: solo se dibuja lo que queda delante del plano que corta el árbol por su centro
    let umbralFoco = 0;       // umbral del subárbol enfocado (con sus nodos como total)
    let distRef = 1;          // distancia de la cámara a la que el umbral es el completo: la del último encuadre

    // El zoom no atraviesa los nodos que se dibujan; los de disco mayor que el margen llevan el suyo propio.
    function obstaculosDe(r) {
      camara.obstaculos = Esqueleto.obstaculosDelEsqueleto(pos, meta, r, umbralIter(r));
      camara.grandes = Esqueleto.nodosGrandes(c, pos, r, camara.margen);
      (window.requestIdleCallback || setTimeout)(() => camara.preparar());
    }
    obstaculosDe(ultima);
    estado.suscribir('iteracion', () => obstaculosDe(arbol.iteracion(estado.get('iteracion'))));

    let render = null;
    const listo = Render.crear(lienzo).then(r => { r.subir({ pos, meta, color, padre: Int32Array.from(c.padre), poda, futiles }); render = r; });
    // el radio por vecino de las demás iteraciones llega del Worker después del primer pintado
    if (grabacion.prep && grabacion.prep.vecinoListo) {
      grabacion.prep.vecinoListo.then(v => {
        for (let g = 0; g < meta.length; g++) meta[g] = Empaquetado.conVecino(meta[g], v[g]);
        listo.then(() => render && render.subirMeta(meta)).catch(() => {});
      });
    }
    // se resuelve si la GPU se pierde; si no llegó a crearse, nunca
    const perdido = listo.then(() => render.perdido).catch(() => new Promise(() => {}));

    let visibles = 0;     // nodos globales ya visitados
    let fundido = 1;
    let plyFiltro = 255;  // se dibuja hasta este ply
    let focoFin = -1;     // subárbol enfocado: nodos globales foco..focoFin-1
    let lineaOn = true;
    let vuelo = null;
    let tocada = false;   // el usuario ya movió la cámara: al redimensionar no se reencuadra
    let reencuadrar = false;
    const rango = () => arbol.iteracion(estado.get('iteracion'));

    estado.suscribir('iteracion', () => { fundido = 0; });
    estado.suscribir('foco', () => {
      const f = estado.get('foco');
      focoFin = -1;
      if (f < 0) return;
      const r = rango();
      focoFin = Foco.finFoco(c, f, r.ultimo);
      umbralFoco = Arbol.umbralPeso(meta, f, focoFin, OBJETIVO_ESQUELETO);
    });

    // ---- cámara: encuadra la última iteración (la mayor), igual para todas
    const info = { centro: [0, 0, 0], radio: 1, raiz: [0, 0, 0], finLinea: null };
    const casa = { objetivo: [0, 0, 0], dist: 1, yaw: 0.5, pitch: 0.4 };
    function medir() { camara.aspecto = lienzo.clientWidth / Math.max(1, lienzo.clientHeight); }
    function encuadrar() {
      medir();
      camara.yaw = casa.yaw; camara.pitch = casa.pitch;
      camara.encuadrar(pos.subarray(3 * ultima.primero, 3 * (ultima.ultimo + 1)));
      casa.objetivo = camara.objetivo.slice(); casa.dist = camara.dist; distRef = camara.dist;
      info.centro = camara.objetivo.slice(); info.radio = camara.radio;
      info.raiz = [pos[3 * ultima.primero], pos[3 * ultima.primero + 1], pos[3 * ultima.primero + 2]];
      const f = lineaNodos.length ? lineaNodos[lineaNodos.length - 1] : -1;
      info.finLinea = f >= 0 ? [pos[3 * f], pos[3 * f + 1], pos[3 * f + 2]] : null;
      vuelo = null; tocada = false;
    }
    encuadrar();
    window.addEventListener('resize', () => { reencuadrar = true; });

    // Vuelo suave de la cámara hacia una pose (ver trayecto.js)
    const volar = (objetivo, dist, yaw, pitch) => { vuelo = Trayecto.crearVuelo(camara, objetivo, dist, yaw, pitch); };

    // ---- ratón sobre el lienzo: arrastrar gira, mayús o botón derecho desplaza, rueda acerca
    let arrastre = null;
    lienzo.addEventListener('pointerdown', e => {
      arrastre = { x: e.clientX, y: e.clientY, mover: e.shiftKey || e.button === 2 };
      lienzo.setPointerCapture(e.pointerId);
      vuelo = null;
    });
    lienzo.addEventListener('pointermove', e => {
      if (!arrastre) return;
      const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      arrastre.x = e.clientX; arrastre.y = e.clientY; tocada = true;
      if (arrastre.mover) camara.desplazar(-2 * dx / lienzo.clientWidth, 2 * dy / lienzo.clientHeight);
      else camara.orbitar(-dx * 0.005, dy * 0.005);
    });
    const soltarRaton = () => { arrastre = null; };
    lienzo.addEventListener('pointerup', soltarRaton);
    lienzo.addEventListener('pointercancel', soltarRaton);
    lienzo.addEventListener('contextmenu', e => e.preventDefault());
    // deltaMode: 0 píxeles, 1 líneas (Firefox), 2 páginas; ctrl es el gesto de pellizco del trackpad
    lienzo.addEventListener('wheel', e => {
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1) * (e.ctrlKey ? 10 : 1);
      const r = lienzo.getBoundingClientRect();
      camara.acercarA(Math.exp(px * 0.001), (e.clientX - r.left) / Math.max(1, r.width), (e.clientY - r.top) / Math.max(1, r.height)); tocada = true; vuelo = null; e.preventDefault();
    }, { passive: false });

    // Plano perpendicular a la mirada de la cámara que pasa por el centro del árbol: (nx, ny, nz, d) con nx·x + ny·y + nz·z > d
    // en lo que queda detrás. Se recalcula en cada fotograma, así que sigue a la cámara al girar.
    function planoMitad() {
      const o = camara.posicion(), t = camara.objetivo;
      const d = [t[0] - o[0], t[1] - o[1], t[2] - o[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
      const n = d.map(v => v / l), q = info.centro;
      return [n[0], n[1], n[2], n[0] * q[0] + n[1] * q[1] + n[2] * q[2]];
    }

    function uniformes() {
      const r = rango(), z = Esqueleto.zoomUmbral(camara.dist, distRef), foco = estado.get('foco');
      const completo = umbralIter(r);
      return { vp: camara.matriz(), primero: r.primero, cuenta: r.ultimo - r.primero + 1, visibles, plyMax: plyFiltro,
               foco0: foco, foco1: focoFin, fundido, corte: camara.corte(), linea: lineaOn, plano: mitadOn ? planoMitad() : [0, 0, 0, 0],
               umbral: (foco >= 0 ? umbralFoco : completo) * z, umbralFuera: completo * z };
    }

    return {
      info, lineaNodos, plyMaximo, listo, perdido, lienzo,
      get foco() { return estado.get('foco'); },

      // Hijos del nodo g (g < 0: la raíz de la última iteración) con el tamaño de su subárbol, de mayor a menor.
      hijosOrdenados: g => Foco.hijosOrdenados(arbol, c, iters, g, ultima.primero),

      // Nodos de la raíz hasta g (ambos incluidos); vacío si g < 0.
      camino: g => Foco.camino(c, g),
      // hay un fundido o un vuelo en marcha: hace falta seguir dibujando
      animando: () => fundido < 1 || vuelo !== null,

      // Márgenes (px) de los lados que tapa el panel: el lienzo ocupa el resto y se reencuadra.
      ajustar(mi, md) {
        lienzo.style.left = (mi || 0) + 'px';
        lienzo.style.width = 'calc(100% - ' + ((mi || 0) + (md || 0)) + 'px)';
        encuadrar();
      },

      // i = nodos de la grabación ya visitados (como en Arbol.contadores): se dibujan los de la
      // iteración en curso y los de las anteriores se ocultan, con un fundido de 0,4 s.
      mostrarHasta(i) {
        visibles = Math.max(0, Math.min(i, n));
        if (visibles > 0) estado.iteracion(c.iter[visibles - 1]);
      },

      // Solo se dibuja hasta el ply dado (255: todo).
      filtrar(ply) { plyFiltro = ply; },

      // Mitad: no se dibuja lo que queda detrás del plano que corta el árbol por su centro, perpendicular a la cámara.
      modoMitad(activo) { mitadOn = !!activo; },

      iluminarLinea(activo) { lineaOn = !!activo && lineaNodos.length > 0; },

      // Vuela hasta el nodo global g y apaga lo que no cuelga de él.
      enfocar(g) {
        if (c.iter[g] !== estado.get('iteracion')) estado.iteracion(c.iter[g]);
        estado.enfocar(g);
        const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        for (let j = g; j < focoFin; j++) for (let d = 0; d < 3; d++) {
          const v = pos[3 * j + d];
          if (v < mn[d]) mn[d] = v;
          if (v > mx[d]) mx[d] = v;
        }
        const tam = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
        distRef = Math.max(8, 1.3 * tam);
        volar(mn.map((v, d) => (v + mx[d]) / 2), distRef, camara.yaw, camara.pitch);
      },

      // Quita el foco y vuelve al encuadre de todo el árbol.
      soltarFoco() {
        estado.desenfocar();
        this.irACasa();
      },

      // Vuelve al encuadre de todo el árbol sin tocar el foco.
      irACasa() { distRef = casa.dist; volar(casa.objetivo, casa.dist, casa.yaw, casa.pitch); tocada = false; },

      // Cámara automática: p en 0..1 recorre raíz → conjunto → final de la línea → vista cenital.
      // radio: el mayor de las vistas que se ven, para que todas tengan la misma escala.
      recorrido(p, radio) {
        medir();
        const pose = Trayecto.poseRecorrido(info, p, radio, camara.aspecto);
        vuelo = null;
        camara.objetivo = pose.objetivo; camara.dist = pose.dist; camara.pitch = pose.pitch; camara.yaw = pose.yaw;
      },

      // Nodo global bajo el cursor (coordenadas de pantalla), o -1. Asíncrono: pase de identificadores en la GPU.
      nodoBajoRaton(clientX, clientY) {
        const r = lienzo.getBoundingClientRect();
        const x = clientX - r.left, y = clientY - r.top;
        if (!render || visibles <= 0 || x < 0 || y < 0 || x > r.width || y > r.height) return Promise.resolve(-1);
        return render.identificar(uniformes(), x, y);
      },

      // Lo que bench.js necesita para medir la GPU (no forma parte del uso normal de la escena).
      paraMedir: () => ({ estado, rango, uniformes, render, profundidad: ultima.profundidad }),

      // Avanza fundido y vuelo dt segundos y dibuja.
      actualizar(dt) {
        if (!render) return;
        if (fundido < 1) fundido = Math.min(1, fundido + dt / DURACION_FUNDIDO);
        if (vuelo) {
          const antes = { objetivo: camara.objetivo.slice(), dist: camara.dist }, p0 = camara.posicion();
          const nueva = Trayecto.avanzarVuelo(vuelo, dt);
          const paso = Trayecto.limitarPaso(antes, nueva, () => {
            if (!camara.obstaculos) return 1;
            camara.objetivo = nueva.objetivo; camara.dist = nueva.dist; camara.yaw = nueva.yaw; camara.pitch = nueva.pitch;
            return camara.tramoLibre(p0, camara.posicion());
          });
          const pose = paso.pose;
          camara.objetivo = pose.objetivo; camara.dist = pose.dist; camara.yaw = pose.yaw; camara.pitch = pose.pitch;
          if (pose.fin || paso.frenado) vuelo = null;
        }
        if (reencuadrar) { reencuadrar = false; if (!tocada) encuadrar(); }
        medir();
        render.dibujar(uniformes());
      },
    };
  }

  window.crearEscena = crearEscena;
})();
