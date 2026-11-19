// Worker: descarga y descomprime una grabación, dispone todas sus iteraciones y empaqueta los datos por nodo,
// fuera del hilo principal. Responde con todo listo para subir a la GPU (los buffers se transfieren, no se copian).
// Pedido: { nombre }. Respuestas: { grab, prep: { pos, meta, color, poda, futiles, plyMaximo } } o { error };
// después { vecino } con el radio por vecino de todos los nodos (la primera no lo trae).
'use strict';
self.window = self;   // los scripts clásicos del visor cuelgan de window
importScripts('../modelo/datos.js', '../modelo/layout.js', '../modelo/reloj.js', '../modelo/descripcion.js', '../modelo/arbol.js', '../render/paleta.js', '../modelo/empaquetado.js');

self.onmessage = async e => {
  try {
    const nombre = e.data.nombre;
    importScripts('../../datos/' + nombre + '.js');
    const grab = await Arbol.abrir(self.GRABACIONES[nombre]);
    const c = grab.nodos, arbol = Arbol.preparar(grab), n = arbol.n;
    const { pos, vecino, completar } = Arbol.disponerTodo(arbol, grab.meta.iteraciones, n, true);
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
    const buffers = [pos, meta, color, poda, futiles, ...Object.values(c).filter(ArrayBuffer.isView)].map(a => a.buffer);
    self.postMessage({ grab, prep: { pos, meta, color, poda, futiles, plyMaximo } }, buffers);
    // el radio por vecino de las demás iteraciones llega después: no retrasa el primer pintado
    const resto = completar();
    self.postMessage({ vecino: resto }, [resto.buffer]);
  } catch (err) {
    self.postMessage({ error: String(err && err.message || err), falta: /Failed to execute 'importScripts'|NetworkError/.test(String(err)) });
  }
};
