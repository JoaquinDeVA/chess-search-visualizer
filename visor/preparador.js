// Worker: descarga y descomprime una grabación, dispone todas sus iteraciones y empaqueta los datos por nodo,
// fuera del hilo principal. Responde con todo listo para subir a la GPU (los buffers se transfieren, no se copian).
// Pedido: { nombre }. Respuesta: { grab, prep: { pos, meta, color, poda, futiles, plyMaximo } } o { error }.
'use strict';
self.window = self;   // los scripts clásicos del visor cuelgan de window
importScripts('datos.js', 'arbol.js', 'paleta.js');

self.onmessage = async e => {
  try {
    const nombre = e.data.nombre;
    importScripts('../datos/' + nombre + '.js');
    const grab = await Arbol.abrir(self.GRABACIONES[nombre]);
    const c = grab.nodos, arbol = Arbol.preparar(grab), n = arbol.n;
    const pos = new Float32Array(3 * n);
    for (const it of grab.meta.iteraciones) pos.set(Arbol.disponer(arbol, it.primero, it.ultimo), 3 * it.primero);
    const meta = new Uint32Array(n), color = new Uint32Array(n), poda = new Float32Array(n), futiles = new Float32Array(n);
    let plyMaximo = 0;
    for (let g = 0; g < n; g++) {
      meta[g] = c.ply[g] | c.tipo[g] << 8 | arbol.esLinea[g] << 16;
      color[g] = Paleta.colorNodo(c, g);
      poda[g] = arbol.podas(g);
      futiles[g] = arbol.futiles(g);
      if (c.ply[g] > plyMaximo) plyMaximo = c.ply[g];
    }
    const buffers = [pos, meta, color, poda, futiles, ...Object.values(c).filter(ArrayBuffer.isView)].map(a => a.buffer);
    self.postMessage({ grab, prep: { pos, meta, color, poda, futiles, plyMaximo } }, buffers);
  } catch (err) {
    self.postMessage({ error: String(err && err.message || err), falta: /Failed to execute 'importScripts'|NetworkError/.test(String(err)) });
  }
};
