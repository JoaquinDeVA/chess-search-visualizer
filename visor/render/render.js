// Render WebGPU: dispositivo, buffers de almacenamiento, pipelines de nodos, aristas y podas, y pase de
// identificadores para elegir un nodo. No sabe de grabaciones ni de DOM más que el lienzo.
// Script clásico: window.Render.
(function () {
  'use strict';

  const FONDO = { r: 0.090, g: 0.094, b: 0.106, a: 1 };   // gris carbón #17181B, igual que el shader
  const PX_MIN = 2;     // diámetro mínimo de un nodo: que no desaparezca de lejos
  const FLOATS_U = 32;  // vp (16) + 12 escalares + plano (4); el struct U de shaders.wgsl.js tiene que sumar lo mismo (pruebas/empaquetado.test.js)
  const ALPHA = {
    color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
    alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  };

  // Primer índice de `ids` (ordenado) con valor >= x.
  function cota(ids, x) {
    let a = 0, b = ids.length;
    while (a < b) { const m = (a + b) >> 1; if (ids[m] < x) a = m + 1; else b = m; }
    return a;
  }

  // Instancias (primera, cuántas) de un tramo de `lista` para los nodos globales [desde, hasta).
  function instancias(t, desde, hasta) {
    const a = cota(t.ids, desde), b = cota(t.ids, hasta);
    return [t.inicio + a, b - a];
  }

  // lienzo: <canvas>. Devuelve la interfaz de dibujo; falla si no hay WebGPU.
  async function crear(lienzo) {
    if (!navigator.gpu) throw new Error('Este navegador no tiene WebGPU');
    const adaptador = await navigator.gpu.requestAdapter();
    if (!adaptador) throw new Error('No hay adaptador WebGPU');
    const gpu = await adaptador.requestDevice();
    const formato = navigator.gpu.getPreferredCanvasFormat();
    const ctx = lienzo.getContext('webgpu');
    ctx.configure({ device: gpu, format: formato, alphaMode: 'opaque' });

    const modulo = gpu.createShaderModule({ code: Shaders.WGSL });
    const layoutGrupo = gpu.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }]
        .concat([1, 2, 3, 4, 5, 6, 7].map(binding => ({ binding, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }))),
    });
    const layout = gpu.createPipelineLayout({ bindGroupLayouts: [layoutGrupo] });

    const pipeline = (vs, fs, topologia, destino, extra, constantes) => gpu.createRenderPipeline({
      layout,
      vertex: { module: modulo, entryPoint: vs, constants: constantes },
      fragment: { module: modulo, entryPoint: fs, targets: [destino] },
      primitive: { topology: topologia },
      ...extra,
    });
    const mezcla = { format: formato, blend: ALPHA };
    const pNodos = pipeline('vsNodo', 'fsNodo', 'triangle-strip', mezcla);
    const pAristas = pipeline('vsArista', 'fsLinea', 'line-list', mezcla);
    const pPodas = pipeline('vsPoda', 'fsLinea', 'line-list', mezcla);
    const pPodasFut = pipeline('vsPoda', 'fsLinea', 'line-list', mezcla, {}, { futil: 1 });
    const pLinea = pipeline('vsLinea', 'fsLinea', 'triangle-list', mezcla);
    const pHalo = pipeline('vsLinea', 'fsResplandor', 'triangle-list', mezcla, {}, { halo: 1 });
    const pTriPoda = pipeline('vsPodaTri', 'fsLinea', 'triangle-list', mezcla);
    const pTriFut = pipeline('vsPodaTri', 'fsLinea', 'triangle-list', mezcla, {}, { futil: 1 });
    // sin profundidad: como en el pase principal, el último nodo dibujado queda encima y es el que se elige
    const pIds = pipeline('vsNodo', 'fsId', 'triangle-strip', { format: 'r32uint' });

    const uniformes = gpu.createBuffer({ size: 4 * FLOATS_U, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const datosU = new Float32Array(FLOATS_U);
    let buffers = null, grupo = null;
    let tramos = null;   // { norm, fut, linea }: cada uno { inicio, ids } dentro del buffer `lista`
    let texId = null;
    const TOL = 4;   // el clic acepta el nodo más cercano en un cuadrado de 2·TOL+1 píxeles
    const LADO = 2 * TOL + 1;
    const lectura = gpu.createBuffer({ size: 256 * LADO, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });

    function ajustarLienzo() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(lienzo.clientWidth * dpr)), h = Math.max(1, Math.round(lienzo.clientHeight * dpr));
      if (lienzo.width === w && lienzo.height === h && texId) return;
      lienzo.width = w; lienzo.height = h;
      if (texId) texId.destroy();
      texId = gpu.createTexture({ size: [w, h], format: 'r32uint', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    }
    ajustarLienzo();

    function subirBuffer(typed, extra = 0) {
      const b = gpu.createBuffer({ size: Math.max(16, typed.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | extra });
      gpu.queue.writeBuffer(b, 0, typed);
      return b;
    }

    // Sube los datos por nodo global: pos (Float32 x3), meta (Uint32), color (Uint32), padre (Int32), poda y futiles (Float32).
    // Las podas y la línea elegida solo afectan a pocos nodos: se dibujan desde listas ordenadas de esos nodos
    // (un tramo cada una en `lista`) y no sobre los n nodos.
    function subir(d) {
      if (buffers) for (const b of Object.values(buffers)) b.destroy();
      const norm = [], fut = [], linea = [];
      for (let g = 0; g < d.poda.length; g++) {
        if (d.poda[g] - d.futiles[g] > 0) norm.push(g);
        if (d.futiles[g] > 0) fut.push(g);
        if (Empaquetado.leer('linea', d.meta[g])) linea.push(g);
      }
      tramos = { norm: { inicio: 0, ids: norm }, fut: { inicio: norm.length, ids: fut }, linea: { inicio: norm.length + fut.length, ids: linea } };
      buffers = { pos: subirBuffer(d.pos), meta: subirBuffer(d.meta), color: subirBuffer(d.color), padre: subirBuffer(d.padre), poda: subirBuffer(d.poda), futiles: subirBuffer(d.futiles), lista: subirBuffer(Uint32Array.from([...norm, ...fut, ...linea])) };
      grupo = gpu.createBindGroup({
        layout: layoutGrupo,
        entries: [{ binding: 0, resource: { buffer: uniformes } }].concat(
          ['pos', 'meta', 'color', 'padre', 'poda', 'futiles', 'lista'].map((k, i) => ({ binding: i + 1, resource: { buffer: buffers[k] } }))),
      });
    }

    // Reescribe el buffer meta (mismo tamaño que el subido)
    function subirMeta(meta) { if (buffers) gpu.queue.writeBuffer(buffers.meta, 0, meta); }

    // e = { vp, primero, cuenta (nodos de la iteración), visibles, plyMax, foco0, foco1, fundido, corte, linea (false: sin la línea elegida),
    //       umbral (peso mínimo de un nodo para dibujarlo; 0 = todos), umbralFuera (lo mismo para los nodos fuera del foco),
    //       plano ([nx, ny, nz, d]: no se dibuja lo que cumple n·p > d; [0, 0, 0, 0], todo) }
    function escribirUniformes(e) {
      datosU.set(e.vp, 0);
      const dpr = lienzo.width / Math.max(1, lienzo.clientWidth);   // los tamaños en píxeles de los shaders se escalan con él
      datosU.set([lienzo.width, lienzo.height, e.visibles, e.plyMax, e.foco0, e.foco1, e.fundido, PX_MIN * dpr, e.corte === undefined ? 1e9 : e.corte, dpr, e.umbral || 0, e.umbralFuera || 0], 16);
      datosU.set(e.plano || [0, 0, 0, 0], 28);
      gpu.queue.writeBuffer(uniformes, 0, datosU);
    }
    const aDibujar = e => Math.max(0, Math.min(e.cuenta, e.visibles - e.primero));

    function dibujar(e) {
      if (!grupo) return;
      ajustarLienzo();
      escribirUniformes(e);
      const n = aDibujar(e);
      const enc = gpu.createCommandEncoder();
      const pase = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), clearValue: FONDO, loadOp: 'clear', storeOp: 'store' }] });
      pase.setBindGroup(0, grupo);
      if (n > 0) {
        const capas = e.capas === undefined ? 31 : e.capas;   // bits: 1 aristas, 2 podas, 4 triángulos de poda, 8 nodos, 16 línea (para medir)
        if (capas & 1) { pase.setPipeline(pAristas); pase.draw(2, n, 0, e.primero); }
        const hasta = e.primero + n;
        const [n0, nc] = instancias(tramos.norm, e.primero, hasta), [f0, fc] = instancias(tramos.fut, e.primero, hasta);
        const [l0, lc] = instancias(tramos.linea, e.primero, hasta);
        if (capas & 2) { pase.setPipeline(pPodas); pase.draw(2, nc, 0, n0); pase.setPipeline(pPodasFut); pase.draw(2, fc, 0, f0); }
        if (capas & 4) { pase.setPipeline(pTriPoda); pase.draw(3, nc, 0, n0); pase.setPipeline(pTriFut); pase.draw(3, fc, 0, f0); }
        if (capas & 8) { pase.setPipeline(pNodos); pase.draw(4, n, 0, e.primero); }
        // la línea elegida va la última: encima de los nodos, que de lejos la taparían
        if (e.linea !== false && capas & 16) { pase.setPipeline(pHalo); pase.draw(6, lc, 0, l0); pase.setPipeline(pLinea); pase.draw(6, lc, 0, l0); }
      }
      pase.end();
      gpu.queue.submit([enc.finish()]);
    }

    // Nodo global más cercano al píxel (x, y) del lienzo (en píxeles CSS), dentro de ±TOL píxeles, o -1.
    // Solo dibuja ese cuadrado. Las llamadas se encolan: el buffer de lectura no admite dos a la vez.
    let cola = Promise.resolve();
    function identificar(e, x, y) {
      const r = cola.then(() => identificarYa(e, x, y));
      cola = r.catch(() => {});
      return r;
    }
    async function identificarYa(e, x, y) {
      if (!grupo) return -1;
      ajustarLienzo();   // si el lienzo cambió de tamaño desde el último dibujo, la textura de ids debe seguirlo
      const k = lienzo.width / Math.max(1, lienzo.clientWidth);
      const cx = Math.min(lienzo.width - 1, Math.max(0, Math.floor(x * k))), cy = Math.min(lienzo.height - 1, Math.max(0, Math.floor(y * k)));
      const px = Math.min(Math.max(0, lienzo.width - LADO), Math.max(0, cx - TOL)), py = Math.min(Math.max(0, lienzo.height - LADO), Math.max(0, cy - TOL));
      const an = Math.min(LADO, lienzo.width), al = Math.min(LADO, lienzo.height);
      escribirUniformes(e);
      const n = aDibujar(e);
      const enc = gpu.createCommandEncoder();
      const pase = enc.beginRenderPass({
        colorAttachments: [{ view: texId.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
      });
      pase.setScissorRect(px, py, an, al);
      pase.setBindGroup(0, grupo);
      pase.setPipeline(pIds);
      if (n > 0) pase.draw(4, n, 0, e.primero);
      pase.end();
      enc.copyTextureToBuffer({ texture: texId, origin: { x: px, y: py } }, { buffer: lectura, bytesPerRow: 256 }, [an, al]);
      gpu.queue.submit([enc.finish()]);
      await lectura.mapAsync(GPUMapMode.READ);
      const datos = new Uint32Array(lectura.getMappedRange().slice(0));
      lectura.unmap();
      let mejor = 0, dMejor = Infinity;   // 0 = nada
      for (let j = 0; j < al; j++) for (let i = 0; i < an; i++) {
        const id = datos[j * 64 + i];   // 256 bytes por fila
        const d = (px + i - cx) ** 2 + (py + j - cy) ** 2;
        if (id !== 0 && d < dMejor) { mejor = id; dMejor = d; }
      }
      return mejor - 1;
    }

    // Espera a que la GPU termine lo enviado (para medir tiempos de fotograma de verdad).
    const terminar = () => gpu.queue.onSubmittedWorkDone();

    // se resuelve si el dispositivo se pierde (GPU reiniciada, controlador, memoria)
    return { subir, subirMeta, dibujar, identificar, terminar, gpu, formato, perdido: gpu.lost };
  }

  window.Render = { crear, cota, instancias, FLOATS_U };
})();
