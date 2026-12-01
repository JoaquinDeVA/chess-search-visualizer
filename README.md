# Chess Search Visualizer

Visor 3D que reproduce, nodo a nodo, una búsqueda alfa-beta real de un motor de ajedrez propio y
compara cómo ha mejorado de versión en versión. Cada nodo es una posición que el motor ha mirado;
las ramas descartadas (podas) se ven como cortes y la jugada elegida, como una arista gruesa.

Es la parte de divulgación del proyecto [ChessAIEngine](https://github.com/JoaquinDeVA/chess-ai-engine):
aquí no se juega ni se entrena, solo se enseña cómo piensa el motor.

## Qué enseña

- **Cinco versiones del motor** buscando la misma posición con el mismo presupuesto: red del curso,
  Python, Rust 2.0, Rust 3.3 y Rust (17 nov.), más una vista **Comparar** que pone dos a la vez.
- **Cuánto se ahorra podando**: cada grabación dice cuántas posiciones habría mirado sin descartar nada.
- **Las técnicas del motor**, cada una con su color y su forma: tabla de transposición, quiescencia,
  poda por reverse futility, reducciones tardías (LMR), pasar el turno, tablas de finales.
- **Árboles de millones de nodos** con fotogramas fluidos: WebGPU en bruto, esqueleto por peso del subárbol y
  render bajo demanda.

La posición es la de la «partida de la Ópera» (Morphy contra el duque de Brunswick y el conde
Isouard, París 1858), justo antes de 10.Cxb5, el sacrificio de Morphy:
`rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10`. Es un medio juego con 43
jugadas legales: Rust (17 nov.) llega a profundidad 16 en 3 s, así que aún queda margen para versiones
futuras. Al ser medio juego, las tablas de finales no cubren ningún nodo (la fila rosa, «Finales de una
base de datos», sale a 0).

## Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| `visor/` | La aplicación web (JS sin dependencias ni build). `modelo/` datos y estado, `render/` WebGPU, `camara/`, `interfaz/`, `medidas/` y `app/` que lo junta; `pruebas/` con los tests de Node |
| `datos/` | Las cinco grabaciones (`curso.js`, `python.js`, `rust.js`, `ampliado.js`, `v4.js`) y la partida de origen |
| `grabar/` | Scripts que generan las grabaciones con el motor de cada fecha |
| `motores/` | Copias del núcleo Rust de cada versión (`v1`, `v2.5`, `v4`, `v5`) con el registro de nodos añadido; solo el código, sin `target/` |

## Requisitos

- Un navegador con **WebGPU** (Chrome o Edge recientes); sin WebGPU el visor muestra un aviso.
- Para las pruebas: Node.js (`node --test`).
- Para volver a grabar: Python, Rust (`cargo`) y el repositorio del motor (ver «Volver a grabar»).

## Cómo abrirlo

Sirve la carpeta raíz del repositorio y abre el visor:

```
python3 -m http.server
# http://localhost:8000/visor/index.html
```

Por `file://` también funciona (`visor/index.html?vista=curso`), pero Chrome no deja crear Workers y la
preparación de las grabaciones se hace en el hilo principal: la página tarda más en responder. Con el
servidor carga con Worker. Las fuentes (Public Sans y Roboto Slab, licencia OFL) van en `visor/fuentes`.

## Pruebas rápidas

```
cd visor && node --test pruebas/*.test.js
```

## Controles

Las cinco vistas sueltas son **Red del curso**, **Python**, **Rust 2.0**, **Rust 3.3** y **Rust (17 nov.)**;
la sexta, **Comparar**, pone dos a la vez (al abrirla, las dos últimas versiones) (en la cabecera se eligen cuáles). Son los mismos nombres
en la cabecera, el selector, el panel y la ayuda.

Procedencia (se cita el commit del motor, no el tag: los tags v3.x apuntan todos a `63cace7`; `visor/app/catalogo.js` es la fuente de estos nombres y de las técnicas que muestra cada panel):

| Vista | Versión | Commit |
|---|---|---|
| Red del curso, Python | v1.1.0 | `8b49014` |
| Rust 2.0 | v2.0.0 | `7872011` |
| Rust 3.3 | sin tag | `57a23aa` |
| Rust (17 nov.) | sin tag | `968e47d` |

Las pruebas de pasar el turno de las grabaciones de Rust salen de menos en el panel: cuando el hijo acierta en la tabla de transposición, el nodo se pinta como tabla (577 en Rust 2.0, 1.124 en Rust 3.3, 3.714 en Rust (17 nov.)).

Barra inferior: botón ▶/❚❚, un deslizador de tiempo con una marca numerada cada vez que el motor
empieza a mirar una jugada más allá (en Comparar, las de la vista izquierda van encima de la
barra, en azul, y las de la derecha debajo, en naranja, como el borde de su panel), «Ver hasta la
jugada», que oculta los nodos más profundos, y el botón **? Ayuda**. Cada fila del panel lleva el
color con que el árbol pinta esos nodos.

La ayuda está cerrada al empezar. Se abre con el botón o con **H** y se cierra con H, Esc o un
clic fuera. Tiene cuatro grupos: reproducción, vistas, explorar el árbol y colores del árbol. Si
está abierta, Esc la cierra; si no, Esc suelta el nodo enfocado.

Arranca en pausa, con Red del curso y la cámara libre (arrastrar para girar, rueda para acercar).
Cambiar de vista vuelve al principio, en pausa. La línea «Sin descartar nada habría mirado…» solo
aparece al final.

Con millones de nodos el árbol entero sería una mancha de color, así que se dibuja un **esqueleto**: cada nodo
lleva un peso (2·log₂ del tamaño de su subárbol, 6 bits en `meta`, calculado en `Arbol.pesos`) y el shader oculta
los de peso menor que un umbral (`Arbol.umbralPeso`: el menor que deja ≈ 20 000 nodos; la línea elegida nunca se
oculta). Al acercar la cámara el umbral baja y aparecen las ramas pequeñas; al enfocar una jugada se recalcula
solo con su subárbol. La cámara solo choca contra el esqueleto, así que se puede llegar a las primeras jugadas.

Al terminar la reproducción, a la derecha aparece la **lista de jugadas** de la rama enfocada: migas desde la
raíz y las jugadas siguientes ordenadas por posiciones miradas (★ la de la línea elegida). Pulsar una enfoca esa
rama sin apuntar en 3D; **Retroceso** sube un nivel.

Bajo el tablero, una tarjeta dice qué es el nodo enfocado o el que está bajo el cursor: la jugada, de qué
tipo es, a cuántas jugadas queda de la posición de partida, su valoración (de 0 a 1, la del bando que
busca), cuántas jugadas descartó y si está en la línea elegida. La valoración de `datos/v4.js` sale del
motor en centipeones y `grabar_rust_nucleo.py` la pasa a 0..1 (`1 / (1 + e^(−cp / 173,72))`), como las
demás grabaciones.

En las vistas sueltas el reloj de cada grabación ocupa toda la reproducción; en Comparar las
dos comparten reloj, para que se vea cuál acaba antes.

| Tecla / ratón | Acción |
|---|---|
| Espacio | pausa / sigue |
| R | vuelve al principio |
| ← / → | un segundo atrás / adelante |
| Mayús + ← / → | salta a la marca anterior / siguiente de la barra |
| 1 | Red del curso |
| 2 | Python |
| 3 | Rust 2.0 |
| 4 | Rust 3.3 |
| 5 | Rust (17 nov.) |
| 6 | Comparar |
| F | pantalla completa |
| clic en un nodo | acerca la cámara a sus ramas y atenúa el resto |
| arrastrar / mayús + arrastrar o botón derecho / rueda | gira / desplaza / acerca hacia el cursor |
| Inicio o 0 | reencuadra el árbol |
| Esc | cierra la ayuda; si está cerrada, vuelve a todo el árbol |
| ↓ / ↑ | recorre la línea elegida paso a paso |
| Retroceso | sube una jugada desde el nodo enfocado |
| C | cámara automática, sí o no |
| L | muestra u oculta la línea elegida (se enciende sola al final) |
| H | abre o cierra la ayuda |

Colores del árbol (los mismos en el panel y en la ayuda; el eje azul-naranja se distingue con
daltonismo):

| Color y forma | Qué es |
|---|---|
| azul `#4D97FF` → gris `#B8BDC9` → naranja `#F28C38`, disco | cómo ve la posición: mejor para blancas, igualada, mejor para negras |
| gris azulado `#6A7690` | posición que abre para mirar más allá (sin valoración propia) |
| magenta `#D048C0` | capturas revisadas a fondo (quiescencia) |
| anillo cian oscuro `#2A8C99` | ya vista por otro camino (tabla de transposición) |
| rombo amarillo `#F5D547` | prueba de pasar el turno |
| rombo violeta `#8F6BFF` | valorada de un vistazo (RFP: iba tan bien o tan mal que no miró sus jugadas; solo Rust (17 nov.)) |
| verde `#6FD08C` | mirada menos a fondo (LMR: jugada tardía buscada más corta y no hizo falta repetirla; IIR: sin jugada guardada en la tabla, un ply menos; solo Rust (17 nov.)) |
| coral `#E5484D` | final resuelto con una base de datos |
| cuadrado blanco hueso `#D8D2BF` | fin de partida (mate o tablas) |
| triángulo invertido gris `#7A8499` | jugada descartada |
| triángulo invertido lavanda `#C4B5FC` | jugada saltada sin mirar (futility; solo Rust (17 nov.)) |
| arista blanca gruesa | la línea elegida: la jugada que juega y lo que espera después |

Vistas por URL:

- `?vista=curso` (por defecto), `?vista=python`, `?vista=rust`, `?vista=ampliado` (Rust 3.3), `?vista=v4` o `?vista=comparar`
- `&t=final` para abrir directamente en el estado final
- `&dur=17.4` para cambiar la duración de la reproducción (en segundos; 17,4 por defecto)

## Arquitectura del visor

Capas que dependen en este orden, nunca al revés: `modelo/datos.js`, `modelo/layout.js`, `modelo/reloj.js`, `modelo/descripcion.js` (decodifican y validan las grabaciones, disponen el árbol, reparten el tiempo, describen un nodo; `modelo/arbol.js` es la fachada que los junta) y `modelo/empaquetado.js` → `modelo/estado.js` (vista, iteración, foco, suscripciones; sin DOM ni GPU) → `camara/colision.js`, `camara/camara.js`, `render/paleta.js`, `render/shaders.wgsl.js`, `render/render.js` (WebGPU en bruto; el único que toca la GPU) → `camara/trayecto.js`, `modelo/esqueleto.js`, `modelo/foco.js` (funciones puras de vuelo, esqueleto y foco) → `app/escena.js` (une lienzo, render, cámara y estado de una grabación) → `interfaz/formato.js`, `interfaz/tablero.js`, `interfaz/panel.js`, `interfaz/teclado.js`, `interfaz/barra.js`, `interfaz/ayuda.js`, `medidas/bench.js`, `app/comparar.js`, `index.html` (UI: panel, barra, ayuda, teclas, medidas). `app/catalogo.js` y `app/carga.js` van antes de todo. Scripts clásicos, sin módulos ni three.js; `app/preparador.js` (Worker) carga `datos`, `layout`, `reloj`, `descripcion` y `arbol` con `importScripts`. Sin WebGPU el visor muestra un aviso legible. `visor/render.html` + `medidas/banco.js` es el banco de medida del render y carga solo hasta `render/render.js` (sin escena ni UI).

## Render bajo demanda y recorte (visor WebGPU)
`app/comparar.js` (y el banco `visor/medidas/banco.js`) solo dibuja cuando cambia algo (cámara, iteración, foco o fundido); en reposo no pide fotogramas y el HUD pone «en reposo». `camara.corte()` recorta en el shader lo que queda detrás del objetivo al acercarse (grosor proporcional a `dist/dist0`). Las podas y la línea elegida se dibujan desde listas ordenadas de los nodos afectados (`render/render.js`, `subir`), no sobre los 1,14 M. Medido en Chrome con `prueba.gpu(10)`: la espera por fotograma es ≈ 28 ms con el pase vacío y el dibujo suma ≈ 10 ms (aristas 6, nodos 4,5); el recorte ahorra 0–3 ms, no más.

## Rendimiento medido (v4, 1,14 M nodos)

Comando: servir `demo/` con `python3 -m http.server` (en `demo/`), abrir `http://localhost:8000/visor/render.html` en Chrome y ejecutar
en la consola `await window.prueba.medir(8)`. Cambia de iteración cada 120 ms y de foco cada 200 ms. Resultado (portátil con GPU AMD,
fase 3 del plan): 60,0 fps (el límite del monitor), 479 fotogramas, 0 por encima de 20 ms. Sin esperar al refresco, `await window.prueba.gpu(20)`
dio ≈ 13 ms de GPU por fotograma tras el recorte y las listas de podas (≈ 22 ms antes; medida de una fase anterior, no repetida: la vigente es la del visor completo, abajo). Preparación en CPU ≈ 400 ms.
Visor completo (`index.html?vista=v4&t=final`, lienzo 1921×909, 17 nov.): en la consola, `await window.visor.medirGpu(40, true)` dibuja 40 veces la última iteración (1,14 M nodos) cambiando de foco y esperando a la GPU → 10,7 ms por fotograma (techo ≈ 93 fps); `await window.visor.medirGpu(40)`, recorriendo además las 14 iteraciones → 3,8 ms de media. Es tiempo de GPU, no fps de pantalla: el Chrome de la sesión daba ≈ 1 fps de rAF, así que los fps con rAF siguen sin medirse en el visor completo.

## Fotogramas, carga y zoom (visor, 18 nov.)

Medido en Chrome real, ventana delante, 60 Hz, 1756×809, **Comparar** (Rust 3.3 + Rust (17 nov.), última iteración, ≈ 453 k + 505 k nodos). Comando: `index.html?vista=comparar&t=final`, y en la consola `await window.visor.medirFotogramas({rotar:false})` (o `{rotar:true}`, arrastre de 8 px por fotograma) → % de fotogramas ≤ 17,5 ms a zoom ×3, ×1, ×0,3 y ×0,1 (cada fotograma lleva además un paso de rueda); `window.visor.medirCarga()` para la carga y `await window.visor.medirGpu(30, true)` para el tiempo de GPU de una vista. Con la ventana detrás, Chrome frena `requestAnimationFrame` y las cifras no valen.

| | antes | ahora |
|---|---|---|
| Fotogramas ≤ 17,5 ms, sin rotar (×3 / ×1 / ×0,3 / ×0,1) | 83 / 68 / 100 / 100 % | 100 / 100 / 99 / 100 % |
| Fotogramas ≤ 17,5 ms, rotando (×3 / ×1) | 84 / 63 % | 100 / 100 % |
| GPU, una vista, peor caso (`medirGpu(30, true)`) | 6,35 ms | 6,6 ms (el muestreo baja los fotogramas perdidos, no el coste de GPU puro) |
| Primer pintado (FCP) en Comparar | 1228 ms | 1076 ms |

Qué cambió y por qué:
- **Carga bajo demanda** (`app/carga.js`, `app/preparador.js`): solo se descargan las grabaciones de la vista inicial, cada una en un Worker que descomprime, dispone los nodos y los empaqueta; el hilo principal ya no se bloquea. Sin Worker (por ejemplo abriendo por `file://`) el visor hace lo mismo en el hilo principal. Al cambiar de vista se piden las que falten.
- **Muestreo de lo tenue** (`render/shaders.wgsl.js`, `muestrear`): los nodos y aristas que se ven con menos de un 30 % de opacidad se dibujan con una probabilidad proporcional y la opacidad compensada; el coste era sobredibujado y mezcla, no vértices.
- **Zoom que no atraviesa el árbol** (`camara/colision.js`, usado por `acercarA` de `camara/camara.js`): la cámara se frena a 0,3 de un nodo (1,1 veces el radio en los discos mayores: raíz, ply 1; rejilla hash de los nodos de la iteración mostrada; 0,3 ms por paso de rueda). Girar y desplazar no frenan.
- **Nodos pegados a la cámara** (`render/shaders.wgsl.js`, `cercania`): nodos y aristas a menos de 0,9 de profundidad se desvanecen y por debajo de 0,3 no se dibujan, para que de cerca no tapen la escena.
- **Recorrido automático** (tecla C, `app/escena.js`, `recorrido`): recalibrado para el árbol en conos (encuadres a 1,5 del radio y tramo final a 25–70 unidades).
- **Un cono por hijo** (`modelo/arbol.js`, `disponer`): cada rama abre su propio cono (semiapertura 2,6 rad en la raíz, mínimo 0,6) y los hijos se reparten por su casquete; el árbol ya no es un cono único, parece una masa redondeada. Distancia mediana al vecino más cercano en v4: 0,0012 → 0,87 (un nodo mide 0,18 de radio).
- **Radio por vecino** (`modelo/arbol.js`, `radiosVecino`; `render/shaders.wgsl.js`, `radio`): ningún nodo se dibuja con un radio mayor que 0,45 × la distancia a su vecino más cercano. Se calcula en el Worker tras el primer pintado.
- Pruebas: `cd visor && node --test pruebas/*.test.js`.

## Paleta y formas del visor WebGPU

Fondo gris carbón `#17181B`. Valoración en el eje azul (`#4D97FF`, ventaja blancas) – gris (`#B8BDC9`, igualdad) –
naranja (`#F28C38`, ventaja negras). Los tipos de nodo no caen en ese eje: quiescencia magenta `#D048C0`, tabla de
transposición cian oscuro `#2A8C99`, terminal blanco hueso `#D8D2BF` (cuadrado), movimiento nulo amarillo `#F5D547` y RFP
violeta `#8F6BFF` (rombos), reducidas verde `#6FD08C`, finales de tablas coral `#E5484D`. Tabla de transposición: anillo.
Los bordes de los nodos se suavizan 1 px en el shader (cobertura por distancia al borde) y los tamaños en píxeles (mínimo, máximo, triángulos, línea) se multiplican por `devicePixelRatio` (tope 2). Con dpr 2 el lienzo tiene 4 veces los píxeles: medido 20 ms de GPU por fotograma frente a 12 ms con dpr 1 (mismo equipo y carga, 17 nov.). La línea elegida lleva aristas blancas gruesas con un contorno oscuro que las separa de los nodos; cada poda, un triángulo invertido gris pizarra y, si la saltó la
futility, lavanda (`#C4B5FC`). El registro lleva la columna `futiles` (jugadas saltadas por futility en cada nodo, la
cuenta de `podas` las incluye salvo en los nodos que la búsqueda repite: cada hijo se busca hasta 3 veces —reducida, ventana nula y ventana completa— sobre el mismo nodo del registro, y `abiertos` y `futiles` suman las visitas mientras `legales` no; en 387 de los 1,14 M nodos de v4 (`datos/v4.js`, comparando columna a columna) resulta `futiles` > `legales` − `abiertos`). Definido en `visor/render/paleta.js` y `visor/render/shaders.wgsl.js`.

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

**Rust 3.3** (motor del 4 nov., commit `57a23aa`; en esta posición mira 2,2 veces más posiciones por segundo que Rust 2.0 (678.000 frente a 307.000), SEE y modelo reentrenado):
profundidad 9; 935.218 posiciones grabadas en 1,4 s y 1.565.505 en la búsqueda completa (2,3 s).
Juega `Cxb5` y su línea sigue la partida (10…cxb5 11.Axb5+). Parecido 0,64; acierto 20 %; 1,5 µs por
posición.

**Rust (17 nov.)** (motor de HEAD, commit `968e47d`: red `net_pst_threats_w64_both` con acumulador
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

Cada vista se graba con la versión del motor de su fecha, sacada del historial de
el repositorio del motor (`chess-ai-engine`) con `git archive` (sin tocar ese repositorio). Los
grabadores usan la versión que diga `MOTOR_SRC`. Todo desde `demo/grabar`:

```
MOTOR=/ruta/a/chess-ai-engine   # clon del repositorio del motor
PY=$MOTOR/.venv/bin/python
FEN="rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10"
```

Red del curso y Python (búsqueda en Python, motor del 22 oct., commit `8b49014`; los pesos de
la red del curso ya no están en el repositorio y se sacan de `67a9e05^`):

```
mkdir -p /tmp/motor-22oct && git -C $MOTOR archive 8b49014 | tar -x -C /tmp/motor-22oct
git -C $MOTOR show 67a9e05^:src/chess_engine/models/artifacts/cnn_resnet.keras > /tmp/motor-22oct/src/chess_engine/models/artifacts/cnn_resnet.keras
MOTOR_SRC=/tmp/motor-22oct/src $PY grabar.py --modelo linear_pst_terms --nombre python --etiqueta "Python" --fen "$FEN" --presupuesto 5 --salida ../datos/python.js
MOTOR_SRC=/tmp/motor-22oct/src $PY grabar.py --modelo cnn_resnet --nombre curso --etiqueta "Red del curso" --fen "$FEN" --presupuesto 5 --quiescencia 0 --sin-extras --salida ../datos/curso.js
```

Rust 2.0, motor del 25 oct. (commit `7872011`). Hace falta su núcleo real, para medir el tiempo, y
`motores/v1/`, una copia suya con el registro añadido (`rust/src/search/trazado.rs` y unas
llamadas en `search/mod.rs` y `py.rs`; con el registro apagado busca igual que el original):

```
mkdir -p /tmp/motor-25oct && git -C $MOTOR archive 7872011 | tar -x -C /tmp/motor-25oct
(cd /tmp/motor-25oct/rust && cargo build --release --features python && cp target/release/lib_core.so ../src/chess_engine/_core.abi3.so)
(cd ../motores/v1/rust && cargo build --release --features python && cp target/release/lib_core.so ../_core.abi3.so)
MOTOR_SRC=/tmp/motor-25oct/src $PY grabar_rust.py --nombre rust --etiqueta "Rust v1" --fen "$FEN" --presupuesto 5 --nodos 2000000 --salida ../datos/rust.js
```

Rust 3.3 (commit `57a23aa`) y Rust (17 nov.) (commit `968e47d`). El motor ya no tiene búsqueda en
Python: `motores/v2.5/` y `motores/v5/` son copias del núcleo de esos commits con el
registro añadido (`rust/src/search/trazado.rs`, unas llamadas en `search/node.rs` y el binario
`rust/src/bin/trazar.rs`, que busca como `go movetime`). La de v4 lleva el `.cargo/config.toml` del
motor (`target-cpu=x86-64-v3`), como el motor de esa fecha:

```
(cd ../motores/v2.5/rust && cargo build --release --bin trazar)
$PY grabar_rust_nucleo.py --motor ../motores/v2.5 --modelo linear_pst_terms --ficha 57a23aa:src/chess_lab/models/cards/linear_pst_terms.json --nombre ampliado --etiqueta "Rust v2.5" --fen "$FEN" --nodos 3000000 --salida ../datos/ampliado.js
(cd ../motores/v5/rust && cargo build --release --bin trazar)
$PY grabar_rust_nucleo.py --motor ../motores/v5 --modelo net_pst_threats_w64_both --ficha '968e47d:src/chess_lab/models/store/cards/net_pst_threats_w64_both@e30.json' --nombre v4 --etiqueta "Rust v4" --fen "$FEN" --nodos 3000000 --salida ../datos/v4.js
```

La jugada siguiente del modo vídeo (`datos/opera11.js`, tras 10.Cxb5 cxb5; juega 11.Axb5+), con el mismo motor y la misma red:

```
$PY grabar_rust_nucleo.py --motor ../motores/v5 --modelo net_pst_threats_w64_both --ficha '968e47d:src/chess_lab/models/store/cards/net_pst_threats_w64_both@e30.json' --nombre opera11 --etiqueta "Rust v4 (jugada 11)" --fen "rn2kb1r/p3qppp/5n2/1p2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R w KQkq - 0 11" --nodos 3000000 --salida ../datos/opera11.js
```

Para una versión nueva: `git archive <commit> rust` en `motores/vN/`, copiar `trazado.rs` y
`trazar.rs` de la anterior, poner las llamadas en `node.rs`, grabar en `datos/vN.js` y añadir la
vista en `visor/index.html` y `visor/app/comparar.js`.

Con millones de nodos, las grabaciones de Rust van en binario (columnas seguidas, gzip y base64)
y sin FEN: el visor rehace el tablero aplicando las jugadas desde la raíz.

El tiempo de búsqueda cambia entre ejecuciones, porque el motor estima si la siguiente profundidad
cabe en el presupuesto, y depende de la carga del ordenador: hay que grabar con él libre.

## Vídeo de respaldo

Con la grabadora de pantalla de GNOME: **Ctrl+Mayús+Alt+R** para empezar y parar.
Los vídeos se guardan en `~/Vídeos/Screencasts`. La duración máxima se cambia en
Ajustes del sistema.

## Modo vídeo

`visor/video.html` reproduce en bucle un guion de 19 s (`visor/app/guion.js`): el árbol de
10.Cxb5 (`v4`) con la jugada elegida en flecha antes de hacerla, la respuesta 10…cxb5, el árbol de
11.Axb5+ (`opera11`) y un resumen con
posiciones, profundidad, tiempo y ramas descartadas. Es un cuadrado 1:1, lo más grande que cabe
en la ventana.

1. Con el servidor de «Cómo abrirlo», abre `http://localhost:8000/visor/video.html` en Chrome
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

- Abre el enlace con Chrome o Firefox.
- Comprueba que existen los cinco ficheros de `datos/` (`curso.js`, `python.js`, `rust.js`, `ampliado.js`, `v4.js`).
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
