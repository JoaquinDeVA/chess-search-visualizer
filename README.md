# Demo: el árbol de búsqueda del motor de ajedrez

Reproduce en 3D una búsqueda real del motor. Cada nodo es una posición que el motor ha
mirado; las ramas que ha descartado (podas) se ven como cortes. La reproducción arranca sola
y se detiene al llegar al final.

La posición es un final de 7 piezas de una partida real del torneo de 10 min + 5 s del motor
(`net4_pst` contra `linear_pst_terms`, `data/tournament/reference/129_…`, jugada 48 de negras):
`8/P2p2p1/3k4/8/8/7R/K7/3q4 b - - 2 48`. Se eligió para que, al fondo del árbol, algunas
posiciones bajen a 5 piezas: ahí las tablas de finales ya sabrían el resultado y se pintan en
**violeta** (un 4,4 % de los nodos). El motor solo consulta las tablas en la raíz, nunca dentro
del árbol: el violeta marca dónde las tablas ya sabrían la respuesta, no una consulta real.

## Cómo abrirlo

Doble clic en `Demo ajedrez.html` (en la carpeta padre, `02-Jornada_Bienvenida`).
Redirige al visor (`visor/index.html?vista=curso`).

Si no se abre desde el explorador de archivos, copia el enlace `file://` que aparece
en ese fichero y pégalo en Chrome o Firefox.

## Controles

Barra inferior: botón ▶/❚❚ y un deslizador de tiempo. Para repetir, arrastra el
deslizador al principio y pulsa ▶, o pulsa R. Cambiar de vista (1, 2, 3) vuelve al principio, en pausa. Arranca en pausa, con la vista del curso y la
cámara libre (arrastrar para girar, rueda para acercar); C activa el recorrido automático
de cámara y tocar la escena con el ratón lo vuelve a desactivar. La cabecera de la vista comparada
dice «A los dos les daban 5 s». La línea «Sin podas habría mirado…» solo aparece al final.

| Tecla | Acción |
|---|---|
| Espacio | pausa / sigue |
| R | vuelve al principio |
| 1 | vista del curso |
| 2 | vista del modelo nuevo (búsqueda en Python, 22 oct.) |
| 3 | vista del motor en Rust (25 oct.) |
| 4 | vista comparada: por defecto el modelo nuevo frente al motor en Rust; en la cabecera se eligen las dos |
| C | cámara automática, sí o no |
| L | muestra u oculta la línea elegida (se enciende sola al final) |
| F | pantalla completa |
| ← / → | ±1 s de reproducción |

Vistas por URL:

- `?vista=curso` (por defecto), `?vista=nuevo`, `?vista=rust` o `?vista=comparar`
- `&t=final` para abrir directamente en el estado final
- `&dur=17.4` para cambiar la duración de la reproducción (en segundos; 17,4 por defecto)

## Cifras de las grabaciones

**Modelo nuevo** (`linear_pst_terms`, el bot por defecto: quiescencia, libro de aperturas y tablas
de finales; profundidad 5 completa):

- 52.900 posiciones visitadas; 2.312 que ya cubren las tablas de finales (4,4 %)
- tiempo: 4,4 s (le daban 5 s); juega `Qc2+`
- parecido a Stockfish (Spearman) 0,65; acierta la mejor jugada el 20 %; 0,11 ms por posición

**Red del curso** (`cnn_resnet`, como el bot de diciembre: sin quiescencia, sin libro ni tablas;
profundidad 2 completa y la 3 interrumpida por el reloj):

- 461 posiciones
- tiempo: 8,1 s (le daban 5 s; el motor siempre intenta completar la profundidad 3); juega `Qc2+`, la misma jugada
- parecido a Stockfish 0,37; acierta la mejor jugada el 20 %; 24 ms por posición

**Motor en Rust** (`linear_pst_terms` con el núcleo en Rust del 25 de octubre y sus técnicas por defecto:
null move, PVS, ventanas de aspiración, historia y jugada de la tabla):

- grabación cortada al terminar la iteración 9: 176.641 posiciones (la última iteración, la que se dibuja,
  tiene 105.889), en 0,28 s; juega `Qc2+`. Con reloj común, acaba en el primer 8 % de la reproducción
- en amarillo, 2.781 nodos en los que el motor pasa el turno (null move) para ver si puede descartar la rama;
  11.541 ya los cubren las tablas de finales
- con los 5 s enteros: 3.738.669 posiciones y profundidad 13, es decir, 1,6 µs por posición (búsqueda incluida). Es el tiempo que muestra el recuadro de abajo: el de la ficha del modelo (0,11 ms) es de la evaluación en Python, del 21 de octubre. El parecido con Stockfish (0,65) y el acierto (20 %) no cambian, porque el modelo es el mismo
- «Sin podas habría mirado» va precedido de «unos»: se cuenta exacto hasta 5 plies y se extrapola el resto

El núcleo en Rust no registra el árbol. `motor-trazado/` es una copia suya (del motor en el commit
`7872011`) con el registro añadido en `rust/src/search/trazado.rs` y unas llamadas en `search/mod.rs` y
`py.rs`; con el registro apagado busca igual que el original (pasan sus 50 pruebas, incluidas las que
comparan la búsqueda nodo a nodo). Para compilarla: `cd motor-trazado/rust && cargo build --release
--features python && cp target/release/lib_core.so ../_core.abi3.so`.

## Volver a grabar

Desde `demo-ajedrez/grabar`, con el entorno virtual del motor:

```
/path/to/chess-ai-engine/.venv/bin/python grabar.py --modelo linear_pst_terms --nombre nuevo --etiqueta "Modelo nuevo" --fen "8/P2p2p1/3k4/8/8/7R/K7/3q4 b - - 2 48" --presupuesto 5 --salida ../datos/nuevo.js

/path/to/chess-ai-engine/.venv/bin/python grabar.py --modelo cnn_resnet --nombre curso --etiqueta "Red del curso (diciembre)" --fen "8/P2p2p1/3k4/8/8/7R/K7/3q4 b - - 2 48" --presupuesto 5 --quiescencia 0 --sin-extras --salida ../datos/curso.js
```

El tiempo de búsqueda cambia entre ejecuciones, porque el motor estima si la
siguiente profundidad cabe en el presupuesto. Si una nueva grabación sale más
pequeña de lo previsto, repite el comando.

## Vídeo de respaldo

Con la grabadora de pantalla de GNOME: **Ctrl+Mayús+Alt+R** para empezar y parar.
Los vídeos se guardan en `~/Vídeos/Screencasts`. La duración máxima se cambia en
Ajustes del sistema.

## Si la pantalla sale en blanco

- Abre el enlace con Chrome o Firefox.
- Comprueba que existen `datos/nuevo.js` y `datos/curso.js`.
- Si faltan, el visor muestra en el centro un aviso: «No encuentro las grabaciones:
  ejecuta grabar/grabar.py». En ese caso, vuelve a grabar (ver arriba).

## Pruebas

```
cd grabar && /path/to/chess-ai-engine/.venv/bin/python -m pytest -q
cd visor && node --test pruebas/*.test.js
```

Motor en Rust (con `motor-trazado` compilado):

```
/path/to/chess-ai-engine/.venv/bin/python grabar_rust.py --nombre rust --etiqueta "Motor en Rust (25 oct.)" --fen "8/P2p2p1/3k4/8/8/7R/K7/3q4 b - - 2 48" --presupuesto 5 --nodos 176642 --salida ../datos/rust.js
```

`grabar.py` (el de la búsqueda en Python) ya no puede volver a grabar: el motor quitó esa búsqueda el
25 de octubre. Las grabaciones `nuevo.js` y `curso.js` se quedan como estaban.

La cifra «con los 5 s enteros» depende de la carga del ordenador: hay que grabar con él libre (con un
Chrome de pruebas a la vez salió 1,4 M en lugar de 3,7 M).
