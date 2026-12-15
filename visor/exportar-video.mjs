// Exporta el modo vídeo fotograma a fotograma (sin grabar la pantalla): fija window.tVideo, espera dos frames y captura.
// Uso: Chrome sin ventana con --remote-debugging-port=<puerto> y WebGPU, servidor estático en la raíz del repositorio (puerto 8000), y
//   node visor/exportar-video.mjs <puerto> <dir> <fps> <duracion>; luego ffmpeg (ver docs/grabaciones.md, «Modo vídeo»).
const [puerto, dir, fps, dur] = process.argv.slice(2).map((x, i) => i ? (i === 1 ? x : Number(x)) : x);
const fs = await import('node:fs');
const lista = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
const ws = new WebSocket(lista.find(p => p.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pend = new Map(); const errores = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(JSON.stringify(m.params.args));
});
const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalua = expr => cmd('Runtime.evaluate', { expression: expr, awaitPromise: true });
await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1080, deviceScaleFactor: 1, mobile: false });
await cmd('Page.navigate', { url: 'http://localhost:8000/visor/video.html' });
await new Promise(r => setTimeout(r, 15000));
const dosFrames = 'new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))';
const n = Math.round(fps * dur);
for (let i = 0; i < n; i++) {
  await evalua(`window.tVideo = ${i / fps}; ${dosFrames}`);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${dir}/f${String(i).padStart(5, '0')}.png`, Buffer.from(s.result.data, 'base64'));
}
console.log('fotogramas:', n, 'errores:', errores.length ? errores : 0);
ws.close();
