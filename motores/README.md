# motores/

Copias del núcleo Rust del motor ([chess-ai-engine](https://github.com/JoaquinDeVA/chess-ai-engine))
en tres momentos de su historia, con un registro de nodos añadido (`rust/src/search/trazado.rs`,
unas llamadas en la búsqueda y el binario `rust/src/bin/trazar.rs`). Con el registro apagado buscan
igual que el original. Solo el código, sin `target/`.

| Carpeta | Motor | Grabaciones que genera |
|---|---|---|
| `v1/` | commit `68a0528` (v2.0.0, 25 oct.) | `datos/rust.js` |
| `v2.5/` | commit `5c00b83` (4 nov.) | `datos/ampliado.js` |
| `v5/` | commit `77bb4d7` (17 nov.) | `datos/v4.js`, `datos/opera11.js` |

Los nombres de las carpetas son los de las copias, no los del motor; la correspondencia con las
vistas del visor está en `visor/app/catalogo.js`. Cómo se compilan y usan: `docs/grabaciones.md`.
No son código de este proyecto: no se editan, se regeneran desde el historial del motor.
