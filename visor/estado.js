// Estado del visor: vista, reproducción, iteración y foco, con suscripciones. Sin DOM ni GPU.
// Script clásico: window.Estado / module.exports.
(function () {
  'use strict';

  const VISTAS = ['curso', 'python', 'rust', 'ampliado', 'v4', 'comparar'];

  // iteraciones: número de iteraciones de la grabación (1..n). duracion_s: lo que dura la reproducción.
  function crear({ vista = 'curso', iteraciones = 1, duracion_s = 1 } = {}) {
    if (!VISTAS.includes(vista)) throw new Error('vista desconocida: ' + vista);
    const s = { vista, iteraciones, duracion_s, tiempo: 0, iteracion: iteraciones, foco: -1, reproduciendo: false };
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
      // tiempo de reproducción, acotado a [0, duracion_s]; al llegar al final se detiene
      avanzar(dt) {
        if (!s.reproduciendo) return;
        const t = Math.min(s.duracion_s, s.tiempo + dt);
        poner('tiempo', t);
        if (t >= s.duracion_s) poner('reproduciendo', false);
      },
      reproducir() {
        if (s.tiempo >= s.duracion_s) poner('tiempo', 0);
        poner('reproduciendo', true);
      },
      pausar: () => poner('reproduciendo', false),
      irA: t => poner('tiempo', Math.min(s.duracion_s, Math.max(0, t))),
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
