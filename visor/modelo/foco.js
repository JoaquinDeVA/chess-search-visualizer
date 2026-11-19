// Foco en el árbol: subárbol de un nodo, jugadas siguientes por tamaño y camino desde la raíz. Funciones puras sobre
// las columnas de la grabación (c), el índice de hijos (arbol, de Arbol.preparar) y las iteraciones.
// Script clásico: window.Foco / module.exports.
(function () {
  'use strict';

  // Fin (exclusivo) del subárbol del nodo g: el nodo siguiente que no cuelga de él. Sin recorrerlo: es el siguiente
  // hermano de g o, si es el último, el de su padre.
  function finSubarbol(arbol, c, iters, g) {
    const p = c.padre[g];
    if (p < 0) return iters.find(it => it.primero === g).ultimo + 1;
    const hs = arbol.hijos(p), k = hs.indexOf(g);
    return k + 1 < hs.length ? hs[k + 1] : finSubarbol(arbol, c, iters, p);
  }

  // Fin (exclusivo) de los descendientes de f dentro del rango que acaba en `ultimo`: la búsqueda es en
  // profundidad, así que los descendientes van seguidos.
  function finFoco(c, f, ultimo) {
    let fin = f + 1;
    while (fin <= ultimo && c.ply[fin] > c.ply[f]) fin++;
    return fin;
  }

  // Hijos del nodo g (g < 0: la raíz de la última iteración, ultimaPrimero) con el tamaño de su subárbol, de mayor a
  // menor: las jugadas que más esfuerzo recibieron primero.
  function hijosOrdenados(arbol, c, iters, g, ultimaPrimero) {
    const padre = g < 0 ? ultimaPrimero : g;
    return Array.from(arbol.hijos(padre), h => ({ g: h, nodos: finSubarbol(arbol, c, iters, h) - h, enLinea: !!arbol.esLinea[h] }))
      .sort((a, b) => b.nodos - a.nodos || a.g - b.g);
  }

  // Nodos de la raíz hasta g (ambos incluidos); vacío si g < 0.
  function camino(c, g) {
    const r = [];
    for (let k = g; k >= 0; k = c.padre[k]) r.push(k);
    return r.reverse();
  }

  const Foco = { finSubarbol, finFoco, hijosOrdenados, camino };
  if (typeof module !== 'undefined' && module.exports) module.exports = Foco;
  else window.Foco = Foco;
})();
