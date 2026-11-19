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
    const leyendaEl = document.getElementById('ayuda-leyenda');
    const leyenda = nombres => { leyendaEl.innerHTML = Ayuda.htmlLeyenda(Catalogo.tecnicasDeVarias(nombres)); };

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
      const lista = Barra.calcularMarcas(activas.map(v => v.grab), DUR, finReal);
      marcas = Barra.ordenadas(lista);
      marcasEl.innerHTML = '';
      for (const m of lista) {
        const v = activas[m.vista], d = document.createElement('div');
        d.className = 'marca' + (m.vista === 1 ? ' b' : '');
        d.style.left = (100 * m.tr / DUR) + '%';
        d.title = CAT[v.nombre].etiqueta + ': empieza a mirar ' + m.profundidad + (m.profundidad === 1 ? ' jugada' : ' jugadas');
        if (m.numero) { const n = document.createElement('span'); n.textContent = m.profundidad; d.appendChild(n); }
        marcasEl.appendChild(d);
      }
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

    let finReal = 1, tRepro = final ? DUR : 0, pausa = true, tour = false, lineaOn = true, mitadOn = false, arrastrando = false;
    let marcas = [], plyMax = 1;
    let ultimo = performance.now(), pendiente = false, seguia = false;   // bucle de dibujo

    // ---- línea de tiempo: ▶/❚❚ y un deslizador para todo el recorrido
    const barra = document.getElementById('linea-tiempo');
    barra.innerHTML = Barra.htmlBarra();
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
    const ayudaPanel = Ayuda.crear(document.getElementById('ayuda'), barra.querySelector('#lt-ayuda'));
    document.getElementById('ayuda-vistas').innerHTML = Ayuda.htmlVistas(vistaDe, CAT);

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

    // ---- modo mitad: botón o tecla M
    const botonMitad = barra.querySelector('#lt-mitad');
    function alternarMitad() { mitadOn = !mitadOn; botonMitad.setAttribute('aria-pressed', mitadOn); pedir(); }
    botonMitad.addEventListener('click', () => { alternarMitad(); botonMitad.blur(); });

    // ---- teclado
    document.addEventListener('keydown', e => {
      const a = Teclado.accionDeTecla(e, vistaDe);
      if (!a) return;
      if (a.prevenir) e.preventDefault();
      switch (a.accion) {
        case 'alternar': alternar(); break;
        case 'reiniciar': tRepro = 0; pausa = false; break;
        case 'vista':
          // al cambiar de modo la reproducción vuelve al principio, en pausa
          Carga.cargarVarias(a.vista === 'comparar' ? par : [a.vista]).then(() => { modo = a.vista; aplicarModo(); tRepro = 0; pausa = true; }).catch(window.avisarError);
          break;
        case 'camara': tour = !tour; break;
        case 'linea': lineaOn = !lineaOn; break;
        case 'mitad': alternarMitad(); break;
        case 'casa': tour = false; activas.forEach(v => v.escena.irACasa()); break;
        case 'pantalla':
          if (document.fullscreenElement) document.exitFullscreen();
          else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
          break;
        case 'marca': tRepro = Teclado.saltoMarca(marcas, tRepro, a.sentido, DUR); break;
        case 'saltar': tRepro = Math.max(0, Math.min(DUR, tRepro + a.segundos)); break;
        case 'linea-paso': seguirLinea(a.paso); break;
        case 'subir': subir(); break;
        case 'ayuda': ayudaPanel.ver(!ayudaPanel.abierta()); break;
        // con la ayuda abierta, Esc solo la cierra; si no, suelta el nodo enfocado
        case 'escape': if (ayudaPanel.abierta()) ayudaPanel.ver(false); else soltar(); break;
      }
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
        v.escena.modoMitad(mitadOn);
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
    Bench.instalar(() => activas, pedir);
  }

  window.iniciar = iniciar;
})();
