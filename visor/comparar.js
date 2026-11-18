// Reproducción, vista comparada y bucle de dibujo bajo demanda. Script clásico: window.iniciar.
(function () {
  'use strict';

  const dec = (x, d) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

  function formatoMs(us) {
    if (us < 10) return dec(us, 1) + ' µs';
    const ms = us / 1000;
    return ms < 1 ? dec(ms, 2) + ' ms' : ms < 10 ? dec(ms, 1) + ' ms' : dec(Math.round(ms), 0) + ' ms';
  }

  function iniciar() {
    const params = new URLSearchParams(location.search);
    const G = window.GRABACIONES, CAT = Catalogo.CATALOGO;
    const DUR = Number(params.get('dur')) > 0 ? Number(params.get('dur')) : 17.4;   // 20 s reproducidos un 15 % más rápido
    const final = params.get('t') === 'final';
    // grabaciones en el orden de la historia; la comparación empieza con las dos últimas
    const ORDEN = Carga.NOMBRES;
    const vistaDe = { '1': 'curso', '2': 'python', '3': 'rust', '4': 'ampliado', '5': 'v4', '6': 'comparar' };
    const par = ORDEN.slice(-2);
    let modo = params.get('vista') || 'curso';
    if (modo !== 'comparar' && !CAT[modo]) modo = ORDEN[0];

    const vistas = { a: document.getElementById('vista-a'), b: document.getElementById('vista-b') };
    const cabecera = document.getElementById('cabecera');

    // Una "ventana" por grabación: lienzo, panel, tablero y precisión. Se crean al usarse
    // y se mueven de una vista a otra al cambiar de modo.
    const ventanas = {};
    function ventana(nombre) {
      if (ventanas[nombre]) return ventanas[nombre];
      const grab = G[nombre];
      const cont = document.createElement('div');
      cont.style.cssText = 'position:absolute;inset:0';
      const izq = document.createElement('div'); izq.className = 'izq';
      const panelEl = document.createElement('div'); panelEl.className = 'panel';
      const prec = document.createElement('div'); prec.className = 'precision';
      const p = grab.meta.precision;
      if (p) {
        prec.innerHTML =
          'Parecido a Stockfish (de 0 a 1): <b>' + dec(p.spearman, 2) + '</b><br>' +
          'Acierta la mejor jugada: <b>' + Math.round(100 * p.acierto_jugada) + ' %</b><br>' +
          (p.tiempo_con_busqueda ? 'Tiempo por posición (evaluar y buscar): ' : 'Tiempo por evaluación: ') + '<b>' + formatoMs(p.us_por_eval) + '</b>';
      }
      izq.append(panelEl, prec);
      const tabEl = document.createElement('div'); tabEl.className = 'tablero';
      const jugEl = document.createElement('div'); jugEl.className = 'jugadas';
      const fragmento = document.createDocumentFragment();
      fragmento.append(cont, izq, tabEl, jugEl);
      const v = { nombre, grab, cont, fragmento, elementos: [cont, izq, tabEl, jugEl], ratonX: null, ratonY: null,
        panel: crearPanel(panelEl, tabEl, jugEl, nombre), reloj: Arbol.reloj(grab, DUR), escena: null,
        fijado: -1, tFijado: 0, buscando: false, pasoLinea: -1, claveJugadas: null };
      ventanas[nombre] = v;
      return v;
    }

    function colocar(v, vista) {
      vista.append(...v.elementos);
      if (!v.escena) {
        v.escena = crearEscena(v.cont, v.grab, { vista: v.nombre });
        v.escena.listo.then(pedir, avisarError);
        v.escena.perdido.then(i => avisarError(new Error('Se perdió la GPU (' + (i.message || i.reason) + '). Recarga la página.')));
      }
      const derecha = modo === 'comparar' && vista === vistas.b;
      v.elementos[1].classList.toggle('der', derecha);
      v.elementos[2].classList.toggle('der', derecha);
      v.elementos[3].classList.toggle('der', derecha);
      // en la comparada el panel tapa un lado: el encuadre usa el resto (ancho del panel + margen)
      const tapado = modo === 'comparar' ? v.elementos[1].offsetWidth + 20 : 0;
      v.escena.ajustar(derecha ? 0 : tapado, derecha ? tapado : 0);
      v.vista = vista;
    }

    let activas = [];
    // colores de la ayuda: los fijos y las técnicas de lo que se está viendo (catalogo.js)
    const leyendaEl = document.getElementById('ayuda-leyenda');
    const filaLeyenda = (muestra, texto) => '<dt><i class="muestra ' + muestra + '"></i></dt><dd>' + texto + '</dd>';
    function leyenda(nombres) {
      const tec = Catalogo.tecnicasDeVarias(nombres);
      leyendaEl.innerHTML =
        filaLeyenda('m-eval', 'cómo ve la posición: <b class="t-negras">mejor para negras</b>, gris si está igualada, <b class="t-blancas">mejor para blancas</b>') +
        filaLeyenda('m-abierta', 'posición sin valorar, abierta para mirar más allá') +
        tec.filter(t => t.clave !== 'futiles').map(t => filaLeyenda(t.muestra, t.ayuda)).join('') +
        filaLeyenda('m-fin', 'cuadrado: fin de partida (mate o tablas)') +
        filaLeyenda('m-poda', 'triángulo gris: jugadas descartadas') +
        tec.filter(t => t.clave === 'futiles').map(t => filaLeyenda(t.muestra, t.ayuda)).join('') +
        filaLeyenda('m-linea', 'la línea elegida: la jugada que juega y lo que espera después');
    }

    function aplicarModo() {
      document.body.classList.toggle('comparando', modo === 'comparar');
      for (const v of Object.values(ventanas)) v.elementos.forEach(e => e.remove());
      const nombres = modo === 'comparar' ? par : [modo];
      activas = nombres.map(ventana);
      activas.forEach((v, i) => colocar(v, i === 0 ? vistas.a : vistas.b));
      leyenda(nombres);
      pedir();
      const presupuestos = activas.map(v => v.grab.meta.presupuesto_s);
      titulo.textContent = presupuestos[0] === presupuestos[1]
        ? 'A los dos les daban ' + dec(presupuestos[0], 0) + ' s' : 'Comparar';
      selectores.forEach((s, i) => { s.value = par[i]; });
      // fin de la línea de tiempo real: el mayor de los que se ven
      finReal = Math.max(...activas.map(v => v.grab.meta.tiempo_real_s));
      // marcas del comienzo de cada iteración, en tiempo de reproducción
      marcas = [];
      marcasEl.innerHTML = '';
      // cada marca lleva el número de su profundidad, salvo si pisaría el de la marca anterior
      activas.forEach((v, j) => {
        let ultimaConNumero = -Infinity;
        for (const it of v.grab.meta.iteraciones) {
          const tr = v.grab.nodos.t[it.primero] * DUR / finReal;
          marcas.push(tr);
          const d = document.createElement('div');
          d.className = 'marca' + (j === 1 ? ' b' : '');
          d.style.left = (100 * tr / DUR) + '%';
          d.title = CAT[v.nombre].etiqueta + ': empieza a mirar ' + it.profundidad + (it.profundidad === 1 ? ' jugada' : ' jugadas');
          if (tr - ultimaConNumero > 0.025 * DUR) {
            const n = document.createElement('span');
            n.textContent = it.profundidad;
            d.appendChild(n);
            ultimaConNumero = tr;
          }
          marcasEl.appendChild(d);
        }
      });
      marcas.sort((x, y) => x - y);
      // filtro de profundidad: vuelve a «todo», hasta el ply más hondo de lo que se ve
      plyMax = Math.max(...activas.map(v => v.escena.plyMaximo));
      filtro.max = plyMax;
      filtro.value = plyMax;
      filtrar();
    }

    // cabecera de la comparación: título y dos selectores (por defecto, las dos últimas grabaciones)
    cabecera.innerHTML = '<div class="titulo"></div><div class="elegir"><select></select><span>frente a</span><select></select></div>';
    const titulo = cabecera.querySelector('.titulo');
    const selectores = [...cabecera.querySelectorAll('select')];
    selectores.forEach((s, i) => {
      for (const n of ORDEN) s.add(new Option(CAT[n].etiqueta, n));
      s.addEventListener('change', () => {
        const elegida = s.value;
        s.blur();
        Carga.cargar(elegida).then(() => {
          if (elegida === par[1 - i]) par[1 - i] = par[i];   // si elige la otra, se intercambian
          par[i] = elegida;
          aplicarModo(); tRepro = 0; pausa = true;
        }).catch(window.avisarError);
      });
    });

    let finReal = 1, tRepro = final ? DUR : 0, pausa = true, tour = false, lineaOn = true, arrastrando = false;
    let marcas = [], plyMax = 1;
    let ultimo = performance.now(), pendiente = false, seguia = false;   // bucle de dibujo

    // ---- línea de tiempo: ▶/❚❚ y un deslizador para todo el recorrido
    const barra = document.getElementById('linea-tiempo');
    barra.innerHTML = '<button type="button" id="lt-boton" title="Reproducir o pausar (Espacio)" aria-label="Reproducir o pausar"></button>' +
      '<div id="lt-pista"><input type="range" id="lt-barra" min="0" max="1000" step="1" value="0"><div id="lt-marcas"></div></div>' +
      '<span id="lt-tiempo"></span>' +
      '<label id="lt-plies" title="Oculta los nodos más profundos">Ver hasta la jugada <input type="range" id="lt-ply" min="1" step="1"><b></b></label>' +
      '<button type="button" id="lt-ayuda" title="Teclas y colores (H)" aria-controls="ayuda" aria-expanded="false"><span class="signo">?</span>Ayuda</button>';
    const boton = barra.querySelector('button'), deslizador = barra.querySelector('#lt-barra'), etiqueta = barra.querySelector('#lt-tiempo');
    const marcasEl = barra.querySelector('#lt-marcas'), filtro = barra.querySelector('#lt-ply'), filtroEl = barra.querySelector('#lt-plies b');
    function filtrar() {
      const n = Number(filtro.value);
      filtroEl.textContent = n >= plyMax ? 'todas' : n;
      activas.forEach(v => v.escena.filtrar(n >= plyMax ? 255 : n));
    }
    filtro.addEventListener('input', filtrar);
    filtro.addEventListener('change', () => filtro.blur());
    function alternar() {
      if (tRepro >= DUR) { tRepro = 0; pausa = false; } else pausa = !pausa;
    }
    boton.addEventListener('click', () => { alternar(); boton.blur(); });
    deslizador.addEventListener('pointerdown', () => { arrastrando = true; });
    window.addEventListener('pointerup', () => { arrastrando = false; });
    window.addEventListener('pointercancel', () => { arrastrando = false; });
    window.addEventListener('blur', () => { arrastrando = false; });
    deslizador.addEventListener('input', () => { tRepro = deslizador.value / 1000 * DUR; if (tRepro >= DUR) pausa = true; });
    deslizador.addEventListener('change', () => deslizador.blur());
    aplicarModo();

    // ---- ayuda: botón «? Ayuda» o tecla H; se cierra con H, Esc o un clic fuera
    const ayuda = document.getElementById('ayuda'), botonAyuda = barra.querySelector('#lt-ayuda');
    // las vistas de la ayuda salen de las grabaciones: el mismo nombre que en el panel y el selector
    document.getElementById('ayuda-vistas').innerHTML = Object.keys(vistaDe)
      .map(k => '<dt><kbd>' + k + '</kbd></dt><dd>' + (vistaDe[k] === 'comparar' ? 'Comparar (dos a la vez)' : CAT[vistaDe[k]].etiqueta) + '</dd>')
      .join('');
    function verAyuda(si) {
      ayuda.hidden = !si;
      botonAyuda.setAttribute('aria-expanded', si);
    }
    botonAyuda.addEventListener('click', e => { verAyuda(ayuda.hidden); botonAyuda.blur(); e.stopPropagation(); });
    document.addEventListener('pointerdown', e => {
      if (!ayuda.hidden && !ayuda.contains(e.target) && !botonAyuda.contains(e.target)) verAyuda(false);
    });

    // ---- foco: clic en un nodo, ↓ ↑ por la línea elegida, Esc para volver
    function enfocar(v, g) { v.escena.enfocar(g); tour = false; }
    function seguirLinea(paso) {
      if (tRepro < DUR) { tRepro = DUR; pausa = true; }   // la línea solo existe al final
      for (const v of activas) {
        const ln = v.escena.lineaNodos;
        if (!ln.length) continue;
        v.pasoLinea = Math.max(0, Math.min(ln.length - 1, v.pasoLinea + paso));
        enfocar(v, ln[v.pasoLinea]);
      }
    }
    function soltar() { activas.forEach(v => { v.pasoLinea = -1; v.escena.soltarFoco(); }); }
    // sube un nivel: al padre del nodo enfocado, o suelta si ya es de la primera jugada
    function subir() {
      for (const v of activas) {
        const cam = v.escena.camino(v.escena.foco);
        v.pasoLinea = -1;
        if (cam.length > 2) enfocar(v, cam[cam.length - 2]); else { v.escena.soltarFoco(); }
      }
    }
    // lista de jugadas de la rama enfocada: solo con la reproducción terminada y si cambió el foco
    function jugadas(v, fin) {
      const foco = v.escena.foco, clave = fin ? foco : null;
      if (v.claveJugadas === clave) return;
      v.claveJugadas = clave;
      if (!fin) { v.panel.jugadas(null); return; }
      const d = g => Arbol.describir(v.grab, g);
      v.panel.jugadas({
        camino: v.escena.camino(foco).map(g => ({ g, d: d(g) })),
        filas: v.escena.hijosOrdenados(foco).map(h => ({ g: h.g, d: d(h.g), nodos: h.nodos, enLinea: h.enLinea })),
      }, g => { if (g < 0) soltar(); else { v.pasoLinea = -1; enfocar(v, g); } pedir(); });
    }

    // ---- ratón: el lienzo mueve la cámara; aquí el clic enfoca y el cursor señala nodos (se repite cada poco: la cámara se mueve)
    for (const vista of [vistas.a, vistas.b]) {
      let abajo = null;
      vista.addEventListener('pointerdown', e => { abajo = { x: e.clientX, y: e.clientY }; tour = false; });
      vista.addEventListener('pointerup', e => {
        // un clic sin arrastrar enfoca el nodo que hay debajo
        if (!abajo || e.button !== 0 || e.shiftKey || Math.hypot(e.clientX - abajo.x, e.clientY - abajo.y) > 5) return;
        const v = activas.find(x => x.vista === vista);
        if (!v) return;
        v.escena.nodoBajoRaton(e.clientX, e.clientY).then(g => {
          if (g >= 0) { v.pasoLinea = -1; enfocar(v, g); pedir(); }
        });
      });
      vista.addEventListener('mousemove', e => {
        const v = activas.find(x => x.vista === vista);
        if (!v) return;
        v.ratonX = e.clientX; v.ratonY = e.clientY;
        const resta = 100 - (performance.now() - v.tFijado);
        if (!v.buscando && resta <= 0) pedir();
        else if (!v.espera) v.espera = setTimeout(() => { v.espera = 0; pedir(); }, Math.max(0, resta));

      });
      vista.addEventListener('mouseleave', () => { activas.forEach(v => { if (v.vista === vista) { v.ratonX = null; v.fijado = -1; } }); pedir(); });
      vista.addEventListener('wheel', () => { tour = false; }, { passive: true });
    }
    // el nodo bajo el cursor se busca como mucho diez veces por segundo (con millones de nodos cuesta)
    function señalar(v, ahora) {
      if (v.ratonX === null) { v.fijado = -1; return; }
      if (v.buscando || ahora - v.tFijado < 100) return;
      v.buscando = true; v.tFijado = ahora;
      v.escena.nodoBajoRaton(v.ratonX, v.ratonY).then(g => { v.buscando = false; if (v.ratonX !== null && g !== v.fijado) { v.fijado = g; pedir(); } });
    }

    // ---- teclado
    document.addEventListener('keydown', e => {
      const k = e.key;
      if (e.repeat && k === ' ') { e.preventDefault(); return; }
      if (k === ' ') { alternar(); e.preventDefault(); }
      else if (k === 'r' || k === 'R') { tRepro = 0; pausa = false; }
      else if (vistaDe[k]) {
        const nuevo = vistaDe[k];
        // al cambiar de modo la reproducción vuelve al principio, en pausa
        Carga.cargarVarias(nuevo === 'comparar' ? par : [nuevo]).then(() => { modo = nuevo; aplicarModo(); tRepro = 0; pausa = true; }).catch(window.avisarError);
      }
      else if (k === 'c' || k === 'C') tour = !tour;
      else if (k === 'l' || k === 'L') lineaOn = !lineaOn;
      else if (k === 'Home' || k === '0') { tour = false; activas.forEach(v => v.escena.irACasa()); }
      else if (k === 'f' || k === 'F') {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
      }
      // con mayúsculas, al comienzo de la iteración anterior o de la siguiente
      else if (k === 'ArrowLeft' && e.shiftKey) { const m = marcas.filter(x => x < tRepro - 0.05); tRepro = m.length ? m[m.length - 1] : 0; }
      else if (k === 'ArrowRight' && e.shiftKey) { const m = marcas.find(x => x > tRepro + 0.05); tRepro = m === undefined ? DUR : m; }
      else if (k === 'ArrowLeft') tRepro = Math.max(0, tRepro - 1);
      else if (k === 'ArrowRight') tRepro = Math.min(DUR, tRepro + 1);
      else if (k === 'ArrowDown') { seguirLinea(1); e.preventDefault(); }
      else if (k === 'ArrowUp') { seguirLinea(-1); e.preventDefault(); }
      else if (k === 'Backspace') { subir(); e.preventDefault(); }
      else if (k === 'h' || k === 'H') verAyuda(ayuda.hidden);
      // con la ayuda abierta, Esc solo la cierra; si no, suelta el nodo enfocado
      else if (k === 'Escape') { if (!ayuda.hidden) verAyuda(false); else soltar(); }
    });

    // ---- bucle: se dibuja solo cuando algo cambia (reproducción, cámara automática, arrastre, fundido o vuelo)
    // y en reposo no hay fotogramas. pedir() pide uno; el bucle sigue solo mientras haga falta.
    function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(bucle); } }
    function bucle(ahora) {
      pendiente = false;
      const dt = seguia ? Math.min(0.1, (ahora - ultimo) / 1000) : 0;   // tras un reposo, el primer fotograma no avanza el tiempo
      ultimo = ahora;
      if (!pausa && !arrastrando) { tRepro += dt; if (tRepro >= DUR) { tRepro = DUR; pausa = true; } }
      const reproducido = Math.min(tRepro, DUR);
      const tRealComun = reproducido * finReal / DUR;
      boton.textContent = pausa ? '▶' : '❚❚';
      if (!arrastrando) deslizador.value = Math.round(1000 * reproducido / DUR);
      deslizador.style.setProperty('--p', (100 * reproducido / DUR) + '%');
      etiqueta.textContent = dec(tRealComun, 1) + ' s';
      // misma escala en todas las vistas: el árbol pequeño se ve pequeño
      const radioComun = Math.max(...activas.map(v => v.escena.info.radio));
      let anima = false;
      for (const v of activas) {
        const total = v.grab.meta.tiempo_real_s;
        const tReal = Math.min(total, tRealComun);
        const hasta = v.reloj.visibles(tReal);
        const fin = tReal >= total;
        v.escena.mostrarHasta(hasta);
        v.escena.iluminarLinea(fin && lineaOn);
        v.panel.pintar(v.grab, Arbol.contadores(v.grab, hasta), tReal);
        señalar(v, ahora);
        jugadas(v, fin);
        const fijado = v.fijado >= 0 ? v.fijado : v.escena.foco;
        v.panel.nodo(fijado >= 0 ? Arbol.describir(v.grab, fijado) : null, fijado >= 0 && v.escena.lineaNodos.includes(fijado));
        if (fijado >= 0) v.panel.tablero(Arbol.fen(v.grab, fijado), Arbol.uci(v.grab.nodos, fijado));
        else if (fin) v.panel.tablero(v.grab.meta.fen, v.grab.meta.jugada.uci);
        else v.panel.tablero(v.grab.meta.fen, null);
        if (tour) v.escena.recorrido(reproducido / DUR, radioComun);
        v.escena.actualizar(dt);
        if (v.escena.animando()) anima = true;
      }
      seguia = !pausa || tour || arrastrando || anima;
      if (seguia) pedir();
    }
    // todo lo que el usuario toca puede cambiar algo que ver
    for (const ev of ['keydown', 'pointerdown', 'pointerup', 'input', 'change', 'resize']) window.addEventListener(ev, pedir, true);
    window.addEventListener('pointermove', e => { if (e.buttons) pedir(); }, true);
    window.addEventListener('wheel', pedir, { capture: true, passive: true });
    pedir();
    // para medir desde la consola: await window.visor.medirGpu(30) → ms de GPU por fotograma de la primera vista
    // (medirGpu(30, true): sin cambiar de iteración, peor caso)
    window.visor = { medirGpu: (k, fija, capas) => activas[0].escena.medirGpu(k, fija, capas).then(ms => { pedir(); return ms; }) };

    // Mide los intervalos entre fotogramas (ms) con la ventana delante (detrás, requestAnimationFrame va a ~3/s).
    // Por cada zoom, relativo a la distancia de encuadre, dibuja n fotogramas forzando un redibujado cada uno
    // (una rueda mínima en cada lienzo) y, con rotar, un arrastre simulado de 8 px por fotograma.
    // Devuelve { raf_por_s, zoom: { 'x3': { mediana, p95, max, pct_hasta_17ms, n }, … } } y lo deja en visor.ultimo
    // (la consola de algunos navegadores no muestra bien una promesa).
    const esperar = ms => new Promise(r => setTimeout(r, ms));
    window.visor.medirFotogramas = async ({ zoom = [3, 1, 0.3, 0.1], rotar = false, n = 240 } = {}) => {
      const lienzos = [...document.querySelectorAll('#vistas canvas')];
      const centro = l => { const r = l.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const rueda = (l, dy) => { const [x, y] = centro(l); l.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: x, clientY: y, bubbles: true, cancelable: true })); };
      const ptr = (l, tipo, dx) => { const [x, y] = centro(l); l.dispatchEvent(new PointerEvent(tipo, { pointerId: 1, clientX: x + dx, clientY: y, bubbles: true, button: 0 })); };
      const todos = dy => lienzos.forEach(l => rueda(l, dy));
      const marcos = () => new Promise(res => {
        const dts = []; let prev = null, k = 0;
        if (rotar) lienzos.forEach(l => ptr(l, 'pointerdown', 0));
        const f = t => {
          if (prev !== null) dts.push(t - prev);
          prev = t; k++;
          if (rotar) lienzos.forEach(l => ptr(l, 'pointermove', 8 * k));
          todos(k % 2 ? 1 : -1);
          if (dts.length < n) requestAnimationFrame(f);
          else { if (rotar) lienzos.forEach(l => ptr(l, 'pointerup', 0)); res(dts); }
        };
        requestAnimationFrame(f);
      });
      const resumen = d => {
        d = d.slice(5).sort((a, b) => a - b);
        const q = p => d[Math.min(d.length - 1, Math.floor(p * d.length))];
        return { mediana: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +d[d.length - 1].toFixed(1),
          pct_hasta_17ms: Math.round(100 * d.filter(x => x <= 17.5).length / d.length), n: d.length };
      };
      let raf = 0;
      const t0 = performance.now();
      await new Promise(res => { const f = () => { raf++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      const out = { ventana: [innerWidth, innerHeight], rotar, raf_por_s: raf, zoom: {} };
      todos(8000); await esperar(500);   // tope de alejamiento: 3 × la distancia de encuadre
      let actual = 3;
      for (const z of zoom) {
        todos(-1000 * Math.log(actual / z)); actual = z; await esperar(400);
        out.zoom['x' + z] = resumen(await marcos());
      }
      window.visor.ultimo = out;
      return out;
    };

    // Camino crítico de la carga: hitos de navegación y de pintado, y peso de los datos. Ver visor.medirCarga().
    window.visor.medirCarga = () => {
      const nav = performance.getEntriesByType('navigation')[0];
      const recursos = performance.getEntriesByType('resource');
      return {
        domContentLoaded_ms: Math.round(nav.domContentLoadedEventEnd), load_ms: Math.round(nav.loadEventEnd),
        pintado: Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)])),
        scripts_de_datos_MB: +(recursos.filter(r => /\/datos\//.test(r.name)).reduce((s, r) => s + r.encodedBodySize, 0) / 1e6).toFixed(1),
        elementos_dom: document.getElementsByTagName('*').length,
      };
    };
  }

  window.iniciar = iniciar;
})();
