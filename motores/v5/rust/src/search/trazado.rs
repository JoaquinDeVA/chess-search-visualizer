//! Registro del árbol de búsqueda para la demo (añadido a esta copia del núcleo; no está en el motor).
//!
//! Como el de `motor-trazado`, pero compacto para millones de nodos: la jugada va como un número
//! (origen, destino y promoción) y no se guarda el FEN; en su lugar se apunta si la posición ya la
//! cubren las tablas de finales. Solo vale con un hilo.

use std::cell::RefCell;
use std::io::Write;
use std::path::Path;
use std::time::Instant;

use shakmaty::{Chess, Move, Position, Role};

pub const NORMAL: u8 = 0;
pub const QUIESCENCIA: u8 = 1;
pub const TABLA: u8 = 2;
pub const TERMINAL: u8 = 3;
pub const NULA: u8 = 4;
/// LMR: una jugada tardía que se quedó con la búsqueda más corta (no hizo falta repetirla)
pub const REDUCIDA: u8 = 5;
/// RFP: el valor estático ya quedaba tan lejos de la ventana que se tomó como valor del nodo
pub const RFP: u8 = 6;
/// IIR: sin jugada de la tabla, el nodo se buscó un ply menos
pub const IIR: u8 = 7;

/// Piezas que cubren las tablas de finales (sin enroques), como en `grabar_rust.py`.
const PIEZAS_TABLAS: u32 = 5;

#[derive(Default)]
pub struct Registro {
    pub activo: bool,
    pub limite: usize,
    pub padre: Vec<i32>,
    /// origen + 64 · destino + 4096 · promoción (0 ninguna, 1 caballo … 4 dama); 0 en la raíz y
    /// en el turno pasado
    pub jugada: Vec<u16>,
    pub ply: Vec<u8>,
    pub iter: Vec<u8>,
    pub tipo: Vec<u8>,
    /// NaN si no se evaluó
    pub eval: Vec<f32>,
    pub t: Vec<f32>,
    pub legales: Vec<u8>,
    pub abiertos: Vec<u8>,
    /// jugadas que la futility saltó en el nodo (sin nodo hijo; cuentan también en `legales - abiertos`)
    pub futiles: Vec<u8>,
    pub final_: Vec<u8>,
    /// (profundidad, primero, último, interrumpida)
    pub iteraciones: Vec<(i32, usize, usize, bool)>,
    actual: i32,
    profundidad: i32,
    quiescencia: u32,
    inicio: Option<Instant>,
}

thread_local! {
    pub static REGISTRO: RefCell<Registro> = RefCell::new(Registro::default());
}

fn con<R>(f: impl FnOnce(&mut Registro) -> R) -> Option<R> {
    REGISTRO.with(|r| {
        let mut r = r.borrow_mut();
        if r.activo {
            Some(f(&mut r))
        } else {
            None
        }
    })
}

fn codigo(m: &Move) -> u16 {
    let desde = m.from().map_or(0, |s| s as u16);
    let hasta = m.to() as u16;
    let promocion = match m.promotion() {
        Some(Role::Knight) => 1,
        Some(Role::Bishop) => 2,
        Some(Role::Rook) => 3,
        Some(Role::Queen) => 4,
        _ => 0,
    };
    // el enroque va como el rey dos columnas (como en UCI), no como rey a torre
    let hasta = match m {
        Move::Castle { king, rook } => {
            let columna = if rook > king { 6 } else { 2 };
            (*king as u16 & !7) | columna
        }
        _ => hasta,
    };
    desde + 64 * hasta + 4096 * promocion
}

fn en_tablas(pos: &Chess) -> u8 {
    let piezas = pos.board().occupied().count() as u32;
    let sin_enroques = pos.castles().castling_rights().is_empty();
    u8::from(piezas <= PIEZAS_TABLAS && sin_enroques)
}

impl Registro {
    fn crear(&mut self, padre: i32, jugada: u16, ply: u8, pos: &Chess, tipo: u8) -> i32 {
        let t = self.inicio.map_or(0.0, |i| i.elapsed().as_secs_f32());
        self.padre.push(padre);
        self.jugada.push(jugada);
        self.ply.push(ply);
        self.iter.push(self.profundidad as u8);
        self.tipo.push(tipo);
        self.eval.push(f32::NAN);
        self.t.push(t);
        self.legales.push(0);
        self.abiertos.push(0);
        self.futiles.push(0);
        self.final_.push(en_tablas(pos));
        self.padre.len() as i32 - 1
    }

    fn recortar(&mut self, n: usize) {
        self.padre.truncate(n);
        self.jugada.truncate(n);
        self.ply.truncate(n);
        self.iter.truncate(n);
        self.tipo.truncate(n);
        self.eval.truncate(n);
        self.t.truncate(n);
        self.legales.truncate(n);
        self.abiertos.truncate(n);
        self.futiles.truncate(n);
        self.final_.truncate(n);
    }

    /// Escribe cada columna en `carpeta/<columna>.bin` (little endian), los `n` primeros nodos.
    pub fn guardar(&self, carpeta: &Path, n: usize) -> std::io::Result<()> {
        fn columna<T: Copy, const B: usize>(
            carpeta: &Path,
            nombre: &str,
            v: &[T],
            bytes: impl Fn(T) -> [u8; B],
        ) -> std::io::Result<()> {
            let mut f = std::io::BufWriter::new(std::fs::File::create(carpeta.join(nombre))?);
            for &x in v {
                f.write_all(&bytes(x))?;
            }
            f.flush()
        }
        std::fs::create_dir_all(carpeta)?;
        columna(carpeta, "padre.bin", &self.padre[..n], i32::to_le_bytes)?;
        columna(carpeta, "jugada.bin", &self.jugada[..n], u16::to_le_bytes)?;
        columna(carpeta, "ply.bin", &self.ply[..n], |x| [x])?;
        columna(carpeta, "iter.bin", &self.iter[..n], |x| [x])?;
        columna(carpeta, "tipo.bin", &self.tipo[..n], |x| [x])?;
        columna(carpeta, "eval.bin", &self.eval[..n], f32::to_le_bytes)?;
        columna(carpeta, "t.bin", &self.t[..n], f32::to_le_bytes)?;
        columna(carpeta, "legales.bin", &self.legales[..n], |x| [x])?;
        columna(carpeta, "abiertos.bin", &self.abiertos[..n], |x| [x])?;
        columna(carpeta, "futiles.bin", &self.futiles[..n], |x| [x])?;
        columna(carpeta, "final.bin", &self.final_[..n], |x| [x])
    }
}

/// Empieza a registrar (borra lo anterior); la búsqueda se corta al llegar a `limite` nodos.
pub fn empezar(limite: usize) {
    REGISTRO.with(|r| {
        *r.borrow_mut() = Registro {
            activo: true,
            limite,
            actual: -1,
            inicio: Some(Instant::now()),
            ..Registro::default()
        }
    });
}

/// Deja de registrar y devuelve lo registrado.
pub fn terminar() -> Registro {
    REGISTRO.with(|r| {
        let mut r = std::mem::take(&mut *r.borrow_mut());
        r.activo = false;
        r
    })
}

/// Raíz de una búsqueda de `profundidad` plies. Con ventana de aspiración la misma profundidad se
/// busca varias veces: se queda solo el último intento.
pub fn abrir_iteracion(profundidad: i32, pos: &Chess) {
    con(|r| {
        if let Some(&(p, primero, _, _)) = r.iteraciones.last() {
            if p == profundidad {
                r.iteraciones.pop();
                r.recortar(primero);
            }
        }
        r.profundidad = profundidad;
        let primero = r.padre.len();
        r.actual = r.crear(-1, 0, 0, pos, NORMAL);
        r.iteraciones.push((profundidad, primero, primero, false));
    });
}

pub fn cerrar_iteracion(interrumpida: bool) {
    con(|r| {
        let ultimo = r.padre.len() - 1;
        if let Some(it) = r.iteraciones.last_mut() {
            it.2 = ultimo;
            it.3 = interrumpida;
        }
    });
}

/// La búsqueda juega `jugada` (`None` para pasar el turno) y pasa al hijo, que está en `pos`.
pub fn entrar(jugada: Option<&Move>, pos: &Chess) {
    con(|r| {
        let padre = r.actual;
        let p = padre as usize;
        r.abiertos[p] = r.abiertos[p].saturating_add(1);
        let ply = r.ply[p] + 1;
        let tipo = if jugada.is_none() {
            NULA
        } else if r.quiescencia > 0 {
            QUIESCENCIA
        } else {
            NORMAL
        };
        r.actual = r.crear(padre, jugada.map_or(0, codigo), ply, pos, tipo);
    });
}

pub fn salir() {
    con(|r| r.actual = r.padre[r.actual as usize]);
}

pub fn evaluado(valor: f64) {
    con(|r| {
        let i = r.actual as usize;
        r.eval[i] = valor as f32;
    });
}

pub fn marcar(tipo: u8) {
    con(|r| {
        let i = r.actual as usize;
        r.tipo[i] = tipo;
    });
}

/// Como [`marcar`], pero solo si el nodo sigue siendo normal (no pisa tabla, final ni RFP).
pub fn marcar_si_normal(tipo: u8) {
    con(|r| {
        let i = r.actual as usize;
        if r.tipo[i] == NORMAL {
            r.tipo[i] = tipo;
        }
    });
}

pub fn legales(n: usize) {
    con(|r| {
        let i = r.actual as usize;
        r.legales[i] = n.min(255) as u8;
    });
}

/// Futility: el nodo actual salta una jugada tranquila sin buscarla.
pub fn futil() {
    con(|r| {
        let i = r.actual as usize;
        r.futiles[i] = r.futiles[i].saturating_add(1);
    });
}

pub fn entrar_quiescencia() {
    con(|r| r.quiescencia += 1);
}

pub fn salir_quiescencia() {
    con(|r| r.quiescencia -= 1);
}

/// Si ya se llegó al límite de nodos: la búsqueda se corta como si se acabara el tiempo.
pub fn lleno() -> bool {
    con(|r| r.padre.len() >= r.limite).unwrap_or(false)
}
