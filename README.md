# Demo: el árbol de búsqueda del motor de ajedrez

Reproduce en 3D una búsqueda real del motor. Cada nodo es una posición que el motor ha
mirado; las ramas que ha descartado (podas) se ven como cortes. La reproducción arranca sola
y se detiene al llegar al final.

La posición es un final de 7 piezas de una partida real del torneo de 10 min + 5 s del motor
(`net4_pst` contra `linear_pst_terms`, `data/tournament/reference/129_…`, jugada 48 de negras):
`8/P2p2p1/3k4/8/8/7R/K7/3q4 b - - 2 48`. Se eligió para que, al fondo del árbol, algunas
posiciones bajen a 5 piezas: ahí las tablas de finales ya sabrían el resultado y se pintan en
**violeta** (un 4,6 % de los nodos). El motor solo consulta las tablas en la raíz, nunca dentro
del árbol: el violeta marca dónde las tablas ya sabrían la respuesta, no una consulta real.

## Cómo abrirlo

Doble clic en `Demo ajedrez.html` (en la carpeta padre, `02-Jornada_Bienvenida`).
Redirige al visor (`visor/index.html?vista=curso`).

Si no se abre desde el explorador de archivos, copia el enlace `file://` que aparece
en ese fichero y pégalo en Chrome o Firefox.

## Controles

Barra inferior: botón ▶/❚❚ y un deslizador de tiempo. Para repetir, arrastra el
deslizador al principio y pulsa ▶, o pulsa R. Cambiar de vista (1, 2, 3) vuelve a empezar la reproducción. Arranca en pausa, con la vista del curso y la
cámara libre (arrastrar para girar, rueda para acercar); C activa el recorrido automático
de cámara y tocar la escena con el ratón lo vuelve a desactivar. La cabecera de la vista comparada
dice «A los dos les daban 3 s». La línea «Sin podas habría mirado…» solo aparece al final.

| Tecla | Acción |
|---|---|
| Espacio | pausa / sigue |
| R | vuelve al principio |
| 1 | vista del modelo nuevo |
| 2 | vista del curso |
| 3 | vista comparada |
| C | cámara automática, sí o no |
| L | muestra u oculta la línea elegida (se enciende sola al final) |
| F | pantalla completa |
| ← / → | ±1 s de reproducción |

Vistas por URL:

- `?vista=curso` (por defecto), `?vista=nuevo` o `?vista=comparar`
- `&t=final` para abrir directamente en el estado final
- `&dur=20` para cambiar la duración de la reproducción (en segundos)

## Cifras de las grabaciones

**Modelo nuevo** (`linear_pst_terms`, el bot por defecto: quiescencia, libro de aperturas y tablas
de finales; profundidad 4 completa y la 5 interrumpida por el reloj):

- 49.235 posiciones visitadas (43.637 evaluadas), 10.981 de quiescencia
- 75.098 ramas podadas; 600 de la tabla de transposiciones; 2.258 que ya cubren las tablas de finales
- sin podas habría mirado 183.688 posiciones
- tiempo: 4,2 s (le daban 3 s; el motor siempre completa la profundidad 3); juega `Qa4+`
- parecido a Stockfish (Spearman) 0,65; acierta la mejor jugada el 20 %; 0,11 ms por posición

**Red del curso** (`cnn_resnet`, como el bot de diciembre: sin quiescencia, sin libro ni tablas;
profundidad 2):

- 321 posiciones (283 evaluadas), 386 podadas
- tiempo: 5,2 s; juega `Qc2+`
- parecido a Stockfish 0,37; acierta la mejor jugada el 20 %; 24 ms por posición

## Volver a grabar

Desde `demo-ajedrez/grabar`, con el entorno virtual del motor:

```
/path/to/chess-ai-engine/.venv/bin/python grabar.py --modelo linear_pst_terms --nombre nuevo --etiqueta "Modelo nuevo" --fen "8/P2p2p1/3k4/8/8/7R/K7/3q4 b - - 2 48" --presupuesto 3 --salida ../datos/nuevo.js

/path/to/chess-ai-engine/.venv/bin/python grabar.py --modelo cnn_resnet --nombre curso --etiqueta "Red del curso (diciembre)" --fen "8/P2p2p1/3k4/8/8/7R/K7/3q4 b - - 2 48" --presupuesto 3 --quiescencia 0 --sin-extras --salida ../datos/curso.js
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
