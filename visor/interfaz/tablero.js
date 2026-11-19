// Tablero 2D (rejilla de casillas) y tarjeta de un nodo. La conversión FEN -> casillas es pura y se prueba sin DOM.
// Script clásico: window.Tablero / module.exports.
(function () {
  'use strict';

  const Formato = typeof module !== 'undefined' && module.exports ? require('./formato.js') : window.Formato;

  const PIEZAS = {
    // las blancas usan también el glifo relleno (♚…), pintado de blanco: se leen mejor sobre el tablero
    K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
  };

  // Casilla "e4" -> índice 0..63 con a8 = 0
  const casilla = s => (8 - Number(s[1])) * 8 + (s.charCodeAt(0) - 97);

  // FEN -> 64 casillas (a8 = 0): la letra de la pieza o '' si está vacía.
  function fenACeldas(fen) {
    const r = [];
    for (const ch of fen.split(' ')[0]) {
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '8') for (let k = 0; k < Number(ch); k++) r.push('');
      else r.push(ch);
    }
    return r;
  }

  // Dibuja el tablero y la tarjeta en tableroEl.
  function crear(tableroEl) {
    tableroEl.innerHTML = '<div class="rejilla"></div><div class="nodo" hidden></div>';
    const rejilla = tableroEl.firstChild, nodoEl = tableroEl.lastChild;
    const celdas = [];
    for (let i = 0; i < 64; i++) {
      const d = document.createElement('div');
      d.className = 'casilla ' + (((i >> 3) + (i & 7)) % 2 === 0 ? 'clara' : 'oscura');
      rejilla.appendChild(d);
      celdas.push(d);
    }
    let fenPintado = null, jugadaPintada = null;
    return {
      // Dibuja el tablero de un FEN y marca origen y destino de la jugada (UCI), si la hay.
      pintar(fen, jugadaUci) {
        if (fen === fenPintado && jugadaUci === jugadaPintada) return;
        fenPintado = fen; jugadaPintada = jugadaUci;
        fenACeldas(fen).forEach((ch, i) => {
          celdas[i].textContent = ch ? PIEZAS[ch] + '\uFE0E' : '';   // selector de texto: nunca emoji en color
          celdas[i].classList.toggle('pieza-b', ch !== '' && ch === ch.toUpperCase());
        });
        const marcadas = jugadaUci ? [casilla(jugadaUci.slice(0, 2)), casilla(jugadaUci.slice(2, 4))] : [];
        celdas.forEach((d, k) => d.classList.toggle('marca', marcadas.includes(k)));
      },
      // Tarjeta bajo el tablero con lo que es un nodo (Arbol.describir); null la oculta.
      nodo(descripcion, enLinea) {
        nodoEl.hidden = !descripcion;
        const html = descripcion ? Formato.textoNodo(descripcion, enLinea) : '';
        if (nodoEl.innerHTML !== html) nodoEl.innerHTML = html;
      },
    };
  }

  const Tablero = { casilla, fenACeldas, crear };
  if (typeof module !== 'undefined' && module.exports) module.exports = Tablero;
  else window.Tablero = Tablero;
})();
