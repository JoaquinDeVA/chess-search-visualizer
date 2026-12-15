# Las grabaciones

Los ficheros de `datos/` son grabaciones congeladas: una búsqueda real de cada versión del motor, volcada nodo a nodo. El visor solo las lee.

## Cifras de las grabaciones

**Red del curso** (`cnn_resnet`, como el bot de diciembre: sin quiescencia, sin libro ni tablas):
mira 2 jugadas por delante y la 3.ª queda a medias por el reloj; 508 posiciones en 8,5 s (le daban 5 s; el
motor siempre intenta completar la siguiente profundidad). Juega `Cxb5`. Parecido a Stockfish 0,37;
acierta la mejor jugada el 20 %; 24 ms por posición.

**Python** (`linear_pst_terms`, motor del 22 oct., búsqueda en Python con quiescencia, libro y tablas):
profundidad 4; 29.887 posiciones en 4,2 s. Juega `O-O-O`: no ve el sacrificio. Parecido 0,65;
acierto 20 %; 0,11 ms por posición.

**Rust 2.0** (motor del 25 oct., núcleo en Rust, técnicas por defecto: null move, PVS, ventanas de
aspiración, historia y jugada de la tabla): profundidad 9; 677.056 posiciones grabadas en 2,2 s y
720.787 en la búsqueda completa (2,35 s: no empieza la profundidad 10 porque prevé que no cabe).
Juega `Cxb5`. 3,3 µs por posición, búsqueda incluida.

**Rust 3.3** (motor del 4 nov., commit `5c00b83`; en esta posición mira 2,2 veces más posiciones por segundo que Rust 2.0 (678.000 frente a 307.000), SEE y modelo reentrenado):
profundidad 9; 935.218 posiciones grabadas en 1,4 s y 1.565.505 en la búsqueda completa (2,3 s).
Juega `Cxb5` y su línea sigue la partida (10…cxb5 11.Axb5+). Parecido 0,64; acierto 20 %; 1,5 µs por
posición.

**Rust (17 nov.)** (motor de HEAD, commit `77bb4d7`: red `net_pst_threats_w64_both` con acumulador
incremental, LMR, RFP, IIR y quiescencia ordenada por ganancia; tabla de transposición por posición):
grabado con `grabar_rust_nucleo.py` sobre `motores/v5/` (copia de HEAD con el registro añadido).
Profundidad 14; 1.141.349 posiciones grabadas en 0,95 s y, sin registro, 3.890.511 nodos en 3,24 s
hasta la profundidad 16 (unos 1,2 millones de nodos por segundo). Juega `Cxb5` y su línea es
`c3b5 e7b4 b3b4 f8b4 c2c3 c6b5 c4b5 e8e7 c3b4 a7a6 g5f6 g7f6 b5a4 a6a5`. La comparación de velocidad
con Rust 3.3 de esta sección es la medida con el motor anterior: no se ha vuelto a medir.
Parecido 0,75; acierto 25 %; 0,8 µs por posición (`datos/v4.js`, `meta.precision`). El árbol grabado llega a la
profundidad 14 y la búsqueda completa sin registro, a la 16.

En las de Rust la línea elegida se ve en el árbol hasta la jugada 5 (Rust 2.0 y v2.5, de 9) o la 10 (Rust (17 nov.), de 14); en las otras dos, entera. El resto lo saca de la
tabla de transposición, sin volver a abrir esos nodos (comprobado con `Datos.preparar(...).esLinea`). «Sin descartar nada habría mirado» va
aproximado («unos 197 billones de posiciones»; a partir de mil millones la cifra va en palabras):
se cuenta exacto hasta 5 plies y se extrapola el resto.

## Volver a grabar

Cada vista se graba con la versión del motor de su fecha, sacada del historial del
repositorio del motor ([`chess-ai-engine`](https://github.com/JoaquinDeVA/chess-ai-engine)) con
`git archive` (sin tocar ese repositorio). Los grabadores leen dos variables de entorno: `MOTOR_SRC`
(la carpeta `src/` de la versión extraída) y, para `grabar_rust_nucleo.py`, `MOTOR_REPO` (el clon del
motor, de donde saca la ficha del modelo con `git show`). Hace falta Python con `python-chess` y
`numpy`, y `cargo`. Todo desde `grabar/`:

```
export MOTOR=/ruta/a/chess-ai-engine   # clon del repositorio del motor
export MOTOR_REPO=$MOTOR
PY=python3
FEN="rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10"
```

Python (búsqueda en Python, motor del 22 oct., commit `98f6809`). La **red del curso**
(`curso.js`) usaba los pesos `cnn_resnet.keras` de una práctica de la asignatura, que no se
publican: esa grabación se conserva tal cual y no se puede regenerar.

```
mkdir -p /tmp/motor-22oct && git -C $MOTOR archive 98f6809 | tar -x -C /tmp/motor-22oct
MOTOR_SRC=/tmp/motor-22oct/src $PY grabar.py --modelo linear_pst_terms --nombre python --etiqueta "Python" --fen "$FEN" --presupuesto 5 --salida ../datos/python.js
```

Rust 2.0, motor del 25 oct. (commit `68a0528`). Hace falta su núcleo real, para medir el tiempo, y
`motores/v1/`, una copia suya con el registro añadido (`rust/src/search/trazado.rs` y unas
llamadas en `search/mod.rs` y `py.rs`; con el registro apagado busca igual que el original):

```
mkdir -p /tmp/motor-25oct && git -C $MOTOR archive 68a0528 | tar -x -C /tmp/motor-25oct
(cd /tmp/motor-25oct/rust && cargo build --release --features python && cp target/release/lib_core.so ../src/chess_engine/_core.abi3.so)
(cd ../motores/v1/rust && cargo build --release --features python && cp target/release/lib_core.so ../_core.abi3.so)
MOTOR_SRC=/tmp/motor-25oct/src $PY grabar_rust.py --nombre rust --etiqueta "Rust v1" --fen "$FEN" --presupuesto 5 --nodos 2000000 --salida ../datos/rust.js
```

Rust 3.3 (commit `5c00b83`) y Rust (17 nov.) (commit `77bb4d7`). El motor ya no tiene búsqueda en
Python: `motores/v2.5/` y `motores/v5/` son copias del núcleo de esos commits con el
registro añadido (`rust/src/search/trazado.rs`, unas llamadas en `search/node.rs` y el binario
`rust/src/bin/trazar.rs`, que busca como `go movetime`). La de v4 lleva el `.cargo/config.toml` del
motor (`target-cpu=x86-64-v3`), como el motor de esa fecha:

```
(cd ../motores/v2.5/rust && cargo build --release --bin trazar)
$PY grabar_rust_nucleo.py --motor ../motores/v2.5 --modelo linear_pst_terms --ficha 5c00b83:src/chess_lab/models/cards/linear_pst_terms.json --nombre ampliado --etiqueta "Rust v2.5" --fen "$FEN" --nodos 3000000 --salida ../datos/ampliado.js
(cd ../motores/v5/rust && cargo build --release --bin trazar)
$PY grabar_rust_nucleo.py --motor ../motores/v5 --modelo net_pst_threats_w64_both --ficha '77bb4d7:src/chess_lab/models/store/cards/net_pst_threats_w64_both@e30.json' --nombre v4 --etiqueta "Rust v4" --fen "$FEN" --nodos 3000000 --salida ../datos/v4.js
```

La jugada siguiente del modo vídeo (`datos/opera11.js`, tras 10.Cxb5 cxb5; juega 11.Axb5+), con el mismo motor y la misma red:

```
$PY grabar_rust_nucleo.py --motor ../motores/v5 --modelo net_pst_threats_w64_both --ficha '77bb4d7:src/chess_lab/models/store/cards/net_pst_threats_w64_both@e30.json' --nombre opera11 --etiqueta "Rust v4 (jugada 11)" --fen "rn2kb1r/p3qppp/5n2/1p2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R w KQkq - 0 11" --nodos 3000000 --salida ../datos/opera11.js
```

Para una versión nueva: `git archive <commit> rust` en `motores/vN/`, copiar `trazado.rs` y
`trazar.rs` de la anterior, poner las llamadas en `node.rs`, grabar en `datos/vN.js` y añadir la
vista en `visor/index.html` y `visor/app/comparar.js`.

Con millones de nodos, las grabaciones de Rust van en binario (columnas seguidas, gzip y base64)
y sin FEN: el visor rehace el tablero aplicando las jugadas desde la raíz.

El tiempo de búsqueda cambia entre ejecuciones, porque el motor estima si la siguiente profundidad
cabe en el presupuesto, y depende de la carga del ordenador: hay que grabar con él libre.

## Modo vídeo

`visor/video.html` reproduce en bucle un guion de 19 s (`visor/app/guion.js`): el árbol de
10.Cxb5 (`v4`) con la jugada elegida en flecha antes de hacerla, la respuesta 10…cxb5, el árbol de
11.Axb5+ (`opera11`) y un resumen con
posiciones, profundidad, tiempo y ramas descartadas. Es un cuadrado 1:1, lo más grande que cabe
en la ventana.

1. Con el servidor del README («Quick start»), abre `http://localhost:8000/visor/video.html` en Chrome
   y pon la ventana a pantalla completa (F11): el cuadrado queda centrado y ocupa toda la altura.
2. `?t=<segundos>` congela la página en ese instante, por ejemplo `video.html?t=17` para el
   resumen.
3. Para el MP4, mejor exportarlo fotograma a fotograma que grabar la pantalla (la grabadora de
   Cinnamon graba el escritorio entero): Chrome sin ventana con WebGPU, `visor/exportar-video.mjs`
   (un PNG por fotograma, 1080×1080) y ffmpeg. A 60 fps son 1140 fotogramas y unos minutos:

```bash
google-chrome --headless=new --user-data-dir=/tmp/chrome-video --remote-debugging-port=9334 --enable-unsafe-webgpu --enable-features=Vulkan --use-angle=vulkan --ignore-gpu-blocklist about:blank &
mkdir -p /tmp/fotogramas && node visor/exportar-video.mjs 9334 /tmp/fotogramas 60 19
ffmpeg -framerate 60 -i /tmp/fotogramas/f%05d.png -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart video.mp4
```

## Si la pantalla sale en blanco

- Usa Chrome o Edge recientes (hace falta WebGPU).
- Comprueba que existen los ficheros de `datos/` (`curso.js`, `python.js`, `rust.js`, `ampliado.js`, `v4.js` y `opera11.js` para el modo vídeo).
- Si faltan, el visor muestra en el centro un aviso: «No encuentro las grabaciones».
  Comprueba que sirves la raíz del repositorio y no `visor/`.
- Si después de volver a grabar se ve la grabación anterior, recarga sin caché (Ctrl+Mayús+R).

## Pruebas de los grabadores

```
cd grabar && MOTOR_SRC=/tmp/motor-22oct/src python3 -m pytest -q
```

Las pruebas de `grabar_comun` y `grabar_rust_nucleo` no necesitan el motor; las de `grabar.py` y
`trazador.py` sí (el de hoy ya no tiene la búsqueda en Python) y se omiten si no está `MOTOR_SRC`.
