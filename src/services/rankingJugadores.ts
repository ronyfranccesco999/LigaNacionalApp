export interface JugadorEstadisticaRanking {
  id: number;
  jugadorId: number;
  equipoId: number;
  nombre: string;
  goles: number;
  asistencias: number;
  generadores: number;
  porterias_cero: number;
  minutos_jugados: number;
  tarjetas_amarillas: number;
  tarjetas_rojas: number;
}

export const CATEGORIAS_TOP_JUGADORES = [
  {
    id: 'maximo_goleador',
    titulo: 'MÁXIMO GOLEADOR',
    unidad: 'GOLES',
  },
  { id: 'asistencias', titulo: 'ASISTENCIAS', unidad: 'ASISTENCIAS' },
  { id: 'generadores', titulo: 'GENERADORES', unidad: 'G+A' },
  {
    id: 'porterias_cero',
    titulo: 'PORTERÍAS A CERO',
    unidad: 'VALLAS INVICTAS',
  },
  {
    id: 'minutos_jugados',
    titulo: 'MINUTOS JUGADOS',
    unidad: 'MINUTOS JUGADOS',
  },
] as const;

export type CategoriaTopJugadorId =
  (typeof CATEGORIAS_TOP_JUGADORES)[number]['id'];

export type ColumnaOrdenJugador =
  | 'goles'
  | 'asistencias'
  | 'generadores'
  | 'porterias_cero'
  | 'minutos_jugados'
  | 'tarjetas_amarillas'
  | 'tarjetas_rojas';

export const obtenerColumnaMetricaJugador = (
  categoriaId: string,
): ColumnaOrdenJugador => {
  switch (categoriaId) {
    case 'asistencias':
    case 'generadores':
    case 'porterias_cero':
    case 'minutos_jugados':
    case 'tarjetas_amarillas':
    case 'tarjetas_rojas':
      return categoriaId;
    default:
      return 'goles';
  }
};

export const ordenarJugadoresPorCategoria = <
  T extends JugadorEstadisticaRanking,
>(
  jugadores: T[],
  categoriaId: string,
): T[] => {
  const columna = obtenerColumnaMetricaJugador(categoriaId);
  return [...jugadores].sort(
    (a, b) =>
      b[columna] - a[columna] ||
      a.nombre.localeCompare(b.nombre, 'es') ||
      a.jugadorId - b.jugadorId ||
      a.id - b.id,
  );
};

export const obtenerPuestosCompetitivos = <T,>(
  elementos: T[],
  obtenerValor: (elemento: T) => number,
): number[] => {
  let valorAnterior: number | undefined;
  let puestoActual = 0;

  return elementos.map((elemento, index) => {
    const valor = obtenerValor(elemento);
    if (index === 0 || valor !== valorAnterior) {
      puestoActual = index + 1;
    }
    valorAnterior = valor;
    return puestoActual;
  });
};

export const obtenerTopDiezJugadoresPorCategoria = <
  T extends JugadorEstadisticaRanking,
>(
  jugadores: T[],
  categoriaId: CategoriaTopJugadorId,
) => {
  const columna = obtenerColumnaMetricaJugador(categoriaId);
  const ordenados = ordenarJugadoresPorCategoria(jugadores, categoriaId);
  const puestos = obtenerPuestosCompetitivos(
    ordenados,
    (jugador) => jugador[columna],
  );
  const lideresEmpatados = ordenados.length
    ? ordenados.filter((jugador) => jugador[columna] === ordenados[0][columna])
        .length
    : 0;

  return ordenados
    .slice(0, Math.max(10, lideresEmpatados))
    .map((jugador, index) => ({
      jugador,
      puesto: puestos[index],
      valor: jugador[columna],
    }));
};
