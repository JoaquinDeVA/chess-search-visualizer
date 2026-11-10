//! Búsqueda trazada para la demo (añadido a esta copia del núcleo; no está en el motor).
//!
//! `trazar <fen> <segundos> <límite de nodos> <carpeta>` busca como `go movetime` del binario UCI
//! (un hilo, 64 MB, las técnicas por defecto), registra el árbol hasta el límite de nodos y escribe
//! las columnas en `<carpeta>/*.bin`. Con límite 0 no registra: es la búsqueda real, para el tiempo
//! y los nodos. Imprime un JSON con la jugada, la línea elegida, las iteraciones y las cifras.

use std::path::Path;
use std::time::Instant;

use _core::board::{uci_string, GameState};
use _core::eval::logistic_model::LinearModel;
use _core::eval::sparse_features::{FeatureSet, Perspective};
use _core::eval::Eval;
use _core::search::tt::DEFAULT_MAX_TT_ENTRIES;
use _core::search::{self, trazado, Control, Memory, Options, Techniques, DEFAULT_TECHNIQUES};

const MODEL_JSON: &str = include_str!("../../models/linear_pst_terms.json");
const HASH_MB: usize = 64;

fn cargar_modelo() -> Eval {
    let v: serde_json::Value = serde_json::from_str(MODEL_JSON).expect("modelo");
    let features = FeatureSet::from_name(v["features"].as_str().unwrap()).unwrap();
    let perspective = match v["perspective"].as_str() {
        Some("white") => Perspective::White,
        _ => Perspective::SideToMove,
    };
    let weights = v["weights"].as_array().unwrap().iter().map(|w| w.as_f64().unwrap()).collect();
    let bias = v["bias"].as_f64().unwrap();
    Eval::Linear(LinearModel::new(features, perspective, weights, bias).unwrap())
}

/// Busca la posición con `segundos` de reloj (o hasta `profundidad`) y memoria nueva.
fn buscar(
    eval: &Eval,
    fen: &str,
    jugadas: &[String],
    segundos: f64,
    profundidad: usize,
) -> (Option<shakmaty::Move>, search::Stats, f64) {
    let mut state = GameState::from_moves(fen, jugadas).expect("posición");
    let mut memory = Memory::with_threads(DEFAULT_MAX_TT_ENTRIES, 1, HASH_MB);
    let options = Options {
        techniques: Techniques::from_names(&DEFAULT_TECHNIQUES).unwrap(),
        ..Options::default()
    };
    let origen = Instant::now();
    let reloj = || origen.elapsed().as_secs_f64();
    let control = Control {
        start: 0.0,
        hard_limit: segundos,
        clock: &reloj,
        stop: None,
        progress: None,
        rotation: 0,
    };
    let (mejor, stats) =
        search::iterative_deepening(&mut state, eval, &mut memory, &options, profundidad, segundos, &control)
            .expect("búsqueda");
    (mejor, stats, reloj())
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let (fen, segundos, limite, carpeta) = (
        args[1].as_str(),
        args[2].parse::<f64>().unwrap(),
        args[3].parse::<usize>().unwrap(),
        Path::new(&args[4]),
    );
    let eval = cargar_modelo();

    if limite > 0 {
        trazado::empezar(limite);
    }
    let (mejor, stats, tiempo) = buscar(&eval, fen, &[], segundos, search::MAX_DEPTH);
    let mut registro = trazado::terminar();
    let mejor = mejor.expect("jugada");

    // el visor dibuja la última iteración: si el límite dejó una a medias, se quita
    let mut n = registro.padre.len();
    if limite > 0 && registro.iteraciones.len() > 1 && registro.iteraciones.last().unwrap().3 {
        n = registro.iteraciones.pop().unwrap().1;
    }
    let profundidad = registro.iteraciones.last().map_or(stats.completed_depth, |it| it.0 as usize);
    if limite > 0 {
        registro.guardar(carpeta, n).expect("escribir columnas");
    }

    // línea elegida: la jugada y, después, lo que el motor jugaría con un ply menos cada vez
    let mut linea = vec![uci_string(&mejor)];
    if limite > 0 {
        for d in (1..profundidad).rev() {
            let (m, _, _) = buscar(&eval, fen, &linea, f64::INFINITY, d);
            match m {
                Some(m) => linea.push(uci_string(&m)),
                None => break,
            }
        }
    }

    let iteraciones: Vec<_> = registro
        .iteraciones
        .iter()
        .map(|&(p, a, b, i)| serde_json::json!({"profundidad": p, "primero": a, "ultimo": b, "interrumpida": i}))
        .collect();
    let salida = serde_json::json!({
        "jugada": uci_string(&mejor),
        "linea": linea,
        "nodos_registrados": n,
        "iteraciones": iteraciones,
        "profundidad": profundidad,
        "nodos": stats.nodes_visited,
        "podas": stats.pruning_count,
        "profundidad_completa": stats.completed_depth,
        "tiempo_s": tiempo,
    });
    println!("{salida}");
}
