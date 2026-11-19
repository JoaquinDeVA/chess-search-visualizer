//! Registro del árbol de búsqueda para la demo (añadido a esta copia del núcleo; no está en el motor).
//!
//! Mientras está activo, cada posición que la búsqueda pisa se apunta con su padre, la jugada, el
//! ply, la iteración, el tipo, la evaluación, el instante, las jugadas que tenía y las que abrió, y
//! su FEN: las columnas de la tabla «nodos» del contrato del visor. Solo vale con un hilo.

use std::cell::RefCell;
use std::time::Instant;

pub const NORMAL: u8 = 0;
pub const QUIESCENCIA: u8 = 1;
pub const TABLA: u8 = 2;
pub const TERMINAL: u8 = 3;
pub const NULA: u8 = 4;

#[derive(Default)]
pub struct Registro {
    pub activo: bool,
    pub limite: usize,
    pub padre: Vec<i64>,
    pub jugada: Vec<String>,
    pub ply: Vec<i32>,
    pub iter: Vec<i32>,
    pub tipo: Vec<u8>,
    pub eval: Vec<Option<f64>>,
    pub t: Vec<f64>,
    pub legales: Vec<u32>,
    pub abiertos: Vec<u32>,
    pub fen: Vec<String>,
    /// (profundidad, primero, último, interrumpida)
    pub iteraciones: Vec<(i32, usize, usize, bool)>,
    actual: i64,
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

impl Registro {
    fn crear(&mut self, padre: i64, jugada: String, ply: i32, fen: String, tipo: u8) -> i64 {
        let t = self.inicio.map_or(0.0, |i| i.elapsed().as_secs_f64());
        self.padre.push(padre);
        self.jugada.push(jugada);
        self.ply.push(ply);
        self.iter.push(self.profundidad);
        self.tipo.push(tipo);
        self.eval.push(None);
        self.t.push(t);
        self.legales.push(0);
        self.abiertos.push(0);
        self.fen.push(fen);
        self.padre.len() as i64 - 1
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
        self.fen.truncate(n);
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
pub fn abrir_iteracion(profundidad: i32, fen: String) {
    con(|r| {
        if let Some(&(p, primero, _, _)) = r.iteraciones.last() {
            if p == profundidad {
                r.iteraciones.pop();
                r.recortar(primero);
            }
        }
        r.profundidad = profundidad;
        let primero = r.padre.len();
        r.actual = r.crear(-1, String::new(), 0, fen, NORMAL);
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

/// La búsqueda juega `jugada` (vacía para pasar el turno) y pasa al hijo.
pub fn entrar(jugada: String, fen: String, nula: bool) {
    con(|r| {
        let padre = r.actual;
        r.abiertos[padre as usize] += 1;
        let ply = r.ply[padre as usize] + 1;
        let tipo = if nula {
            NULA
        } else if r.quiescencia > 0 {
            QUIESCENCIA
        } else {
            NORMAL
        };
        r.actual = r.crear(padre, jugada, ply, fen, tipo);
    });
}

pub fn salir() {
    con(|r| r.actual = r.padre[r.actual as usize]);
}

pub fn evaluado(valor: f64) {
    con(|r| {
        let i = r.actual as usize;
        r.eval[i] = Some(valor);
    });
}

pub fn marcar(tipo: u8) {
    con(|r| {
        let i = r.actual as usize;
        r.tipo[i] = tipo;
    });
}

pub fn legales(n: usize) {
    con(|r| {
        let i = r.actual as usize;
        r.legales[i] = n as u32;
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
