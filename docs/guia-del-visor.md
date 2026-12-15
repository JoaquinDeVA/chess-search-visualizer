# Guía del visor

Qué se ve, cómo se maneja y qué significa cada color. La portada está en el [README](../README.md).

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

## Cómo abrirlo

Sirve la carpeta raíz del repositorio y abre el visor:

```
python3 -m http.server
# http://localhost:8000/visor/index.html
```

Por `file://` también funciona (`visor/index.html?vista=curso`), pero Chrome no deja crear Workers y la
preparación de las grabaciones se hace en el hilo principal: la página tarda más en responder. Con el
servidor carga con Worker. Las fuentes (Public Sans, OFL; Roboto Slab, Apache 2.0) van en `visor/fuentes`, con sus licencias.

## Pruebas

```
npm test
```

## Controles

Las cinco vistas sueltas son **Red del curso**, **Python**, **Rust 2.0**, **Rust 3.3** y **Rust (17 nov.)**;
la sexta, **Comparar**, pone dos a la vez (al abrirla, las dos últimas versiones) (en la cabecera se eligen cuáles). Son los mismos nombres
en la cabecera, el selector, el panel y la ayuda.

Procedencia (se cita el commit del motor, no el tag: varias versiones no tienen tag; `visor/app/catalogo.js` es la fuente de estos nombres y de las técnicas que muestra cada panel):

| Vista | Versión | Commit |
|---|---|---|
| Red del curso, Python | v1.1.0 | `98f6809` |
| Rust 2.0 | v2.0.0 | `68a0528` |
| Rust 3.3 | sin tag | `5c00b83` |
| Rust (17 nov.) | sin tag | `77bb4d7` |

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
