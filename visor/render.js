// Render WebGPU: dispositivo, buffers de almacenamiento, pipelines de nodos, aristas y podas, y pase de
// identificadores para elegir un nodo. No sabe de grabaciones ni de DOM más que el lienzo.
// Script clásico: window.Render.
(function () {
  'use strict';

  const FONDO = { r: 0.090, g: 0.094, b: 0.106, a: 1 };   // gris carbón #17181B, igual que el shader
  const PX_MIN = 2.5;   // diámetro mínimo de un nodo: que no desaparezca de lejos
  const ALPHA = {
    color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
    alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  };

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
    const pTriPoda = pipeline('vsPodaTri', 'fsLinea', 'triangle-list', mezcla);
    const pTriFut = pipeline('vsPodaTri', 'fsLinea', 'triangle-list', mezcla, {}, { futil: 1 });
    const pIds = pipeline('vsNodo', 'fsId', 'triangle-strip', { format: 'r32uint' },
      { depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' } });

    const uniformes = gpu.createBuffer({ size: 112, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const datosU = new Float32Array(28);
    let buffers = null, grupo = null;
    let tramos = null;   // { norm, fut, linea }: cada uno { inicio, ids } dentro del buffer `lista`
    let texId = null, texProf = null;
    const lectura = gpu.createBuffer({ size: 256, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });

    function ajustarLienzo() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(lienzo.clientWidth * dpr)), h = Math.max(1, Math.round(lienzo.clientHeight * dpr));
      if (lienzo.width === w && lienzo.height === h && texId) return;
      lienzo.width = w; lienzo.height = h;
      if (texId) { texId.destroy(); texProf.destroy(); }
      texId = gpu.createTexture({ size: [w, h], format: 'r32uint', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
      texProf = gpu.createTexture({ size: [w, h], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT });
    }
    ajustarLienzo();

    function subirBuffer(typed, extra = 0) {
      const b = gpu.createBuffer({ size: Math.max(16, typed.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | extra });
      gpu.queue.writeBuffer(b, 0, typed);
      return b;
    }

    // Primer índice de `ids` (ordenado) con valor >= x.
    function cota(ids, x) {
      let a = 0, b = ids.length;
      while (a < b) { const m = (a + b) >> 1; if (ids[m] < x) a = m + 1; else b = m; }
      return a;
    }

    // Sube los datos por nodo global: pos (Float32 x3), meta (Uint32), color (Uint32), padre (Int32), poda y futiles (Float32).
    // Las podas y la línea principal solo afectan a pocos nodos: se dibujan desde listas ordenadas de esos nodos
    // (un tramo cada una en `lista`) y no sobre los n nodos.
    function subir(d) {
      if (buffers) for (const b of Object.values(buffers)) b.destroy();
      const norm = [], fut = [], linea = [];
      for (let g = 0; g < d.poda.length; g++) {
        if (d.poda[g] - d.futiles[g] > 0) norm.push(g);
        if (d.futiles[g] > 0) fut.push(g);
        if ((d.meta[g] >> 16) & 1) linea.push(g);
      }
      tramos = { norm: { inicio: 0, ids: norm }, fut: { inicio: norm.length, ids: fut }, linea: { inicio: norm.length + fut.length, ids: linea } };
      buffers = { pos: subirBuffer(d.pos), meta: subirBuffer(d.meta), color: subirBuffer(d.color), padre: subirBuffer(d.padre), poda: subirBuffer(d.poda), futiles: subirBuffer(d.futiles), lista: subirBuffer(Uint32Array.from([...norm, ...fut, ...linea])) };
      grupo = gpu.createBindGroup({
        layout: layoutGrupo,
        entries: [{ binding: 0, resource: { buffer: uniformes } }].concat(
          ['pos', 'meta', 'color', 'padre', 'poda', 'futiles', 'lista'].map((k, i) => ({ binding: i + 1, resource: { buffer: buffers[k] } }))),
      });
    }

    // e = { vp, primero, cuenta (nodos de la iteración), visibles, plyMax, foco0, foco1, fundido, corte }
    function escribirUniformes(e) {
      datosU.set(e.vp, 0);
      datosU.set([lienzo.width, lienzo.height, e.visibles, e.plyMax, e.foco0, e.foco1, e.fundido, PX_MIN, e.corte === undefined ? 1e9 : e.corte], 16);
      gpu.queue.writeBuffer(uniformes, 0, datosU);
    }
    const aDibujar = e => Math.max(0, Math.min(e.cuenta, e.visibles - e.primero));

    // Instancias (primera, cuántas) de un tramo de `lista` para los nodos globales [desde, hasta).
    function instancias(t, desde, hasta) {
      const a = cota(t.ids, desde), b = cota(t.ids, hasta);
      return [t.inicio + a, b - a];
    }

    function dibujar(e) {
      if (!grupo) return;
      ajustarLienzo();
      escribirUniformes(e);
      const n = aDibujar(e);
      const enc = gpu.createCommandEncoder();
      const pase = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), clearValue: FONDO, loadOp: 'clear', storeOp: 'store' }] });
      pase.setBindGroup(0, grupo);
      if (n > 0) {
        pase.setPipeline(pAristas); pase.draw(2, n, 0, e.primero);
        const hasta = e.primero + n;
        const [n0, nc] = instancias(tramos.norm, e.primero, hasta), [f0, fc] = instancias(tramos.fut, e.primero, hasta);
        const [l0, lc] = instancias(tramos.linea, e.primero, hasta);
        pase.setPipeline(pPodas); pase.draw(2, nc, 0, n0);
        pase.setPipeline(pPodasFut); pase.draw(2, fc, 0, f0);
        pase.setPipeline(pTriPoda); pase.draw(3, nc, 0, n0);
        pase.setPipeline(pTriFut); pase.draw(3, fc, 0, f0);
        pase.setPipeline(pLinea); pase.draw(6, lc, 0, l0);
        pase.setPipeline(pNodos); pase.draw(4, n, 0, e.primero);
      }
      pase.end();
      gpu.queue.submit([enc.finish()]);
    }

    // Nodo global bajo el píxel (x, y) del lienzo (en píxeles CSS), o -1. Dibuja solo ese píxel.
    async function identificar(e, x, y) {
      if (!grupo) return -1;
      const k = lienzo.width / Math.max(1, lienzo.clientWidth);
      const px = Math.min(lienzo.width - 1, Math.max(0, Math.floor(x * k))), py = Math.min(lienzo.height - 1, Math.max(0, Math.floor(y * k)));
      escribirUniformes(e);
      const n = aDibujar(e);
      const enc = gpu.createCommandEncoder();
      const pase = enc.beginRenderPass({
        colorAttachments: [{ view: texId.createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: { view: texProf.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
      pase.setScissorRect(px, py, 1, 1);
      pase.setBindGroup(0, grupo);
      pase.setPipeline(pIds);
      if (n > 0) pase.draw(4, n, 0, e.primero);
      pase.end();
      enc.copyTextureToBuffer({ texture: texId, origin: { x: px, y: py } }, { buffer: lectura, bytesPerRow: 256 }, [1, 1]);
      gpu.queue.submit([enc.finish()]);
      await lectura.mapAsync(GPUMapMode.READ);
      const id = new Uint32Array(lectura.getMappedRange().slice(0, 4))[0];
      lectura.unmap();
      return id - 1;   // 0 = nada
    }

    // Espera a que la GPU termine lo enviado (para medir tiempos de fotograma de verdad).
    const terminar = () => gpu.queue.onSubmittedWorkDone();

    return { subir, dibujar, identificar, terminar, gpu, formato };
  }

  window.Render = { crear };
})();
