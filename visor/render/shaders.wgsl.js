// Shaders WGSL del visor. Todo lo que cambia con la reproducción (nodos visibles, ply, foco, fundido) llega
// como uniforms: ningún buffer se reescribe al cambiar de iteración o de foco. Script clásico: window.Shaders.
(function () {
  'use strict';

  const WGSL = /* wgsl */`
struct U {
  vp: mat4x4f,
  pantalla: vec2f,   // píxeles del lienzo
  visibles: f32,     // nodos globales < visibles se dibujan
  plyMax: f32,
  foco0: f32,        // subárbol enfocado: nodos foco0 <= g < foco1; foco0 < 0, sin foco
  foco1: f32,
  fundido: f32,
  pxMin: f32,        // diámetro mínimo de un nodo, en píxeles
  corte: f32,        // profundidad máxima en la vista (clip.w); más lejos no se dibuja
  dpr: f32,          // píxeles del lienzo por píxel CSS: los tamaños fijos en píxeles se multiplican por él
  umbral: f32,       // peso mínimo (2·log2 del subárbol) para dibujar un nodo; 0, todos. La línea elegida siempre se dibuja
  umbralFuera: f32,  // lo mismo para los nodos fuera del subárbol enfocado
  plano: vec4f,      // (n, d): no se dibuja lo que queda detrás, n·p > d (modo mitad); n = 0, sin corte
};
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> pos: array<f32>;       // x,y,z por nodo global
@group(0) @binding(2) var<storage, read> datosNodo: array<u32>;      // ply (8 bits) | tipo << 8 | esLinea << 16
@group(0) @binding(3) var<storage, read> color: array<u32>;     // RGBA8
@group(0) @binding(4) var<storage, read> padre: array<i32>;     // nodo global del padre, -1 en la raíz
@group(0) @binding(5) var<storage, read> poda: array<f32>;      // jugadas descartadas en el nodo (todas las causas)
@group(0) @binding(6) var<storage, read> futiles: array<f32>;   // de ellas, las saltadas por futility
@group(0) @binding(7) var<storage, read> lista: array<u32>;     // nodos con poda por futility, con otra poda y de la línea (cada tramo, ordenado)

override futil: u32 = 0u;   // 1: dibuja las podas por futility; 0: las demás (cortes beta)
override halo: u32 = 0u;    // 1: dibuja el resplandor claro de la línea elegida (más ancho, debajo de la blanca)

const FONDO = vec3f(0.090, 0.094, 0.106);   // gris carbón #17181B (el mismo que render.js y render.html)
const APAGADO = 0.85;
const FUERA = vec4f(2.0, 2.0, 2.0, 1.0);

fn punto(i: u32) -> vec3f { return vec3f(pos[3u * i], pos[3u * i + 1u], pos[3u * i + 2u]); }
// jugadas descartadas del nodo en la causa que dibuja esta pipeline
fn cuentaPoda(i: u32) -> f32 { return select(poda[i] - futiles[i], futiles[i], futil == 1u); }
fn colorPoda() -> vec3f { return select(vec3f(0.478, 0.518, 0.600), vec3f(0.77, 0.71, 0.99), futil == 1u); }
fn esLinea(i: u32) -> bool { return ((datosNodo[i] >> 16u) & 1u) == 1u; }
fn peso(i: u32) -> f32 { return f32((datosNodo[i] >> 17u) & 63u); }
// Esqueleto: de lejos solo se dibujan los nodos cuyo subárbol pesa al menos el umbral (los padres pesan más que sus
// hijos, así que lo dibujado sigue conectado); la línea elegida y las iteraciones pequeñas (umbral 0) se dibujan enteras.
fn umbralDe(i: u32) -> f32 { return select(u.umbral, u.umbralFuera, apagado(i)); }
fn detras(i: u32) -> bool { return dot(u.plano.xyz, punto(i)) > u.plano.w && dot(u.plano.xyz, u.plano.xyz) > 0.0; }
fn oculto(i: u32) -> bool {
  return detras(i) || f32(i) >= u.visibles || f32(datosNodo[i] & 255u) > u.plyMax || (!esLinea(i) && peso(i) < umbralDe(i));
}
fn apagado(i: u32) -> bool { return u.foco0 >= 0.0 && (f32(i) < u.foco0 || f32(i) >= u.foco1); }
// Los nodos del esqueleto no se funden con el fondo: opacidad mínima que crece con su peso sobre el umbral.
fn realce(i: u32) -> f32 {
  let um = umbralDe(i);
  return select(0.0, clamp(0.5 + (peso(i) - um) / 12.0, 0.5, 1.0), um > 0.0);
}
// Jerarquía de lejos: cuanto más profundo el nodo (ply) y más pequeño se ve un nodo corriente (radio 0,18 en w),
// más se desvanece (hasta «suelo»); de cerca (>8 px) no hay efecto.
fn jerarquia(ply: u32, w: f32, suelo: f32) -> f32 {
  let px = 0.18 * u.vp[1][1] * u.pantalla.y * 0.5 / max(w, 1e-4) / u.dpr;
  let lejos = 1.0 - smoothstep(2.0, 8.0, px);
  return mix(1.0, suelo, smoothstep(2.0, 9.0, f32(ply)) * lejos);
}

// Muestreo estable de lo casi invisible: un elemento cuya opacidad final «a» es menor que MUESTREO se dibuja solo con
// probabilidad a / MUESTREO (nunca menos de MIN_MUESTRA; se decide sin el fundido, para que no parpadee) y con la opacidad compensada: la misma tinta con menos
// fragmentos. Depende solo del índice, así que no parpadea. Devuelve la opacidad que se usa; 0 = no dibujar.
const MUESTREO = 0.3;
const MIN_MUESTRA = 0.2;
fn azar(i: u32) -> f32 {
  let h = i * 747796405u + 2891336453u;
  let w = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return f32(((w >> 22u) ^ w) & 0xFFFFFFu) / 16777216.0;
}
fn muestrear(i: u32, a: f32) -> f32 {
  if (a >= MUESTREO) { return a; }
  let k = max(a / MUESTREO, MIN_MUESTRA);
  return select(0.0, a / k, azar(i) < k);
}

// Un nodo o arista pegado a la cámara (profundidad w en unidades del mundo) se desvanece: de cerca solo estorba.
// Opaco a partir de CERCA1, invisible por debajo de CERCA0 (el zoom se frena a 0,3 del nodo más próximo).
const CERCA0 = 0.3;
const CERCA1 = 0.9;
fn cercania(w: f32) -> f32 { return smoothstep(CERCA0, CERCA1, w); }

fn atenuar(c: vec3f, i: u32) -> vec3f { return select(c, mix(c, FONDO, APAGADO), apagado(i)); }

// Un segmento entre dos puntos en clip se descarta si uno queda más allá del corte, si los dos quedan
// detrás de la cámara o si los dos quedan fuera del mismo lado de la pantalla.
fn fuera2(a: vec4f, b: vec4f) -> bool {
  if (a.w > u.corte || b.w > u.corte) { return true; }
  if (a.w <= 1e-4 && b.w <= 1e-4) { return true; }
  if (a.w > 0.0 && b.w > 0.0) {
    if ((a.x > a.w && b.x > b.w) || (a.x < -a.w && b.x < -b.w)) { return true; }
    if ((a.y > a.w && b.y > b.w) || (a.y < -a.w && b.y < -b.w)) { return true; }
  }
  return false;
}

fn radio(m: u32) -> f32 {
  let ply = m & 255u; let tipo = (m >> 8u) & 255u;
  var r = 0.18;
  if (tipo == 1u) { r = 0.14; }
  else if (ply == 0u) { r = 0.9; } else if (ply == 1u) { r = 0.45; } else if (ply == 2u) { r = 0.3; }
  if (tipo == 3u) { r = r * 1.6; }
  // radio por vecino: un nodo no se solapa con el más cercano (0,45 de su distancia); 255 = sin vecino a menos de 0,4
  let vecino = m >> 24u;
  if (vecino < 255u) { r = min(r, 0.45 * 0.4 * f32(max(vecino, 1u)) / 255.0); }
  return r;
}

// ---- nodos: un disco por instancia, de cara a la cámara
struct SalidaNodo {
  @builtin(position) p: vec4f,
  @location(0) uv: vec2f,
  @location(1) c: vec4f,
  @location(2) @interpolate(flat) id: u32,
  @location(3) @interpolate(flat) tipo: u32,
  @location(4) @interpolate(flat) s: f32,   // píxeles del lienzo por unidad de uv (para suavizar el borde)
};

// Silueta por tipo: disco (normal, quiescencia, cortas, IIR), anillo (tabla), cuadrado (terminal), rombo (nula y RFP).
// Distancia con signo al borde, en unidades de uv (negativa dentro).
fn distancia(uv: vec2f, tipo: u32) -> f32 {
  if (tipo == 2u) { let l = length(uv); return max(l - 1.0, 0.5477 - l); }
  if (tipo == 3u) { return max(abs(uv.x), abs(uv.y)) - 0.85; }
  if (tipo == 4u || tipo == 6u) { return (abs(uv.x) + abs(uv.y) - 1.0) * 0.7071; }
  return length(uv) - 1.0;
}

@vertex fn vsNodo(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> SalidaNodo {
  var q = array<vec2f, 4>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(1, 1));   // triangle-strip
  var o: SalidaNodo;
  o.id = i + 1u;
  o.uv = q[v];
  o.s = 1.0;
  o.tipo = (datosNodo[i] >> 8u) & 255u;
  if (oculto(i)) { o.p = FUERA; return o; }
  var clip = u.vp * vec4f(punto(i), 1.0);
  // radio en píxeles: tamaño del mundo proyectado, con mínimo
  // tamaño mínimo mayor para las formas que se distinguen por el contorno (anillo, cuadrado, rombo); máximo para la raíz
  let forma = o.tipo == 2u || o.tipo == 3u || o.tipo == 4u || o.tipo == 6u;
  let real = radio(datosNodo[i]) * u.vp[1][1] * u.pantalla.y * 0.5 / max(clip.w, 1e-4);
  let minimo = select(u.pxMin, 2.0 * u.pxMin, forma) * 0.5;
  let px = clamp(real, minimo, 14.0 * u.dpr);
  // lo que el mínimo agranda se compensa con transparencia (misma tinta que el tamaño real): de lejos, un millón
  // de puntos opacos se funden en una masa saturada
  let suelo = select(select(0.12, 0.3, forma), 0.05, o.tipo == 1u);   // la quiescencia es la mayoría: la que más tapa
  let tenue = clamp((real / minimo) * (real / minimo), suelo, 1.0);
  let esc = select(1.0, 1.3, o.tipo == 4u || o.tipo == 6u);   // el rombo se dibuja en un cuadrado mayor para no recortar sus puntas
  // el cuadrado lleva 1 px de margen para el borde suavizado: uv llega a ±(1 + 1/s)
  let s = px * esc;
  let marco = 1.0 + 1.0 / s;
  let ex = (s + 1.0) * 2.0 / u.pantalla.x * clip.w;
  let ey = (s + 1.0) * 2.0 / u.pantalla.y * clip.w;
  if (clip.w <= 1e-4 || clip.w > u.corte || abs(clip.x) - ex > clip.w || abs(clip.y) - ey > clip.w) { o.p = FUERA; return o; }
  clip.x += q[v].x * ex;
  clip.y += q[v].y * ey;
  o.p = clip;
  o.uv = q[v] * marco;
  o.s = s;
  var a = max(tenue * select(jerarquia(datosNodo[i] & 255u, clip.w, 0.4), 1.0, esLinea(i)), realce(i)) * cercania(clip.w);
  if (!esLinea(i) && !(u.foco0 >= 0.0 && !apagado(i))) { a = muestrear(i, a); }   // la línea y el foco no se muestrean
  if (a <= 0.0) { o.p = FUERA; return o; }
  o.c = vec4f(atenuar(unpack4x8unorm(color[i]).rgb, i), a * u.fundido);
  return o;
}

@fragment fn fsNodo(e: SalidaNodo) -> @location(0) vec4f {
  let cobertura = clamp(0.5 - distancia(e.uv, e.tipo) * e.s, 0.0, 1.0);   // borde suavizado de 1 px
  if (cobertura <= 0.0) { discard; }
  return vec4f(e.c.rgb, e.c.a * cobertura);
}

@fragment fn fsId(e: SalidaNodo) -> @location(0) u32 {
  if (distancia(e.uv, e.tipo) > 0.0) { discard; }
  return e.id;
}

// ---- aristas (padre -> nodo) y podas (segmento hacia fuera): dos vértices por instancia
struct SalidaLinea { @builtin(position) p: vec4f, @location(0) c: vec4f, @location(1) t: f32 };   // t: posición a lo ancho (−1..1), solo la usa el resplandor

@vertex fn vsArista(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> SalidaLinea {
  var o: SalidaLinea;
  let pa = padre[i];
  if (pa < 0 || oculto(i)) { o.p = FUERA; return o; }
  let ca = u.vp * vec4f(punto(u32(pa)), 1.0);
  let cb = u.vp * vec4f(punto(i), 1.0);
  if (fuera2(ca, cb)) { o.p = FUERA; return o; }
  o.p = select(cb, ca, v == 0u);
  let wv = select(cb.w, ca.w, v == 0u);
  // jerarquía de lejos: las aristas cercanas a la raíz mandan y las profundas (millones) quedan de fondo
  var a = max(0.93 * jerarquia(datosNodo[i] & 255u, cb.w, 0.11), 0.3 * realce(i)) * cercania(wv);
  if (!esLinea(i) && !(u.foco0 >= 0.0 && !apagado(i))) { a = muestrear(i, a); }
  if (a <= 0.0) { o.p = FUERA; return o; }
  o.c = vec4f(atenuar(vec3f(0.36, 0.40, 0.49), i), a * u.fundido);
  return o;
}

@vertex fn vsPoda(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> SalidaLinea {
  var o: SalidaLinea;
  let i = lista[k];
  let n = cuentaPoda(i);
  if (n <= 0.0 || oculto(i)) { o.p = FUERA; return o; }
  let a = punto(i);
  var d = vec3f(a.x, 0.0, a.z);
  let h = length(d);
  d = select(vec3f(0.0), d / max(h, 1e-6), h > 1e-6);
  d.y = -0.6;
  let b = a + normalize(d) * (1.0 + log2(n));
  let ca = u.vp * vec4f(a, 1.0);
  let cb = u.vp * vec4f(b, 1.0);
  if (fuera2(ca, cb)) { o.p = FUERA; return o; }
  o.p = select(ca, cb, v == 1u);
  o.c = vec4f(atenuar(colorPoda(), i), 0.6 * jerarquia(datosNodo[i] & 255u, cb.w, 0.15) * u.fundido);
  return o;
}

// línea elegida: arista gruesa blanca (cuadrado entre el padre y el nodo, de ancho fijo en píxeles)
@vertex fn vsLinea(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> SalidaLinea {
  var q = array<vec2f, 6>(vec2f(0, -1), vec2f(1, -1), vec2f(1, 1), vec2f(0, -1), vec2f(1, 1), vec2f(0, 1));
  var o: SalidaLinea;
  let i = lista[k];
  let pa = padre[i];
  if (pa < 0 || !esLinea(i) || oculto(i)) { o.p = FUERA; return o; }
  let ca = u.vp * vec4f(punto(u32(pa)), 1.0);
  let cb = u.vp * vec4f(punto(i), 1.0);
  if (ca.w <= 1e-4 || cb.w <= 1e-4 || fuera2(ca, cb)) { o.p = FUERA; return o; }
  let a = ca.xy / ca.w; let b = cb.xy / cb.w;
  let dir = normalize((b - a) * u.pantalla + vec2f(1e-6, 0.0));
  let ancho = (1.5 + select(0.0, 5.0, halo == 1u)) * u.dpr;   // 1,5 px a cada lado; el resplandor, 5 px más
  let lado = vec2f(-dir.y, dir.x) * q[v].y * ancho * 2.0 / u.pantalla;
  let base = mix(a, b, q[v].x) + lado;
  let z = mix(ca.z / ca.w, cb.z / cb.w, q[v].x);
  o.p = vec4f(base, z, 1.0);
  o.c = select(vec4f(atenuar(vec3f(0.95, 0.95, 0.93), i), u.fundido), vec4f(atenuar(vec3f(1.0, 0.97, 0.85), i), 0.6 * u.fundido), halo == 1u);
  o.t = q[v].y;
  return o;
}

// poda: triángulo invertido sólido al final del segmento
@vertex fn vsPodaTri(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> SalidaLinea {
  var t = array<vec2f, 3>(vec2f(-1, 1), vec2f(1, 1), vec2f(0, -1));
  var o: SalidaLinea;
  let i = lista[k];
  let n = cuentaPoda(i);
  if (n <= 0.0 || oculto(i)) { o.p = FUERA; return o; }
  let a = punto(i);
  var d = vec3f(a.x, 0.0, a.z);
  let h = length(d);
  d = select(vec3f(0.0), d / max(h, 1e-6), h > 1e-6);
  d.y = -0.6;
  var c = u.vp * vec4f(a + normalize(d) * (1.0 + log2(n)), 1.0);
  if (c.w <= 1e-4 || c.w > u.corte || abs(c.x) > 1.1 * c.w || abs(c.y) > 1.1 * c.w) { o.p = FUERA; return o; }
  c.x += t[v].x * 2.5 * u.dpr * 2.0 / u.pantalla.x * c.w;
  c.y += t[v].y * 2.5 * u.dpr * 2.0 / u.pantalla.y * c.w;
  o.p = c;
  o.c = vec4f(atenuar(colorPoda(), i), 0.6 * jerarquia(datosNodo[i] & 255u, c.w, 0.15) * u.fundido);
  return o;
}

@fragment fn fsLinea(e: SalidaLinea) -> @location(0) vec4f { return e.c; }
// resplandor: opacidad máxima en el eje de la línea y cae a 0 en el borde
@fragment fn fsResplandor(e: SalidaLinea) -> @location(0) vec4f { let k = 1.0 - abs(e.t); return vec4f(e.c.rgb, e.c.a * k * k); }
`;

  window.Shaders = { WGSL };
})();
