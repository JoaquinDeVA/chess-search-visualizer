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
};
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> pos: array<f32>;       // x,y,z por nodo global
@group(0) @binding(2) var<storage, read> datosNodo: array<u32>;      // ply (8 bits) | tipo << 8
@group(0) @binding(3) var<storage, read> color: array<u32>;     // RGBA8
@group(0) @binding(4) var<storage, read> padre: array<i32>;     // nodo global del padre, -1 en la raíz
@group(0) @binding(5) var<storage, read> poda: array<f32>;      // jugadas descartadas en el nodo

const FONDO = vec3f(0.051, 0.067, 0.090);
const APAGADO = 0.85;
const FUERA = vec4f(2.0, 2.0, 2.0, 1.0);

fn punto(i: u32) -> vec3f { return vec3f(pos[3u * i], pos[3u * i + 1u], pos[3u * i + 2u]); }
fn oculto(i: u32) -> bool { return f32(i) >= u.visibles || f32(datosNodo[i] & 255u) > u.plyMax; }
fn apagado(i: u32) -> bool { return u.foco0 >= 0.0 && (f32(i) < u.foco0 || f32(i) >= u.foco1); }
fn atenuar(c: vec3f, i: u32) -> vec3f { return select(c, mix(c, FONDO, APAGADO), apagado(i)); }

fn radio(m: u32) -> f32 {
  let ply = m & 255u; let tipo = (m >> 8u) & 255u;
  if (tipo == 1u) { return 0.14; }
  var r = 0.18;
  if (ply == 0u) { r = 0.9; } else if (ply == 1u) { r = 0.45; } else if (ply == 2u) { r = 0.3; }
  return select(r, r * 1.6, tipo == 3u);
}

// ---- nodos: un disco por instancia, de cara a la cámara
struct SalidaNodo {
  @builtin(position) p: vec4f,
  @location(0) uv: vec2f,
  @location(1) c: vec4f,
  @location(2) @interpolate(flat) id: u32,
};

@vertex fn vsNodo(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> SalidaNodo {
  var q = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  var o: SalidaNodo;
  o.id = i + 1u;
  o.uv = q[v];
  if (oculto(i)) { o.p = FUERA; return o; }
  var clip = u.vp * vec4f(punto(i), 1.0);
  // radio en píxeles: tamaño del mundo proyectado, con mínimo
  let px = max(radio(datosNodo[i]) * u.vp[1][1] * u.pantalla.y * 0.5 / max(clip.w, 1e-4), u.pxMin * 0.5);
  clip.x += q[v].x * px * 2.0 / u.pantalla.x * clip.w;
  clip.y += q[v].y * px * 2.0 / u.pantalla.y * clip.w;
  o.p = clip;
  o.c = vec4f(atenuar(unpack4x8unorm(color[i]).rgb, i), u.fundido);
  return o;
}

@fragment fn fsNodo(e: SalidaNodo) -> @location(0) vec4f {
  if (dot(e.uv, e.uv) > 1.0) { discard; }
  return e.c;
}

@fragment fn fsId(e: SalidaNodo) -> @location(0) u32 {
  if (dot(e.uv, e.uv) > 1.0) { discard; }
  return e.id;
}

// ---- aristas (padre -> nodo) y podas (segmento hacia fuera): dos vértices por instancia
struct SalidaLinea { @builtin(position) p: vec4f, @location(0) c: vec4f };

@vertex fn vsArista(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> SalidaLinea {
  var o: SalidaLinea;
  let pa = padre[i];
  if (pa < 0 || oculto(i)) { o.p = FUERA; return o; }
  o.p = u.vp * vec4f(select(punto(i), punto(u32(pa)), v == 0u), 1.0);
  o.c = vec4f(atenuar(vec3f(0.165, 0.196, 0.259), i), 0.5 * u.fundido);
  return o;
}

@vertex fn vsPoda(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> SalidaLinea {
  var o: SalidaLinea;
  let n = poda[i];
  if (n <= 0.0 || oculto(i)) { o.p = FUERA; return o; }
  let a = punto(i);
  var d = vec3f(a.x, 0.0, a.z);
  let h = length(d);
  d = select(vec3f(0.0), d / max(h, 1e-6), h > 1e-6);
  d.y = -0.6;
  let b = a + normalize(d) * (1.0 + log2(n));
  o.p = u.vp * vec4f(select(a, b, v == 1u), 1.0);
  o.c = vec4f(atenuar(vec3f(0.478, 0.518, 0.600), i), 0.45 * u.fundido);
  return o;
}

@fragment fn fsLinea(e: SalidaLinea) -> @location(0) vec4f { return e.c; }
`;

  window.Shaders = { WGSL };
})();
