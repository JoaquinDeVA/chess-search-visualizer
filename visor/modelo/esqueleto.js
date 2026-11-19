// Esqueleto del árbol: qué nodos se dibujan de lejos (por peso del subárbol) y cuáles frenan el zoom. Funciones puras.
// Script clásico: window.Esqueleto / module.exports.
(function () {
  'use strict';

  const Empaquetado = typeof module !== 'undefined' && module.exports ? require('./empaquetado.js') : window.Empaquetado;

  // De lejos solo se dibujan los nodos cuyo subárbol pesa al menos un umbral (ver Arbol.pesos). El umbral deja
  // ~OBJETIVO_ESQUELETO nodos con el árbol entero a la vista y baja a 0 al acercarse la cámara.
  const OBJETIVO_ESQUELETO = 20000;

  // Umbral de peso según el zoom: el completo a la distancia del último encuadre (distRef), y baja a 0 al acercarse a
  // una décima de ella (escala logarítmica: cada vez que la cámara se acerca a la mitad, baja un 30 %).
  const zoomUmbral = (dist, distRef) => Math.min(1, Math.max(0, 1 + Math.log10(dist / distRef)));

  // Margen de la cámara a un nodo: 1,1 veces el radio nominal del shader (los discos mayores: raíz, ply 1…).
  function margenNodo(ply, tipo) {
    const base = tipo === 1 ? 0.14 : ply === 0 ? 0.9 : ply === 1 ? 0.45 : ply === 2 ? 0.3 : 0.18;
    return 1.1 * base * (tipo === 3 ? 1.6 : 1);
  }

  // Nodos del rango r de disco mayor que el margen general: x, y, z y su margen propio, seguidos.
  function nodosGrandes(c, pos, r, margen) {
    const g = [];
    for (let i = r.primero; i <= r.ultimo; i++) {
      const m = margenNodo(c.ply[i], c.tipo[i]);
      if (m > margen) g.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], m);
    }
    return Float32Array.from(g);
  }

  // Posiciones que el zoom no atraviesa: los nodos que se dibujan (los del esqueleto; con umbral 0, todos). Los demás,
  // más pequeños, se desvanecen al acercarse a ellos y no estorban. umbral: el del árbol entero de ese rango.
  function obstaculosDelEsqueleto(pos, meta, r, umbral) {
    const mn = umbral / 2;
    if (mn <= 0) return pos.subarray(3 * r.primero, 3 * (r.ultimo + 1));
    const o = [];
    for (let i = r.primero; i <= r.ultimo; i++) if (Empaquetado.leer('peso', meta[i]) >= mn) o.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
    return Float32Array.from(o);
  }

  const Esqueleto = { OBJETIVO_ESQUELETO, zoomUmbral, margenNodo, nodosGrandes, obstaculosDelEsqueleto };
  if (typeof module !== 'undefined' && module.exports) module.exports = Esqueleto;
  else window.Esqueleto = Esqueleto;
})();
