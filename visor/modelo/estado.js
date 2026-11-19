// Estado del visor: vista, iteración y foco, con suscripciones. Sin DOM ni GPU.
// Script clásico: window.Estado / module.exports.
(function () {
  'use strict';

  const VISTAS = ['curso', 'python', 'rust', 'ampliado', 'v4', 'comparar'];

  // iteraciones: número de iteraciones de la grabación (1..n)
  function crear({ vista = 'curso', iteraciones = 1 } = {}) {
    if (!VISTAS.includes(vista)) throw new Error('vista desconocida: ' + vista);
    const s = { vista, iteraciones, iteracion: iteraciones, foco: -1 };
    const oyentes = new Map();   // campo -> Set de funciones

    function emitir(campo, valor) {
      for (const f of oyentes.get(campo) || []) f(valor);
      for (const f of oyentes.get('*') || []) f(campo, valor);
    }
    function poner(campo, valor) {
      if (s[campo] === valor) return;
      s[campo] = valor;
      emitir(campo, valor);
    }

    return {
      get: campo => s[campo],
      // campo '*' recibe (campo, valor); devuelve la función que cancela la suscripción
      suscribir(campo, f) {
        if (!oyentes.has(campo)) oyentes.set(campo, new Set());
        oyentes.get(campo).add(f);
        return () => oyentes.get(campo).delete(f);
      },
      // cambiar de iteración quita el foco: era un subárbol de otra
      iteracion(k) {
        k = Math.min(s.iteraciones, Math.max(1, k));
        if (k === s.iteracion) return;
        poner('foco', -1);
        poner('iteracion', k);
      },
      enfocar: g => poner('foco', g),
      desenfocar: () => poner('foco', -1),
    };
  }

  const Estado = { VISTAS, crear };
  if (typeof module !== 'undefined' && module.exports) module.exports = Estado;
  else window.Estado = Estado;
})();
