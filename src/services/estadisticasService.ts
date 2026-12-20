import { supabase } from './supabase';
import { obtenerTablaPosicionesFaseRegular } from './tablaPosiciones';

const ESTADOS_FINALIZADOS = new Set([
  'FINALIZADO',
  'FINALIZADA',
  'FINISHED',
  'FT',
]);

const normalizarEtiqueta = (valor: string | null | undefined) =>
  (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toUpperCase();

const leerNumero = (valor: unknown): number => {
  if (valor === null || valor === undefined || valor === '') return 0;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) {
    throw new Error(`Se recibió un valor numérico inválido: ${String(valor)}.`);
  }
  return numero;
};

const leerNumeroOpcional = (valor: unknown): number | null => {
  if (valor === null || valor === undefined || valor === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
};

const leerTexto = (valor: unknown): string | null =>
  typeof valor === 'string' && valor.trim() ? valor.trim() : null;

const leerId = (valor: unknown): number | null => {
  const id = leerNumeroOpcional(valor);
  return id !== null && Number.isInteger(id) ? id : null;
};

const obtenerRelacion = <T,>(relacion: T | T[] | null): T | null =>
  Array.isArray(relacion) ? relacion[0] ?? null : relacion;

const leerLadoPartido = (valor: unknown): 'LOCAL' | 'VISITANTE' | null => {
  const lado = leerTexto(valor)?.toUpperCase();
  return lado === 'LOCAL' || lado === 'VISITANTE' ? lado : null;
};

interface FilaEstadisticaEquipoVista {
  torneo_id: number;
  equipo_id: number;
  equipo: string;
  partidos_jugados: number | string | null;
  remates: number | string | null;
  remates_a_puerta: number | string | null;
  tiros_esquina: number | string | null;
  faltas: number | string | null;
  fueras_de_juego: number | string | null;
  tarjetas_amarillas: number | string | null;
  tarjetas_rojas: number | string | null;
}

interface FilaGoleadorVista {
  jugador_id: number;
  jugador_nombre: string;
  equipo_id: number;
  equipo: string;
  torneo_id: number;
  goles: number | string | null;
}

interface FilaTarjetasVista {
  jugador_id: number;
  jugador_nombre: string;
  equipo_id: number;
  equipo: string;
  torneo_id: number;
  amarillas: number | string | null;
  rojas: number | string | null;
}

interface FilaEstadisticaJugadorLegacy {
  jugador_id: number;
  equipo_id: number;
  asistencias: number | string | null;
  generadores: number | string | null;
  porterias_cero: number | string | null;
  minutos_jugados: number | string | null;
}

interface FilaEquipo {
  id: number;
  nombre: string | null;
  escudo_url: string | null;
}

interface FilaJugador {
  id: number;
  nombre: string | null;
  foto_url: string | null;
}

interface FilaPartidoResumen {
  id: number;
  jornada_id: number | null;
  fecha_partido: string | null;
  equipo_local_id: number;
  equipo_visitante_id: number;
  goles_local: number | string | null;
  goles_visitante: number | string | null;
  estado: string | null;
  jornadas: { numero_jornada: number } | { numero_jornada: number }[] | null;
  local: { nombre: string | null } | { nombre: string | null }[] | null;
  visitante: { nombre: string | null } | { nombre: string | null }[] | null;
}

export interface EstadisticaEquipoTorneo {
  id: number;
  equipoId: number;
  torneoId: number;
  nombre: string;
  escudoUrl: string | null;
  partidos_jugados: number;
  goles: number;
  goles_encajados: number;
  vallas_invictas: number;
  ganados: number;
  empatados: number;
  perdidos: number;
  racha: ('G' | 'E' | 'P')[];
  remates: number;
  remates_a_puerta: number;
  tiros_esquina: number;
  faltas: number;
  fueras_de_juego: number;
  tarjetas_amarillas: number;
  tarjetas_rojas: number;
}

export interface JugadorEstadisticaTorneo {
  id: number;
  jugadorId: number;
  equipoId: number;
  nombre: string;
  club: string;
  fotoUrl: string | null;
  escudoUrl: string | null;
  goles: number;
  asistencias: number;
  generadores: number;
  porterias_cero: number;
  minutos_jugados: number;
  tarjetas_amarillas: number;
  tarjetas_rojas: number;
}

export interface EstadisticasTorneo {
  equipos: EstadisticaEquipoTorneo[];
  jugadores: JugadorEstadisticaTorneo[];
}

export interface EstadisticaPartidoEquipo {
  id: number | null;
  partido_id: number;
  equipo_id: number | null;
  lado: 'LOCAL' | 'VISITANTE' | null;
  posesion: number | null;
  remates: number | null;
  remates_a_puerta: number | null;
  tiros_esquina: number | null;
  faltas: number | null;
  fueras_de_juego: number | null;
  tarjetas_amarillas: number | null;
  tarjetas_rojas: number | null;
}

export interface AlineacionPartido {
  id: number | string;
  partido_id: number;
  equipo_id: number | null;
  lado: 'LOCAL' | 'VISITANTE' | null;
  jugador_id: number | null;
  nombre: string;
  dorsal: number | string | null;
  posicion: string | null;
  titular: boolean | null;
}

export interface EventoPartido {
  id: number | string;
  partido_id: number;
  equipo_id: number | null;
  lado: 'LOCAL' | 'VISITANTE' | null;
  jugador_id: number | null;
  jugadorNombre: string | null;
  minuto: number | null;
  minutoAdicional: number | null;
  tipo: string | null;
  descripcion: string | null;
}

export interface DetallePartido {
  errores: {
    estadisticasEquipos: string | null;
    alineaciones: string | null;
    eventos: string | null;
    nombresJugadores: string | null;
  };
  estadisticasEquipos: EstadisticaPartidoEquipo[];
  alineaciones: AlineacionPartido[];
  eventos: EventoPartido[];
}

export interface EstadisticaJugadorPartido {
  partido_id: number;
  torneo_id: number;
  equipo_id: number;
  equipo: string;
  jugador_id: number;
  jugador_nombre: string;
  dorsal: number | string | null;
  goles: number;
  amarillas: number;
  rojas: number;
}

export interface HistorialPartidoEquipo {
  id: number;
  fecha_partido: string | null;
  numero_jornada: number | null;
  equipo_local_id: number;
  equipo_visitante_id: number;
  equipo_local: string;
  equipo_visitante: string;
  goles_local: number | null;
  goles_visitante: number | null;
  estado: string | null;
}

export interface EstadisticasEquipoDetalle {
  estadisticas: EstadisticaEquipoTorneo | null;
  posicion: number | null;
  puntos: number | null;
  puestoGoles: number | null;
  jugadores: JugadorEstadisticaTorneo[];
  goleadores: JugadorEstadisticaTorneo[];
  tarjetas: JugadorEstadisticaTorneo[];
  historial: HistorialPartidoEquipo[];
}

const obtenerPartidosTorneo = async (
  torneoId: number,
  equipoId?: number,
): Promise<FilaPartidoResumen[]> => {
  let consulta = supabase
    .from('partidos')
    .select(`
      id,
      jornada_id,
      fecha_partido,
      equipo_local_id,
      equipo_visitante_id,
      goles_local,
      goles_visitante,
      estado,
      jornadas!inner(numero_jornada, torneo_id),
      local:equipos!equipo_local_id(nombre),
      visitante:equipos!equipo_visitante_id(nombre)
    `)
    .eq('jornadas.torneo_id', torneoId)
    .order('fecha_partido', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false });

  if (equipoId !== undefined) {
    consulta = consulta.or(
      `equipo_local_id.eq.${equipoId},equipo_visitante_id.eq.${equipoId}`,
    );
  }

  const { data, error } = await consulta;
  if (error) {
    throw new Error(`No se pudieron cargar los partidos: ${error.message}`);
  }
  return (data ?? []) as FilaPartidoResumen[];
};

const obtenerDatosJugadorTorneo = async (
  torneoId: number,
  equipos: FilaEstadisticaEquipoVista[],
  goleadores: FilaGoleadorVista[],
  tarjetas: FilaTarjetasVista[],
): Promise<JugadorEstadisticaTorneo[]> => {
  const idsEquipo = [...new Set(equipos.map((fila) => leerId(fila.equipo_id)).filter(
    (id): id is number => id !== null,
  ))];
  const equiposPorId = new Map<number, FilaEstadisticaEquipoVista>(
    equipos.map((fila) => [leerNumero(fila.equipo_id), fila]),
  );
  const metricasPorJugador = new Map<
    string,
    {
      jugadorId: number;
      equipoId: number;
      nombreVista: string;
      nombreEquipo: string;
      goles: number;
      asistencias: number;
      generadores: number;
      porterias_cero: number;
      minutos_jugados: number;
      tarjetas_amarillas: number;
      tarjetas_rojas: number;
    }
  >();

  const obtenerMetrica = (
    jugadorId: number,
    equipoId: number,
    nombreVista: string,
    nombreEquipo: string,
  ) => {
    const clave = `${jugadorId}:${equipoId}`;
    let metricas = metricasPorJugador.get(clave);
    if (!metricas) {
      metricas = {
        jugadorId,
        equipoId,
        nombreVista,
        nombreEquipo,
        goles: 0,
        asistencias: 0,
        generadores: 0,
        porterias_cero: 0,
        minutos_jugados: 0,
        tarjetas_amarillas: 0,
        tarjetas_rojas: 0,
      };
      metricasPorJugador.set(clave, metricas);
    }
    return metricas;
  };

  const idsJugador = new Set<number>();
  goleadores.forEach((fila) => {
    if (fila.torneo_id !== torneoId) return;
    const jugadorId = leerId(fila.jugador_id);
    const equipoId = leerId(fila.equipo_id);
    if (jugadorId === null || equipoId === null) return;
    idsJugador.add(jugadorId);
    const metricas = obtenerMetrica(
      jugadorId,
      equipoId,
      fila.jugador_nombre,
      fila.equipo,
    );
    metricas.goles = leerNumero(fila.goles);
  });
  tarjetas.forEach((fila) => {
    if (fila.torneo_id !== torneoId) return;
    const jugadorId = leerId(fila.jugador_id);
    const equipoId = leerId(fila.equipo_id);
    if (jugadorId === null || equipoId === null) return;
    idsJugador.add(jugadorId);
    const metricas = obtenerMetrica(
      jugadorId,
      equipoId,
      fila.jugador_nombre,
      fila.equipo,
    );
    metricas.tarjetas_amarillas = leerNumero(fila.amarillas);
    metricas.tarjetas_rojas = leerNumero(fila.rojas);
  });

  if (idsEquipo.length > 0) {
    const { data, error } = await supabase
      .from('estadisticas_jugadores')
      .select(
        'jugador_id, equipo_id, asistencias, generadores, porterias_cero, minutos_jugados',
      )
      .in('equipo_id', idsEquipo);
    if (error) {
      throw new Error(
        `No se pudieron cargar las estadísticas complementarias de jugadores: ${error.message}`,
      );
    }

    ((data ?? []) as FilaEstadisticaJugadorLegacy[]).forEach((fila) => {
      const jugadorId = leerId(fila.jugador_id);
      const equipoId = leerId(fila.equipo_id);
      if (jugadorId === null || equipoId === null) return;
      idsJugador.add(jugadorId);
      const equipo = equiposPorId.get(equipoId);
      const metricas = obtenerMetrica(
        jugadorId,
        equipoId,
        '',
        equipo?.equipo ?? '',
      );
      metricas.asistencias = leerNumero(fila.asistencias);
      metricas.generadores = leerNumero(fila.generadores);
      metricas.porterias_cero = leerNumero(fila.porterias_cero);
      metricas.minutos_jugados = leerNumero(fila.minutos_jugados);
    });
  }

  if (metricasPorJugador.size === 0) return [];

  const idsClub = [...new Set(
    [...metricasPorJugador.values()].map((item) => item.equipoId),
  )];
  const [jugadoresResult, equiposResult] = await Promise.all([
    idsJugador.size
      ? supabase
          .from('jugadores')
          .select('id, nombre, foto_url')
          .in('id', [...idsJugador])
      : Promise.resolve({ data: [], error: null }),
    idsClub.length
      ? supabase
          .from('equipos')
          .select('id, nombre, escudo_url')
          .in('id', idsClub)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (jugadoresResult.error) {
    throw new Error(
      `No se pudieron cargar los nombres oficiales de jugadores: ${jugadoresResult.error.message}`,
    );
  }
  if (equiposResult.error) {
    throw new Error(
      `No se pudieron cargar los escudos de equipos: ${equiposResult.error.message}`,
    );
  }

  const jugadoresPorId = new Map<number, FilaJugador>(
    ((jugadoresResult.data ?? []) as FilaJugador[]).map((jugador) => [
      leerNumero(jugador.id),
      jugador,
    ]),
  );
  const equiposPorIdFinal = new Map<number, FilaEquipo>(
    ((equiposResult.data ?? []) as FilaEquipo[]).map((equipo) => [
      leerNumero(equipo.id),
      equipo,
    ]),
  );

  return [...metricasPorJugador.values()].flatMap((metricas) => {
    const jugador = jugadoresPorId.get(metricas.jugadorId);
    const equipo = equiposPorIdFinal.get(metricas.equipoId);
    const nombre = leerTexto(jugador?.nombre) ?? leerTexto(metricas.nombreVista);
    if (!nombre) return [];
    return [{
      id: metricas.jugadorId,
      jugadorId: metricas.jugadorId,
      equipoId: metricas.equipoId,
      nombre,
      club: leerTexto(equipo?.nombre) ?? metricas.nombreEquipo,
      fotoUrl: leerTexto(jugador?.foto_url),
      escudoUrl: leerTexto(equipo?.escudo_url),
      goles: metricas.goles,
      asistencias: metricas.asistencias,
      generadores: metricas.generadores,
      porterias_cero: metricas.porterias_cero,
      minutos_jugados: metricas.minutos_jugados,
      tarjetas_amarillas: metricas.tarjetas_amarillas,
      tarjetas_rojas: metricas.tarjetas_rojas,
    }];
  });
};

export const getEstadisticasTorneo = async (
  torneoId: number,
): Promise<EstadisticasTorneo> => {
  const [equiposResult, goleadoresResult, tarjetasResult, partidos] =
    await Promise.all([
      supabase
        .from('v_estadisticas_equipos_torneo')
        .select(
          'torneo_id, equipo_id, equipo, partidos_jugados, remates, remates_a_puerta, tiros_esquina, faltas, fueras_de_juego, tarjetas_amarillas, tarjetas_rojas',
        )
        .eq('torneo_id', torneoId)
        .order('equipo', { ascending: true }),
      supabase
        .from('v_goleadores')
        .select('jugador_nombre, jugador_id, equipo_id, equipo, torneo_id, goles')
        .eq('torneo_id', torneoId),
      supabase
        .from('v_tarjetas_jugadores')
        .select(
          'jugador_nombre, jugador_id, equipo_id, equipo, torneo_id, amarillas, rojas',
        )
        .eq('torneo_id', torneoId),
      obtenerPartidosTorneo(torneoId),
    ]);

  if (equiposResult.error) {
    throw new Error(
      `No se pudieron cargar las estadísticas de equipos: ${equiposResult.error.message}`,
    );
  }
  if (goleadoresResult.error) {
    throw new Error(
      `No se pudieron cargar los goleadores: ${goleadoresResult.error.message}`,
    );
  }
  if (tarjetasResult.error) {
    throw new Error(
      `No se pudieron cargar las tarjetas de jugadores: ${tarjetasResult.error.message}`,
    );
  }

  const equipos = (equiposResult.data ?? []) as FilaEstadisticaEquipoVista[];
  const goleadores = (goleadoresResult.data ?? []) as FilaGoleadorVista[];
  const tarjetas = (tarjetasResult.data ?? []) as FilaTarjetasVista[];
  const partidosPorEquipo = new Map<
    number,
    {
      goles: number;
      goles_encajados: number;
      vallas_invictas: number;
      ganados: number;
      empatados: number;
      perdidos: number;
      racha: ('G' | 'E' | 'P')[];
    }
  >();

  const obtenerResumen = (equipoId: number) => {
    let resumen = partidosPorEquipo.get(equipoId);
    if (!resumen) {
      resumen = {
        goles: 0,
        goles_encajados: 0,
        vallas_invictas: 0,
        ganados: 0,
        empatados: 0,
        perdidos: 0,
        racha: [],
      };
      partidosPorEquipo.set(equipoId, resumen);
    }
    return resumen;
  };

  [...partidos]
    .filter((partido) => ESTADOS_FINALIZADOS.has(normalizarEtiqueta(partido.estado)))
    .sort((a, b) => {
      const fechaA = a.fecha_partido ? Date.parse(a.fecha_partido) : 0;
      const fechaB = b.fecha_partido ? Date.parse(b.fecha_partido) : 0;
      return fechaA - fechaB || a.id - b.id;
    })
    .forEach((partido) => {
      const golesLocal = leerNumeroOpcional(partido.goles_local);
      const golesVisitante = leerNumeroOpcional(partido.goles_visitante);
      if (golesLocal === null || golesVisitante === null) return;

      const local = obtenerResumen(partido.equipo_local_id);
      const visitante = obtenerResumen(partido.equipo_visitante_id);
      local.goles += golesLocal;
      local.goles_encajados += golesVisitante;
      visitante.goles += golesVisitante;
      visitante.goles_encajados += golesLocal;
      if (golesVisitante === 0) local.vallas_invictas += 1;
      if (golesLocal === 0) visitante.vallas_invictas += 1;

      if (golesLocal > golesVisitante) {
        local.ganados += 1;
        visitante.perdidos += 1;
        local.racha.push('G');
        visitante.racha.push('P');
      } else if (golesLocal < golesVisitante) {
        local.perdidos += 1;
        visitante.ganados += 1;
        local.racha.push('P');
        visitante.racha.push('G');
      } else {
        local.empatados += 1;
        visitante.empatados += 1;
        local.racha.push('E');
        visitante.racha.push('E');
      }
    });

  const teamIds = [...new Set(equipos.map((fila) => leerNumero(fila.equipo_id)))];
  const { data: equiposDB, error: equiposDBError } = teamIds.length
    ? await supabase
        .from('equipos')
        .select('id, nombre, escudo_url')
        .in('id', teamIds)
    : { data: [], error: null };
  if (equiposDBError) {
    throw new Error(
      `No se pudieron cargar los escudos de equipos: ${equiposDBError.message}`,
    );
  }
  const equiposPorId = new Map<number, FilaEquipo>(
    ((equiposDB ?? []) as FilaEquipo[]).map((equipo) => [
      leerNumero(equipo.id),
      equipo,
    ]),
  );

  const estadisticasEquipos = equipos.map((fila) => {
    const equipoId = leerNumero(fila.equipo_id);
    const equipo = equiposPorId.get(equipoId);
    const resumen = partidosPorEquipo.get(equipoId);
    const partidosJugados = leerNumero(fila.partidos_jugados);
    return {
      id: equipoId,
      equipoId,
      torneoId,
      nombre: leerTexto(equipo?.nombre) ?? fila.equipo,
      escudoUrl: leerTexto(equipo?.escudo_url),
      partidos_jugados: partidosJugados,
      goles: resumen?.goles ?? 0,
      goles_encajados: resumen?.goles_encajados ?? 0,
      vallas_invictas: resumen?.vallas_invictas ?? 0,
      ganados: resumen?.ganados ?? 0,
      empatados: resumen?.empatados ?? 0,
      perdidos: resumen?.perdidos ?? 0,
      racha: (resumen?.racha ?? []).slice(-5).reverse(),
      remates: leerNumero(fila.remates),
      remates_a_puerta: leerNumero(fila.remates_a_puerta),
      tiros_esquina: leerNumero(fila.tiros_esquina),
      faltas: leerNumero(fila.faltas),
      fueras_de_juego: leerNumero(fila.fueras_de_juego),
      tarjetas_amarillas: leerNumero(fila.tarjetas_amarillas),
      tarjetas_rojas: leerNumero(fila.tarjetas_rojas),
    };
  });

  const jugadores = await obtenerDatosJugadorTorneo(
    torneoId,
    equipos,
    goleadores,
    tarjetas,
  );

  return { equipos: estadisticasEquipos, jugadores };
};

export const getDetallePartido = async (
  partidoId: number | string,
): Promise<DetallePartido> => {
  const idPartido = Number(partidoId);
  if (!Number.isInteger(idPartido) || idPartido <= 0) {
    throw new Error(`El ID de partido no es válido: ${String(partidoId)}.`);
  }

  const [estadisticasSettled, alineacionesSettled, eventosSettled] =
    await Promise.allSettled([
      supabase
        .from('estadisticas_partido_equipo')
        .select('*')
        .eq('partido_id', idPartido),
      supabase
        .from('alineaciones_partido')
        .select('*')
        .eq('partido_id', idPartido),
      supabase
        .from('eventos_partido')
        .select('*')
        .eq('partido_id', idPartido),
    ]);
  const convertirResultadoConsulta = <T,>(
    resultado: PromiseSettledResult<{
      data: T | null;
      error: { message: string } | null;
    }>,
  ) => {
    if (resultado.status === 'fulfilled') return resultado.value;
    return {
      data: null,
      error: {
        message:
          resultado.reason instanceof Error
            ? resultado.reason.message
            : String(resultado.reason),
      },
    };
  };
  const estadisticasResult = convertirResultadoConsulta(estadisticasSettled);
  const alineacionesResult = convertirResultadoConsulta(alineacionesSettled);
  const eventosResult = convertirResultadoConsulta(eventosSettled);

  const diagnosticarConsulta = (
    tabla: string,
    data: unknown[] | null,
    error: { message: string } | null,
  ) => {
    if (!__DEV__) return;
    console.info(`[estadisticasService] ${tabla}`, {
      partidoId: idPartido,
      partidoIdOriginal: partidoId,
      partidoIdTipo: typeof partidoId,
      error,
      count: data?.length ?? 0,
      primerasFilas: data?.slice(0, 3) ?? [],
    });
  };
  diagnosticarConsulta(
    'estadisticas_partido_equipo',
    estadisticasResult.data,
    estadisticasResult.error,
  );
  diagnosticarConsulta(
    'alineaciones_partido',
    alineacionesResult.data,
    alineacionesResult.error,
  );
  diagnosticarConsulta(
    'eventos_partido',
    eventosResult.data,
    eventosResult.error,
  );

  const alineacionesRaw = (alineacionesResult.data ?? []) as Record<
    string,
    unknown
  >[];
  const eventosRaw = (eventosResult.data ?? []) as Record<string, unknown>[];
  const jugadorIds = [...new Set(
    [...alineacionesRaw, ...eventosRaw]
      .map((fila) => leerId(fila.jugador_id))
      .filter((id): id is number => id !== null),
  )];
  let jugadoresData: Record<string, unknown>[] = [];
  let errorNombresJugadores: string | null = null;
  if (jugadorIds.length > 0) {
    try {
      const { data, error } = await supabase
        .from('jugadores')
        .select('id, nombre, dorsal, posicion, foto_url')
        .in('id', jugadorIds);
      if (error) {
        errorNombresJugadores = error.message;
        if (__DEV__) {
          console.warn(
            '[estadisticasService] No se pudieron resolver nombres oficiales:',
            error,
          );
        }
      } else {
        jugadoresData = (data ?? []) as Record<string, unknown>[];
      }
    } catch (error) {
      errorNombresJugadores =
        error instanceof Error ? error.message : String(error);
      if (__DEV__) {
        console.warn(
          '[estadisticasService] Falló la consulta de nombres oficiales:',
          error,
        );
      }
    }
  }
  const jugadoresPorId = new Map<number, Record<string, unknown>>(
    jugadoresData.map(
      (jugador) => [leerNumero(jugador.id), jugador],
    ),
  );

  const estadisticasEquipos = (
    (estadisticasResult.data ?? []) as Record<string, unknown>[]
  ).map((fila): EstadisticaPartidoEquipo => ({
    id: leerId(fila.id),
    partido_id: leerNumero(fila.partido_id ?? idPartido),
    equipo_id: leerId(fila.equipo_id),
    lado: leerLadoPartido(fila.lado),
    posesion: leerNumeroOpcional(fila.posesion),
    remates: leerNumeroOpcional(fila.remates ?? fila.disparos),
    remates_a_puerta: leerNumeroOpcional(
      fila.remates_a_puerta ?? fila.disparos_porteria,
    ),
    tiros_esquina: leerNumeroOpcional(fila.tiros_esquina ?? fila.corners),
    faltas: leerNumeroOpcional(fila.faltas),
    fueras_de_juego: leerNumeroOpcional(
      fila.fueras_de_juego ?? fila.fueras_de_juego,
    ),
    tarjetas_amarillas: leerNumeroOpcional(fila.tarjetas_amarillas),
    tarjetas_rojas: leerNumeroOpcional(fila.tarjetas_rojas),
  }));
  const alineaciones = alineacionesRaw.map((fila): AlineacionPartido => {
    const jugadorId = leerId(fila.jugador_id);
    const jugador = jugadorId === null ? undefined : jugadoresPorId.get(jugadorId);
    return {
      id: (leerId(fila.id) ?? `${partidoId}-${jugadorId ?? 'jugador'}`),
      partido_id: idPartido,
      equipo_id: leerId(fila.equipo_id),
      lado: leerLadoPartido(fila.lado),
      jugador_id: jugadorId,
      nombre:
        leerTexto(jugador?.nombre) ??
        leerTexto(fila.nombre) ??
        leerTexto(fila.jugador_nombre) ??
        'Jugador sin nombre',
      dorsal:
        leerNumeroOpcional(jugador?.dorsal) ??
        leerTexto(jugador?.dorsal) ??
        leerNumeroOpcional(fila.dorsal) ??
        leerTexto(fila.dorsal) ??
        leerNumeroOpcional(fila.numero_camisa) ??
        leerTexto(fila.numero_camisa),
      posicion:
        leerTexto(jugador?.posicion) ??
        leerTexto(fila.posicion) ??
        leerTexto(fila.posicion_campo),
      titular:
        typeof fila.titular === 'boolean' ? fila.titular : null,
    };
  });
  const eventos = eventosRaw
    .map((fila): EventoPartido => {
      const jugadorId = leerId(fila.jugador_id);
      const jugador =
        jugadorId === null ? undefined : jugadoresPorId.get(jugadorId);
      return {
        id:
          leerId(fila.id) ??
          `${partidoId}-${String(fila.minuto ?? 'evento')}`,
        partido_id: idPartido,
        equipo_id: leerId(fila.equipo_id),
        lado: leerLadoPartido(fila.lado),
        jugador_id: jugadorId,
        jugadorNombre:
          leerTexto(jugador?.nombre) ??
          leerTexto(fila.jugador_nombre) ??
          leerTexto(fila.nombre_jugador),
        minuto: leerNumeroOpcional(
          fila.minuto ?? fila.minuto_partido ?? fila.minuto_juego,
        ),
        minutoAdicional: leerNumeroOpcional(
          fila.minuto_adicional ?? fila.minuto_extra,
        ),
        tipo: leerTexto(fila.tipo_evento) ?? leerTexto(fila.tipo),
        descripcion:
          leerTexto(fila.descripcion) ??
          leerTexto(fila.detalle) ??
          leerTexto(fila.tipo_evento) ??
          leerTexto(fila.tipo),
      };
    })
    .sort(
      (a, b) =>
        (a.minuto ?? Number.MAX_SAFE_INTEGER) -
        (b.minuto ?? Number.MAX_SAFE_INTEGER),
    );

  return {
    errores: {
      estadisticasEquipos: estadisticasResult.error?.message ?? null,
      alineaciones: alineacionesResult.error?.message ?? null,
      eventos: eventosResult.error?.message ?? null,
      nombresJugadores: errorNombresJugadores,
    },
    estadisticasEquipos,
    alineaciones,
    eventos,
  };
};

export const getEstadisticasJugadorPartido = async (
  partidoId: number,
): Promise<EstadisticaJugadorPartido[]> => {
  const { data, error } = await supabase
    .from('v_estadisticas_jugadores_partido')
    .select(
      'partido_id, torneo_id, equipo_id, equipo, jugador_id, jugador_nombre, dorsal, goles, amarillas, rojas',
    )
    .eq('partido_id', partidoId)
    .order('jugador_nombre', { ascending: true });

  if (error) {
    throw new Error(
      `No se pudieron cargar las estadísticas de jugadores del partido: ${error.message}`,
    );
  }
  const filas = (data ?? []) as EstadisticaJugadorPartido[];
  const idsJugador = [...new Set(
    filas
      .map((fila) => leerId(fila.jugador_id))
      .filter((id): id is number => id !== null),
  )];
  if (idsJugador.length === 0) return filas;

  const { data: jugadores, error: jugadoresError } = await supabase
    .from('jugadores')
    .select('id, nombre')
    .in('id', idsJugador);
  if (jugadoresError) {
    throw new Error(
      `No se pudieron cargar los nombres oficiales de jugadores: ${jugadoresError.message}`,
    );
  }
  const nombresPorId = new Map<number, string>(
    ((jugadores ?? []) as { id: number; nombre: string | null }[])
      .flatMap((jugador) => {
        const nombre = leerTexto(jugador.nombre);
        return nombre ? [[leerNumero(jugador.id), nombre] as const] : [];
      }),
  );
  return filas.map((fila) => ({
    ...fila,
    jugador_nombre:
      nombresPorId.get(fila.jugador_id) ?? fila.jugador_nombre,
    goles: leerNumero(fila.goles),
    amarillas: leerNumero(fila.amarillas),
    rojas: leerNumero(fila.rojas),
  }));
};

export const getEstadisticasEquipo = async (
  equipoId: number,
  torneoId: number,
): Promise<EstadisticasEquipoDetalle> => {
  const [torneo, partidos] = await Promise.all([
    getEstadisticasTorneo(torneoId),
    obtenerPartidosTorneo(torneoId, equipoId),
  ]);
  const estadisticas =
    torneo.equipos.find((equipo) => equipo.equipoId === equipoId) ?? null;
  const tabla = await obtenerTablaPosicionesFaseRegular(torneoId);
  const posicion = tabla.find((fila) => fila.equipo_id === equipoId);
  const jugadores = torneo.jugadores.filter(
    (jugador) => jugador.equipoId === equipoId,
  );
  const historial: HistorialPartidoEquipo[] = partidos.map((partido) => {
    const jornada = obtenerRelacion(partido.jornadas);
    return {
      id: partido.id,
      fecha_partido: partido.fecha_partido,
      numero_jornada: jornada?.numero_jornada ?? null,
      equipo_local_id: partido.equipo_local_id,
      equipo_visitante_id: partido.equipo_visitante_id,
      equipo_local:
        obtenerRelacion(partido.local)?.nombre ?? 'Equipo sin nombre',
      equipo_visitante:
        obtenerRelacion(partido.visitante)?.nombre ?? 'Equipo sin nombre',
      goles_local: leerNumeroOpcional(partido.goles_local),
      goles_visitante: leerNumeroOpcional(partido.goles_visitante),
      estado: partido.estado,
    };
  });

  return {
    estadisticas,
    posicion: posicion?.posicion ?? null,
    puntos: posicion?.pts ?? null,
    puestoGoles: estadisticas
      ? 1 +
        torneo.equipos.filter(
          (equipo) => equipo.goles > estadisticas.goles,
        ).length
      : null,
    jugadores,
    goleadores: [...jugadores]
      .filter((jugador) => jugador.goles > 0)
      .sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre, 'es')),
    tarjetas: [...jugadores]
      .filter(
        (jugador) =>
          jugador.tarjetas_amarillas > 0 || jugador.tarjetas_rojas > 0,
      )
      .sort(
        (a, b) =>
          b.tarjetas_amarillas +
          b.tarjetas_rojas -
          (a.tarjetas_amarillas + a.tarjetas_rojas),
      ),
    historial,
  };
};
