# Demo: el árbol de búsqueda del motor de ajedrez

Reproduce en 3D una búsqueda real del motor sobre una posición de la partida
`datos/partida-real.pgn`. Cada nodo es una posición que el motor ha mirado; las
ramas que ha descartado (podas) se ven como cortes. La reproducción arranca sola
y se detiene al llegar al final.

La posición grabada es la que hay **antes de la jugada 30 de blancas** (`Rxg7`).
No se usa la jugada 38: allí el modelo nuevo encuentra `Nc6#` (mate en una) y
para en 0,3 s, así que no se ve la escala de la búsqueda.

## Cómo abrirlo

Doble clic en `Demo ajedrez.html` (en la carpeta padre, `02-Jornada_Bienvenida`).
Redirige al visor (`visor/index.html?vista=curso`).

Si no se abre desde el explorador de archivos, copia el enlace `file://` que aparece
en ese fichero y pégalo en Chrome o Firefox.

## Controles

Barra inferior: botón ▶/❚❚ y un deslizador de tiempo. Para repetir, arrastra el
deslizador al principio y pulsa ▶, o pulsa R. Arranca en pausa, con la vista del curso y la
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

**Modelo nuevo** (`linear_material`, solo material, profundidad 5):

- 58.418 posiciones visitadas (52.206 evaluadas), 3.959 de quiescencia
- 133.170 ramas podadas; 279 de la tabla de transposiciones
- sin podas habría mirado 107.785.139 posiciones
- tiempo: 3,1 s; juega `Rxg7`
- parecido a Stockfish (Spearman) 0,48; acierta la mejor jugada el 19 %; 0,02 ms por posición

**Red del curso** (`cnn_resnet`, profundidad 1):

- 172 posiciones, 111 de quiescencia, 110 podadas
- tiempo: 4,3 s; juega `Qg8+`
- parecido a Stockfish 0,37; acierta la mejor jugada el 20 %; 24 ms por posición

## Volver a grabar

Desde `demo-ajedrez/grabar`, con el entorno virtual del motor:

```
/path/to/chess-ai-engine/.venv/bin/python grabar.py --modelo linear_material --nombre nuevo --etiqueta "Modelo nuevo (solo material)" --pgn ../datos/partida-real.pgn --jugada 30 --color blancas --presupuesto 3 --salida ../datos/nuevo.js

/path/to/chess-ai-engine/.venv/bin/python grabar.py --modelo cnn_resnet --nombre curso --etiqueta "Red del curso (diciembre)" --pgn ../datos/partida-real.pgn --jugada 30 --color blancas --presupuesto 3 --salida ../datos/curso.js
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
