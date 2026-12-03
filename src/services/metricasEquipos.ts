interface JornadaPartidoEstadistica {
  numero_jornada: number;
  tipo_fase: string | null;
}

export interface PartidoEstadistica {
  equipo_local_id: number;
  equipo_visitante_id: number;
  goles_local: number | string | null;
  goles_visitante: number | string | null;
  estado: string | null;
  tipo_enfrentamiento: string | null;
  jornadas: JornadaPartidoEstadistica | JornadaPartidoEstadistica[] | null;
}

export interface MetricasEquipoPartidos {
  goles: number;
  goles_encajados: number;
  vallas_invictas: number;
}

export interface ResultadosEquipoPartidos {
  ganados: number;
  empatados: number;
  perdidos: number;
}

const ESTADOS_PARTIDO_DISPUTADO = new Set([
  'EN JUEGO',
  'EN VIVO',
  'LIVE',
  'IN PROGRESS',
  'FINALIZADO',
  'FINALIZADA',
  'FINISHED',
  'FT',
]);

const normalizarEtiquetaPartido = (valor: string | null | undefined) =>
  (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .toUpperCase();

const leerGolesPartido = (valor: number | string | null) => {
  if (valor === null || valor === '') return null;
  const goles = Number(valor);
  return Number.isFinite(goles) ? goles : null;
};

const obtenerJornadaPartido = (
  jornada: PartidoEstadistica['jornadas'],
): JornadaPartidoEstadistica | null =>
  Array.isArray(jornada) ? jornada[0] ?? null : jornada;

export const calcularMetricasEquipos = (
  partidos: PartidoEstadistica[],
): Map<number, MetricasEquipoPartidos> => {
  const metricasPorEquipo = new Map<number, MetricasEquipoPartidos>();
  const obtenerMetricas = (equipoId: number) => {
    let metricas = metricasPorEquipo.get(equipoId);
    if (!metricas) {
      metricas = { goles: 0, goles_encajados: 0, vallas_invictas: 0 };
      metricasPorEquipo.set(equipoId, metricas);
    }
    return metricas;
  };

  partidos.forEach((partido) => {
    const jornada = obtenerJornadaPartido(partido.jornadas);
    const golesLocal = leerGolesPartido(partido.goles_local);
    const golesVisitante = leerGolesPartido(partido.goles_visitante);
    const golesDisputados =
      (golesLocal ?? 0) > 0 || (golesVisitante ?? 0) > 0;
    if (
      !ESTADOS_PARTIDO_DISPUTADO.has(
        normalizarEtiquetaPartido(partido.estado),
      ) &&
      !golesDisputados
    ) {
      return;
    }

    const metricasLocal = obtenerMetricas(partido.equipo_local_id);
    const metricasVisitante = obtenerMetricas(partido.equipo_visitante_id);
    metricasLocal.goles += golesLocal ?? 0;
    metricasLocal.goles_encajados += golesVisitante ?? 0;
    metricasVisitante.goles += golesVisitante ?? 0;
    metricasVisitante.goles_encajados += golesLocal ?? 0;

    const faseNormalizada = normalizarEtiquetaPartido(
      `${jornada?.tipo_fase ?? ''} ${partido.tipo_enfrentamiento ?? ''}`,
    );
    const esPartidoEliminatorio =
      /REPECHAJE|SEMIFINAL|\bFINAL\b/.test(faseNormalizada);
    const esFaseRegular =
      !esPartidoEliminatorio &&
      (faseNormalizada.includes('CLASIFICATORIA') ||
        (!jornada?.tipo_fase &&
          jornada !== null &&
          jornada.numero_jornada >= 1 &&
          jornada.numero_jornada <= 16));
    const esJornada14OlimpiaOlancho =
      esFaseRegular &&
      jornada?.numero_jornada === 14 &&
      [partido.equipo_local_id, partido.equipo_visitante_id].includes(23) &&
      [partido.equipo_local_id, partido.equipo_visitante_id].includes(26);
    const localEsOlimpia = partido.equipo_local_id === 23;
    const visitanteEsOlimpia = partido.equipo_visitante_id === 23;

    if (
      golesVisitante === 0 &&
      !(esJornada14OlimpiaOlancho && localEsOlimpia)
    ) {
      metricasLocal.vallas_invictas += 1;
    }
    if (
      golesLocal === 0 &&
      !(esJornada14OlimpiaOlancho && visitanteEsOlimpia)
    ) {
      metricasVisitante.vallas_invictas += 1;
    }
  });

  return metricasPorEquipo;
};

export const calcularResultadosEquipo = (
  partidos: readonly PartidoEstadistica[],
  equipoId: number,
): ResultadosEquipoPartidos => {
  const resultados: ResultadosEquipoPartidos = {
    ganados: 0,
    empatados: 0,
    perdidos: 0,
  };

  partidos.forEach((partido) => {
    if (
      partido.estado !== 'FINALIZADO' ||
      ![partido.equipo_local_id, partido.equipo_visitante_id].includes(
        equipoId,
      )
    ) {
      return;
    }

    const golesLocal = leerGolesPartido(partido.goles_local);
    const golesVisitante = leerGolesPartido(partido.goles_visitante);
    if (golesLocal === null || golesVisitante === null) return;

    const golesEquipo =
      partido.equipo_local_id === equipoId ? golesLocal : golesVisitante;
    const golesRival =
      partido.equipo_local_id === equipoId ? golesVisitante : golesLocal;

    if (golesEquipo > golesRival) {
      resultados.ganados += 1;
    } else if (golesEquipo < golesRival) {
      resultados.perdidos += 1;
    } else {
      resultados.empatados += 1;
    }
  });

  return resultados;
};
