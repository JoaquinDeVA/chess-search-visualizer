# Demo: el árbol de búsqueda del motor de ajedrez

Reproduce en 3D una búsqueda real del motor. Cada nodo es una posición que el motor ha
mirado; las ramas que ha descartado (podas) se ven como cortes. La reproducción arranca sola
y se detiene al llegar al final.

La posición es la de la «partida de la Ópera» (Morphy contra el duque de Brunswick y el conde
Isouard, París 1858), justo antes de 10.Cxb5, el sacrificio de Morphy:
`rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10`. Es un medio juego con 43
jugadas legales: ni el motor de hoy llega más allá de profundidad 9 en 5 s, así que queda margen
para versiones futuras. Como es medio juego, las tablas de finales no cubren ningún nodo (la fila
violeta sale a 0).

## Cómo abrirlo

Las fuentes (Public Sans y Roboto Slab, licencia OFL) van en `visor/fuentes`, para que se vea igual
en un ordenador que no las tenga instaladas.

Doble clic en `Demo ajedrez.html` (en la carpeta padre, `02-Jornada_Bienvenida`).
Redirige al visor (`visor/index.html?vista=curso`).

Si no se abre desde el explorador de archivos, copia el enlace `file://` que aparece
en ese fichero y pégalo en Chrome o Firefox.

## Controles

Barra inferior: botón ▶/❚❚, un deslizador de tiempo con una marca numerada al comienzo de cada
iteración (en la comparada, las de la vista izquierda van encima de la barra, en azul, y las de la
derecha debajo, en naranja, como el borde de su panel) y, a su derecha, «Ver hasta la jugada», que
oculta los nodos más profundos. Debajo, dos líneas de teclas: arriba la reproducción y abajo cómo
explorar el árbol. Cada fila del panel lleva el color con que el árbol pinta esos nodos.

Arranca en pausa, con la vista del curso y la cámara libre (arrastrar para girar, rueda para acercar). Cambiar de vista vuelve al
principio, en pausa. La línea «Sin podas habría mirado…» solo aparece al final.

En las vistas sueltas el reloj de cada grabación ocupa toda la reproducción; en la comparada las
dos comparten reloj, para que se vea cuál acaba antes.

| Tecla / ratón | Acción |
|---|---|
| Espacio | pausa / sigue |
| R | vuelve al principio |
| 1 | red del curso |
| 2 | modelo nuevo (búsqueda en Python, 22 oct.) |
| 3 | motor en Rust (25 oct.) |
| 4 | motor en Rust de hoy (4 nov.) |
| 5 | vista comparada (en la cabecera se eligen las dos) |
| clic en un nodo | acerca la cámara a su subárbol y atenúa el resto |
| Esc | suelta el nodo y vuelve a la vista general |
| ↓ / ↑ | sigue la línea elegida jugada a jugada |
| ← / → | ±1 s de reproducción |
| Mayús + ← / → | comienzo de la iteración anterior / siguiente |
| C | cámara automática, sí o no |
| L | muestra u oculta la línea elegida (se enciende sola al final) |
| F | pantalla completa |

Vistas por URL:

- `?vista=curso` (por defecto), `?vista=nuevo`, `?vista=rust`, `?vista=ampliado` o `?vista=comparar`
- `&t=final` para abrir directamente en el estado final
- `&dur=17.4` para cambiar la duración de la reproducción (en segundos; 17,4 por defecto)

## Cifras de las grabaciones

**Red del curso** (`cnn_resnet`, como el bot de diciembre: sin quiescencia, sin libro ni tablas):
profundidad 2 completa y la 3 interrumpida por el reloj; 508 posiciones en 8,5 s (le daban 5 s; el
motor siempre intenta completar la siguiente profundidad). Juega `Cxb5`. Parecido a Stockfish 0,37;
acierta la mejor jugada el 20 %; 24 ms por posición.

**Modelo nuevo** (`linear_pst_terms` del 22 oct., búsqueda en Python con quiescencia, libro y tablas):
profundidad 4; 29.887 posiciones en 4,2 s. Juega `O-O-O`: no ve el sacrificio. Parecido 0,65;
acierto 20 %; 0,11 ms por posición.

**Motor en Rust (25 oct.)** (núcleo en Rust, técnicas por defecto: null move, PVS, ventanas de
aspiración, historia y jugada de la tabla): profundidad 9; 677.056 posiciones grabadas en 2,2 s y
720.787 en la búsqueda completa (2,35 s: no empieza la profundidad 10 porque prevé que no cabe).
Juega `Cxb5`. 3,3 µs por posición, búsqueda incluida.

**Motor en Rust de hoy (4 nov.)** (núcleo 2,6 veces más rápido, SEE y modelo reentrenado):
profundidad 9; 935.218 posiciones grabadas en 1,4 s y 1.565.505 en la búsqueda completa (2,3 s).
Juega `Cxb5` y su línea sigue la partida (10…cxb5 11.Axb5+). Parecido 0,64; acierto 20 %; 1,5 µs por
posición.

En las dos de Rust la línea elegida se ve en el árbol hasta la jugada 5: el resto lo saca de la
tabla de transposición, sin volver a abrir esos nodos. «Sin podas habría mirado» va precedido de
«unos»: se cuenta exacto hasta 5 plies y se extrapola el resto.

## Volver a grabar

Cada vista se graba con la versión del motor de su fecha, sacada del historial de
`/path/to/chess-ai-engine` con `git archive` (sin tocar ese repositorio). Los
grabadores usan la versión que diga `MOTOR_SRC`. Todo desde `demo-ajedrez/grabar`:

```
PY=/path/to/chess-ai-engine/.venv/bin/python
MOTOR=/path/to/chess-ai-engine
FEN="rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10"
```

Red del curso y modelo nuevo (búsqueda en Python, motor del 22 oct., commit `8b49014`; los pesos de
la red del curso ya no están en el repositorio y se sacan de `67a9e05^`):

```
mkdir -p /tmp/motor-22oct && git -C $MOTOR archive 8b49014 | tar -x -C /tmp/motor-22oct
git -C $MOTOR show 67a9e05^:src/chess_engine/models/artifacts/cnn_resnet.keras > /tmp/motor-22oct/src/chess_engine/models/artifacts/cnn_resnet.keras
MOTOR_SRC=/tmp/motor-22oct/src $PY grabar.py --modelo linear_pst_terms --nombre nuevo --etiqueta "Modelo nuevo" --fen "$FEN" --presupuesto 5 --salida ../datos/nuevo.js
MOTOR_SRC=/tmp/motor-22oct/src $PY grabar.py --modelo cnn_resnet --nombre curso --etiqueta "Red del curso (diciembre)" --fen "$FEN" --presupuesto 5 --quiescencia 0 --sin-extras --salida ../datos/curso.js
```

Motor en Rust del 25 oct. (commit `7872011`). Hace falta su núcleo real, para medir el tiempo, y
`motor-trazado/`, una copia suya con el registro añadido (`rust/src/search/trazado.rs` y unas
llamadas en `search/mod.rs` y `py.rs`; con el registro apagado busca igual que el original):

```
mkdir -p /tmp/motor-25oct && git -C $MOTOR archive 7872011 | tar -x -C /tmp/motor-25oct
(cd /tmp/motor-25oct/rust && cargo build --release --features python && cp target/release/lib_core.so ../src/chess_engine/_core.abi3.so)
(cd ../motor-trazado/rust && cargo build --release --features python && cp target/release/lib_core.so ../_core.abi3.so)
MOTOR_SRC=/tmp/motor-25oct/src $PY grabar_rust.py --nombre rust --etiqueta "Motor en Rust (25 oct.)" --fen "$FEN" --presupuesto 5 --nodos 2000000 --salida ../datos/rust.js
```

Motor de hoy. El motor ya no tiene búsqueda en Python: `motor-trazado-hoy/` es una copia del núcleo
con el registro añadido y un binario `trazar` que busca como `go movetime`:

```
(cd ../motor-trazado-hoy/rust && cargo build --release --bin trazar)
$PY grabar_rust_hoy.py --nombre ampliado --etiqueta "Motor en Rust (4 nov.)" --fen "$FEN" --nodos 3000000 --salida ../datos/ampliado.js
```

Con millones de nodos, las grabaciones de Rust van en binario (columnas seguidas, gzip y base64)
y sin FEN: el visor rehace el tablero aplicando las jugadas desde la raíz.

El tiempo de búsqueda cambia entre ejecuciones, porque el motor estima si la siguiente profundidad
cabe en el presupuesto, y depende de la carga del ordenador: hay que grabar con él libre.

## Vídeo de respaldo

Con la grabadora de pantalla de GNOME: **Ctrl+Mayús+Alt+R** para empezar y parar.
Los vídeos se guardan en `~/Vídeos/Screencasts`. La duración máxima se cambia en
Ajustes del sistema.

## Si la pantalla sale en blanco

- Abre el enlace con Chrome o Firefox.
- Comprueba que existen los cuatro ficheros de `datos/` (`curso.js`, `nuevo.js`, `rust.js`, `ampliado.js`).
- Si faltan, el visor muestra en el centro un aviso: «No encuentro las grabaciones:
  ejecuta grabar/grabar.py». En ese caso, vuelve a grabar (ver arriba).
- Si después de volver a grabar se ve la grabación anterior, recarga sin caché (Ctrl+Mayús+R).

## Pruebas

```
cd grabar && MOTOR_SRC=/tmp/motor-22oct/src $PY -m pytest -q
cd visor && node --test pruebas/*.test.js
```

Las pruebas de `grabar/` necesitan el motor del 22 oct. (ver arriba): el de hoy ya no tiene la búsqueda
en Python.
