# Arquitectura y rendimiento

Notas de diseño y medidas del visor WebGPU (en español, como el resto del código).

## Arquitectura del visor

Capas que dependen en este orden, nunca al revés: `modelo/datos.js`, `modelo/layout.js`, `modelo/reloj.js`, `modelo/descripcion.js` (decodifican y validan las grabaciones, disponen el árbol, reparten el tiempo, describen un nodo; `modelo/arbol.js` es la fachada que los junta) y `modelo/empaquetado.js` → `modelo/estado.js` (vista, iteración, foco, suscripciones; sin DOM ni GPU) → `camara/colision.js`, `camara/camara.js`, `render/paleta.js`, `render/shaders.wgsl.js`, `render/render.js` (WebGPU en bruto; el único que toca la GPU) → `camara/trayecto.js`, `modelo/esqueleto.js`, `modelo/foco.js` (funciones puras de vuelo, esqueleto y foco) → `app/escena.js` (une lienzo, render, cámara y estado de una grabación) → `interfaz/formato.js`, `interfaz/tablero.js`, `interfaz/panel.js`, `interfaz/teclado.js`, `interfaz/barra.js`, `interfaz/ayuda.js`, `medidas/bench.js`, `app/comparar.js`, `index.html` (UI: panel, barra, ayuda, teclas, medidas). `app/catalogo.js` y `app/carga.js` van antes de todo. Scripts clásicos, sin módulos ni three.js; `app/preparador.js` (Worker) carga `datos`, `layout`, `reloj`, `descripcion` y `arbol` con `importScripts`. Sin WebGPU el visor muestra un aviso legible. `visor/render.html` + `medidas/banco.js` es el banco de medida del render y carga solo hasta `render/render.js` (sin escena ni UI).

## Render bajo demanda y recorte (visor WebGPU)
`app/comparar.js` (y el banco `visor/medidas/banco.js`) solo dibuja cuando cambia algo (cámara, iteración, foco o fundido); en reposo no pide fotogramas y el HUD pone «en reposo». `camara.corte()` recorta en el shader lo que queda detrás del objetivo al acercarse (grosor proporcional a `dist/dist0`). Las podas y la línea elegida se dibujan desde listas ordenadas de los nodos afectados (`render/render.js`, `subir`), no sobre los 1,14 M. Medido en Chrome con `prueba.gpu(10)`: la espera por fotograma es ≈ 28 ms con el pase vacío y el dibujo suma ≈ 10 ms (aristas 6, nodos 4,5); el recorte ahorra 0–3 ms, no más.

## Rendimiento medido (v4, 1,14 M nodos)

Comando: servir la raíz del repositorio con `python3 -m http.server`, abrir `http://localhost:8000/visor/render.html` en Chrome y ejecutar
en la consola `await window.prueba.medir(8)`. Cambia de iteración cada 120 ms y de foco cada 200 ms. Resultado (portátil con GPU AMD): 60,0 fps (el límite del monitor), 479 fotogramas, 0 por encima de 20 ms. Sin esperar al refresco, `await window.prueba.gpu(20)`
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
