// Escena de una grabación: adaptador entre comparar.js y las capas (arbol, estado, camara, render WebGPU).
// Un lienzo, un Render, una Camara y un Estado por grabación; no dibuja nada por sí misma.
// Script clásico: window.crearEscena.
(function () {
  'use strict';

  const DURACION_FUNDIDO = 0.4;
  const DURACION_VUELO = 0.8;
  const suave = x => x * x * (3 - 2 * x);   // smoothstep
  const mezclar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };

  // direcciones de mirada del recorrido automático
  const DIR0 = norm([0.55, 0.45, 1]);
  const DIR1 = norm([0.9, 0.35, 0.6]);
  const DIR2 = norm([-0.5, 0.3, 1]);
  const DIR3 = norm([0.25, 0.9, 0.45]);   // ligeramente cenital

  // datos por nodo global: posición de cada iteración, tipo y color, podas y fútiles
  function empaquetar(c, arbol, iters, n) {
    const { pos, vecino } = Arbol.disponerTodo(arbol, iters, n);
    const meta = new Uint32Array(n), color = new Uint32Array(n), poda = new Float32Array(n), futiles = new Float32Array(n);
    const peso = Arbol.pesos(c.padre, n);
    let plyMaximo = 0;
    for (let g = 0; g < n; g++) {
      meta[g] = Empaquetado.empaquetar(c.ply[g], c.tipo[g], arbol.esLinea[g], peso[g], vecino[g]);
      color[g] = Paleta.colorNodo(c, g);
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
    // los nodos de disco mayor que el margen (raíz, ply 1, IIR…) llevan su propio margen: 1,1 veces el radio nominal del shader
    // Esqueleto: de lejos solo se dibujan los nodos cuyo subárbol pesa al menos un umbral (ver Arbol.pesos). El
    // umbral deja ~OBJETIVO_ESQUELETO nodos con el árbol entero a la vista y baja a 0 al acercarse la cámara.
    const OBJETIVO_ESQUELETO = 20000;
    const peso = g => Empaquetado.leer('peso', meta[g]);
    const umbrales = new Map();   // primero de cada iteración -> umbral del árbol entero
    const umbralIter = r => {
      if (!umbrales.has(r.primero)) umbrales.set(r.primero, Arbol.umbralPeso(meta, r.primero, r.ultimo + 1, OBJETIVO_ESQUELETO));
      return umbrales.get(r.primero);
    };
    let umbralFoco = 0;       // umbral del subárbol enfocado (con sus nodos como total)
    let distRef = 1;          // distancia de la cámara a la que el umbral es el completo: la del último encuadre

    // El zoom no atraviesa los nodos que se dibujan (los del esqueleto; con umbral 0, todos): los demás, más pequeños,
    // se desvanecen al acercarse a ellos y no estorban.
    function obstaculosDe(r) {
      const mn = umbralIter(r) / 2;
      if (mn > 0) {
        const o = [];
        for (let i = r.primero; i <= r.ultimo; i++) if (peso(i) >= mn) o.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
        camara.obstaculos = Float32Array.from(o);
      } else camara.obstaculos = pos.subarray(3 * r.primero, 3 * (r.ultimo + 1));
      const g = [];
      for (let i = r.primero; i <= r.ultimo; i++) {
        const base = c.tipo[i] === 1 ? 0.14 : c.ply[i] === 0 ? 0.9 : c.ply[i] === 1 ? 0.45 : c.ply[i] === 2 ? 0.3 : 0.18;
        const m = 1.1 * base * (c.tipo[i] === 3 ? 1.6 : 1);
        if (m > camara.margen) g.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], m);
      }
      camara.grandes = Float32Array.from(g);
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
      focoFin = f + 1;
      while (focoFin <= r.ultimo && c.ply[focoFin] > c.ply[f]) focoFin++;   // la búsqueda es en profundidad: descendientes seguidos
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

    // Vuelo suave de la cámara: objetivo, distancia y ángulos (por el camino angular más corto).
    function volar(objetivo, dist, yaw, pitch) {
      let dy = yaw - camara.yaw;
      dy -= 2 * Math.PI * Math.round(dy / (2 * Math.PI));
      vuelo = { t: 0, o0: camara.objetivo.slice(), d0: camara.dist, y0: camara.yaw, p0: camara.pitch, o1: objetivo, d1: dist, dy, p1: pitch };
    }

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

    // Umbral de peso según el zoom: el completo a la distancia del último encuadre, y baja a 0 al acercarse a una
    // décima de ella (escala logarítmica: cada vez que la cámara se acerca a la mitad, baja un 30 %).
    const zoomUmbral = () => Math.min(1, Math.max(0, 1 + Math.log10(camara.dist / distRef)));
    function uniformes() {
      const r = rango(), z = zoomUmbral(), foco = estado.get('foco');
      const completo = umbralIter(r);
      return { vp: camara.matriz(), primero: r.primero, cuenta: r.ultimo - r.primero + 1, visibles, plyMax: plyFiltro,
               foco0: foco, foco1: focoFin, fundido, corte: camara.corte(), linea: lineaOn,
               umbral: (foco >= 0 ? umbralFoco : completo) * z, umbralFuera: completo * z };
    }

    // Fin (exclusivo) del subárbol del nodo g: el nodo siguiente que no cuelga de él. Sin recorrerlo: es el
    // siguiente hermano de g o, si es el último, el de su padre.
    function finSubarbol(g) {
      const p = c.padre[g];
      if (p < 0) return iters.find(it => it.primero === g).ultimo + 1;
      const hs = arbol.hijos(p), k = hs.indexOf(g);
      return k + 1 < hs.length ? hs[k + 1] : finSubarbol(p);
    }

    return {
      info, lineaNodos, plyMaximo, listo, perdido, lienzo,
      get foco() { return estado.get('foco'); },

      // Hijos del nodo g (g < 0: la raíz de la última iteración) con el tamaño de su subárbol, de mayor a menor:
      // las jugadas que más esfuerzo recibieron primero.
      hijosOrdenados(g) {
        const padre = g < 0 ? ultima.primero : g;
        return Array.from(arbol.hijos(padre), h => ({ g: h, nodos: finSubarbol(h) - h, enLinea: !!arbol.esLinea[h] }))
          .sort((a, b) => b.nodos - a.nodos || a.g - b.g);
      },

      // Nodos de la raíz hasta g (ambos incluidos); vacío si g < 0.
      camino(g) {
        const r = [];
        for (let k = g; k >= 0; k = c.padre[k]) r.push(k);
        return r.reverse();
      },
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
        radio *= camara.aspecto < 1 ? 1.7 : 1;   // en un lienzo estrecho hace falta más distancia para que quepa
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
        vuelo = null;
        camara.objetivo = mezclar(a.o, b.o, f);
        camara.dist = a.dist + (b.dist - a.dist) * f;
        camara.pitch = Math.asin(dir[1]);
        camara.yaw = Math.atan2(dir[0], dir[2]);
      },

      // Nodo global bajo el cursor (coordenadas de pantalla), o -1. Asíncrono: pase de identificadores en la GPU.
      nodoBajoRaton(clientX, clientY) {
        const r = lienzo.getBoundingClientRect();
        const x = clientX - r.left, y = clientY - r.top;
        if (!render || visibles <= 0 || x < 0 || y < 0 || x > r.width || y > r.height) return Promise.resolve(-1);
        return render.identificar(uniformes(), x, y);
      },

      // Medida de la GPU (ms por fotograma) sin depender de requestAnimationFrame: cambia de iteración y de foco
      // y dibuja k veces esperando a la GPU; deja el estado como estaba. fija: no cambia de iteración (peor caso: la última).
      // capas: máscara de lo que se dibuja (ver render.dibujar); sin ella, todo.
      async medirGpu(k, fija, capas) {
        const it0 = estado.get('iteracion'), f0 = estado.get('foco');
        const t = performance.now();
        for (let i = 0; i < k; i++) {
          if (!fija) estado.iteracion(1 + (i % ultima.profundidad));
          const r = rango();
          estado.enfocar(r.primero + Math.floor(Math.random() * (r.ultimo - r.primero + 1)));
          render.dibujar({ ...uniformes(), capas });
          await render.terminar();
        }
        const ms = (performance.now() - t) / k;
        estado.iteracion(it0); if (f0 >= 0) estado.enfocar(f0); else estado.desenfocar();
        return ms;
      },

      // Avanza fundido y vuelo dt segundos y dibuja.
      actualizar(dt) {
        if (!render) return;
        if (fundido < 1) fundido = Math.min(1, fundido + dt / DURACION_FUNDIDO);
        if (vuelo) {
          vuelo.t = Math.min(1, vuelo.t + dt / DURACION_VUELO);
          const f = suave(vuelo.t);
          camara.objetivo = mezclar(vuelo.o0, vuelo.o1, f);
          camara.dist = vuelo.d0 + (vuelo.d1 - vuelo.d0) * f;
          camara.yaw = vuelo.y0 + vuelo.dy * f;
          camara.pitch = vuelo.p0 + (vuelo.p1 - vuelo.p0) * f;
          if (vuelo.t >= 1) vuelo = null;
        }
        if (reencuadrar) { reencuadrar = false; if (!tocada) encuadrar(); }
        medir();
        render.dibujar(uniformes());
      },
    };
  }

  window.crearEscena = crearEscena;
})();
