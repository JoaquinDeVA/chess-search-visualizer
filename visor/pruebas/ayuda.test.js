const test = require('node:test');
const assert = require('node:assert');
const Catalogo = require('../app/catalogo.js');
const A = require('../interfaz/ayuda.js');

test('htmlVistas: una fila por tecla, con el nombre de la grabación y «Comparar»', () => {
  const h = A.htmlVistas({ '1': 'curso', '6': 'comparar' }, Catalogo.CATALOGO);
  assert.match(h, /<kbd>1<\/kbd><\/dt><dd>Red del curso/);
  assert.match(h, /<kbd>6<\/kbd><\/dt><dd>Comparar \(dos a la vez\)/);
});

test('htmlLeyenda: futility va tras la poda y solo salen las técnicas de lo que se ve', () => {
  const rust = A.htmlLeyenda(Catalogo.tecnicasDeVarias(['rust']));
  assert.doesNotMatch(rust, /RFP|LMR|futility/i);
  const v4 = A.htmlLeyenda(Catalogo.tecnicasDeVarias(['v4']));
  assert.match(v4, /RFP/);
  const fut = Catalogo.TECNICAS.find(t => t.clave === 'futiles').ayuda;
  assert.ok(v4.indexOf('triángulo gris') < v4.indexOf(fut));
  assert.ok(v4.endsWith('</dd>') && /línea elegida/.test(v4.slice(-120)));
});
