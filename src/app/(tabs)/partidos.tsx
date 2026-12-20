import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  PixelRatio,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeContext, useThemedStyles } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import {
  getDetallePartido,
  getEstadisticasJugadorPartido,
  type DetallePartido,
  type EstadisticaJugadorPartido,
} from '../../services/estadisticasService';
import { calcularTablaPosicionesFaseRegular } from '../../services/tablaPosiciones';
import { obtenerSiglasEquipo } from '../../utils/siglasEquipos';

const LOGO_LIGA_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/hondubet.jpeg';

const BANNER_UNIDOS_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/banners/banner-unidos-por-el-futbol.png';

const TORNEO_ID = 1;
const TOTAL_JORNADAS = 16;
const ALTURA_OPCION_JORNADA = 42;
const OPCIONES_FASE_PLAYOFF = [
  { label: 'Repechaje Ida', fase: 'REPECHAJE', pierna: 'IDA' },
  { label: 'Repechaje Vuelta', fase: 'REPECHAJE', pierna: 'VUELTA' },
  { label: 'Semifinal Ida', fase: 'SEMIFINAL', pierna: 'IDA' },
  { label: 'Semifinal Vuelta', fase: 'SEMIFINAL', pierna: 'VUELTA' },
  { label: 'Final Ida', fase: 'FINAL', pierna: 'IDA' },
  { label: 'Final Vuelta', fase: 'FINAL', pierna: 'VUELTA' },
] as const;

type FaseEliminatoria = (typeof OPCIONES_FASE_PLAYOFF)[number]['fase'];
type PiernaEliminatoria = (typeof OPCIONES_FASE_PLAYOFF)[number]['pierna'];

const crearOpcionesJornadas = (jornadas: number[] = []): string[] => {
  const numerosJornadas = new Set(
    Array.from({ length: TOTAL_JORNADAS }, (_, index) => index + 1),
  );
  jornadas.forEach((numero) => {
    if (Number.isInteger(numero) && numero >= 1 && numero <= TOTAL_JORNADAS) {
      numerosJornadas.add(numero);
    }
  });
  return Array.from(numerosJornadas)
    .sort((a, b) => a - b)
    .map((numero) => `JORNADA ${numero}`);
};

interface TablaPosicionesRow {
  equipo_id: number;
  posicion: number;
  nombre: string;
  escudo_url: string;
  j: number | string;
  v: number | string;
  e: number | string;
  p: number | string;
  gf: number | string;
  gc: number | string;
  dg: number | string;
  pts: number | string;
}

interface PartidoCalendario {
  id: number;
  localAbre: string;
  localEscudo: string;
  localGoles: string | number;
  horaProgramada: string | null;
  visitanteAbre: string;
  visitanteEscudo: string;
  visitanteGoles: string | number;
}

interface GrupoCalendario {
  dia: string;
  partidos: PartidoCalendario[];
}

interface JornadaTorneo {
  id: number;
  numero_jornada: number;
  tipo_fase: string | null;
}

interface EquipoPartido {
  nombre: string | null;
  escudo_url: string | null;
}

interface PartidoTorneo {
  id: number;
  jornada_id: number;
  fecha_partido: string | null;
  equipo_local_id: number;
  equipo_visitante_id: number;
  goles_local: number | string | null;
  goles_visitante: number | string | null;
  estado: string | null;
  tipo_enfrentamiento: string | null;
  jornadas: JornadaTorneo;
  local: EquipoPartido | null;
  visitante: EquipoPartido | null;
}

type FilaPartidoConsulta = Omit<
  PartidoTorneo,
  'jornadas' | 'local' | 'visitante'
> & {
  jornadas: JornadaTorneo | JornadaTorneo[] | null;
  local: EquipoPartido | EquipoPartido[] | null;
  visitante: EquipoPartido | EquipoPartido[] | null;
};

interface EquipoBracket {
  equipo_id: number | null;
  posicion: number | null;
  distintivo: string;
  nombre: string;
  escudo_url: string;
}

interface SerieBracket {
  id: string;
  equipoMejor: EquipoBracket;
  equipoPeor: EquipoBracket;
  globalMejor: number | null;
  globalPeor: number | null;
  ganador: EquipoBracket | null;
  mensajeAvance: string | null;
}

interface ResultadoBracket {
  repechaje: SerieBracket[];
  semis: SerieBracket[];
  final: SerieBracket[];
}

interface ResultadoJornada {
  grupos: GrupoCalendario[];
  hayPartidoEnVivo: boolean;
}

interface FechaPartidoLocal {
  clave: string;
  encabezado: string;
}

interface EventoTimelinePartido {
  id: string | number;
  minuto: number | null;
  minutoAdicional?: number | null;
  titulo: string;
  descripcion?: string | null;
}

const normalizarIdDetalle = (id: unknown): number | null => {
  if (id === null || id === undefined || id === '') return null;
  const numero = Number(id);
  return Number.isInteger(numero) ? numero : null;
};

const normalizarLadoDetalle = (lado: unknown): 'LOCAL' | 'VISITANTE' | null => {
  const normalizado = String(lado ?? '').trim().toUpperCase();
  return normalizado === 'LOCAL' || normalizado === 'VISITANTE'
    ? normalizado
    : null;
};

const ZONA_HORARIA_HONDURAS = 'America/Tegucigalpa';
const formatoPartesFechaHonduras = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_HONDURAS,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const formatoEncabezadoFecha = new Intl.DateTimeFormat('es-HN', {
  timeZone: ZONA_HORARIA_HONDURAS,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const formatoPartesHoraHonduras = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_HORARIA_HONDURAS,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const crearFechaPartidoLocal = (
  year: number,
  month: number,
  day: number,
): FechaPartidoLocal | null => {
  const fecha = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    fecha.getUTCFullYear() !== year ||
    fecha.getUTCMonth() !== month - 1 ||
    fecha.getUTCDate() !== day
  ) {
    return null;
  }

  const encabezadoPartes = formatoEncabezadoFecha.formatToParts(fecha);
  const diaSemana = encabezadoPartes.find((parte) => parte.type === 'weekday')?.value;
  const dia = encabezadoPartes.find((parte) => parte.type === 'day')?.value;
  const mes = encabezadoPartes.find((parte) => parte.type === 'month')?.value;
  if (!diaSemana || !dia || !mes) return null;

  return {
    clave: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    encabezado: `${diaSemana[0].toLocaleUpperCase('es-HN')}${diaSemana.slice(1)} ${dia} de ${mes}`,
  };
};

const obtenerFechaPartidoLocal = (
  fechaPartido: string | null,
): FechaPartidoLocal | null => {
  if (!fechaPartido) return null;

  const fechaTexto = fechaPartido.trim();
  const fechaSinZona = fechaTexto.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/);
  const tieneHora = /[T ]\d{2}:\d{2}/.test(fechaTexto);
  const tieneZonaExplicita =
    tieneHora && /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(fechaTexto);

  if (fechaSinZona && !tieneZonaExplicita) {
    return crearFechaPartidoLocal(
      Number(fechaSinZona[1]),
      Number(fechaSinZona[2]),
      Number(fechaSinZona[3]),
    );
  }

  const instante = new Date(fechaTexto);
  if (Number.isNaN(instante.getTime())) return null;

  const partesLocales = formatoPartesFechaHonduras.formatToParts(instante);
  const year = Number(partesLocales.find((parte) => parte.type === 'year')?.value);
  const month = Number(partesLocales.find((parte) => parte.type === 'month')?.value);
  const day = Number(partesLocales.find((parte) => parte.type === 'day')?.value);
  if (!year || !month || !day) return null;

  return crearFechaPartidoLocal(year, month, day);
};

const obtenerInstantePartido = (
  fechaPartido: string | null,
): Date | null => {
  if (!fechaPartido) return null;

  const fechaTexto = fechaPartido.trim();
  const tieneHora = /[T ]\d{2}:\d{2}/.test(fechaTexto);
  const tieneZonaExplicita =
    tieneHora && /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(fechaTexto);
  const fechaConZona = tieneHora
    ? tieneZonaExplicita
      ? fechaTexto.replace(' ', 'T')
      : `${fechaTexto.replace(' ', 'T')}-06:00`
    : `${fechaTexto}T00:00:00-06:00`;
  const instante = new Date(fechaConZona);
  return Number.isNaN(instante.getTime()) ? null : instante;
};

const obtenerHoraPartidoHonduras = (
  fechaPartido: string | null,
): string | null => {
  const instante = obtenerInstantePartido(fechaPartido);
  if (!instante || !/[T ]\d{2}:\d{2}/.test(fechaPartido ?? '')) {
    return null;
  }

  const partes = formatoPartesHoraHonduras.formatToParts(instante);
  const hora = partes.find((parte) => parte.type === 'hour')?.value;
  const minuto = partes.find((parte) => parte.type === 'minute')?.value;
  const periodo = partes.find((parte) => parte.type === 'dayPeriod')?.value;
  if (!hora || !minuto || !periodo) return null;

  return `${hora}:${minuto} ${periodo.toUpperCase()}`;
};

const normalizarEtiqueta = (valor: string | null | undefined) =>
  (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .toUpperCase();

const obtenerJornadaInicial = (
  partidos: PartidoTorneo[],
  jornadas: JornadaTorneo[],
  ahora: Date,
): string => {
  const partesHoy = formatoPartesFechaHonduras.formatToParts(ahora);
  const hoy = [
    partesHoy.find((parte) => parte.type === 'year')?.value,
    partesHoy.find((parte) => parte.type === 'month')?.value,
    partesHoy.find((parte) => parte.type === 'day')?.value,
  ].join('-');
  const partidosConFecha = partidos.map((partido) => ({
    partido,
    fecha: obtenerFechaPartidoLocal(partido.fecha_partido)?.clave,
  }));
  const proximoPartido = partidosConFecha
    .filter(({ partido, fecha }) => {
      const estado = normalizarEtiqueta(partido.estado);
      return (
        fecha !== undefined &&
        fecha >= hoy &&
        (estado === 'EN JUEGO' || estado === 'PROGRAMADO')
      );
    })
    .sort(
      (a, b) =>
        a.fecha!.localeCompare(b.fecha!) || a.partido.id - b.partido.id,
    )[0]?.partido;

  const partidoElegido =
    proximoPartido ??
    partidosConFecha
      .filter(({ fecha }) => fecha !== undefined)
      .sort(
        (a, b) =>
          b.fecha!.localeCompare(a.fecha!) || b.partido.id - a.partido.id,
      )[0]?.partido;

  if (partidoElegido) {
    const etiquetaFase = obtenerEtiquetaFaseEliminatoria(
      partidoElegido,
      partidos,
    );
    if (etiquetaFase) return etiquetaFase;
    return `JORNADA ${partidoElegido.jornadas.numero_jornada}`;
  }

  const numeroUltimaJornada = [...jornadas]
    .map((jornada) => jornada.numero_jornada)
    .filter((numero) => Number.isInteger(numero) && numero > 0)
    .sort((a, b) => b - a)[0];
  if (numeroUltimaJornada) return `JORNADA ${numeroUltimaJornada}`;

  const numeroUltimaJornadaConPartidos = partidos
    .map((partido) => partido.jornadas.numero_jornada)
    .filter((numero) => Number.isInteger(numero) && numero > 0)
    .sort((a, b) => b - a)[0];
  return `JORNADA ${numeroUltimaJornadaConPartidos ?? 1}`;
};

const esJornadaClasificatoria = (tipoFase: string | null | undefined) =>
  normalizarEtiqueta(tipoFase).includes('CLASIFICATORIA');

const obtenerFaseEliminatoria = (
  partido: PartidoTorneo,
): FaseEliminatoria | null => {
  const obtenerFase = (etiqueta: string): FaseEliminatoria | null => {
    if (etiqueta.includes('REPECHAJE')) return 'REPECHAJE';
    if (etiqueta.includes('SEMIFINAL')) return 'SEMIFINAL';
    if (etiqueta.includes('FINAL')) return 'FINAL';
    return null;
  };

  return (
    obtenerFase(normalizarEtiqueta(partido.tipo_enfrentamiento)) ??
    obtenerFase(normalizarEtiqueta(partido.jornadas.tipo_fase))
  );
};

const obtenerRelacion = <T,>(relacion: T | T[] | null): T | null =>
  Array.isArray(relacion) ? relacion[0] ?? null : relacion;

const obtenerPiernaEliminatoria = (
  partido: PartidoTorneo,
): PiernaEliminatoria | null => {
  const etiqueta = normalizarEtiqueta(
    `${partido.jornadas.tipo_fase ?? ''} ${partido.tipo_enfrentamiento ?? ''}`,
  );
  if (/\b(VUELTA|REVANCHA|SEGUNDO)\b/.test(etiqueta)) return 'VUELTA';
  if (/\b(IDA|PRIMERO)\b/.test(etiqueta)) return 'IDA';
  return null;
};

const obtenerPiernaCalendario = (
  partido: PartidoTorneo,
  partidos: PartidoTorneo[],
): PiernaEliminatoria | null => {
  const piernaDeclarada = obtenerPiernaEliminatoria(partido);
  if (piernaDeclarada) return piernaDeclarada;

  const fase = obtenerFaseEliminatoria(partido);
  const fecha = obtenerFechaPartidoLocal(partido.fecha_partido)?.clave;
  if (!fase || !fecha) return null;

  const mismoCruce = partidos.filter(
    (candidato) =>
      candidato.id !== partido.id &&
      obtenerFaseEliminatoria(candidato) === fase &&
      [candidato.equipo_local_id, candidato.equipo_visitante_id]
        .sort((a, b) => a - b)
        .join(':') ===
        [partido.equipo_local_id, partido.equipo_visitante_id]
          .sort((a, b) => a - b)
          .join(':'),
  );
  const fechasCruce = Array.from(
    new Set([
      fecha,
      ...mismoCruce
        .map((candidato) =>
          obtenerFechaPartidoLocal(candidato.fecha_partido)?.clave,
        )
        .filter((fechaCandidato): fechaCandidato is string => Boolean(fechaCandidato)),
    ]),
  ).sort();
  if (fechasCruce.length > 1) {
    return fecha === fechasCruce[0] ? 'IDA' : 'VUELTA';
  }

  const fechasFase = Array.from(
    new Set(
      partidos
        .filter((candidato) => obtenerFaseEliminatoria(candidato) === fase)
        .map((candidato) =>
          obtenerFechaPartidoLocal(candidato.fecha_partido)?.clave,
        )
        .filter((fechaCandidato): fechaCandidato is string =>
          Boolean(fechaCandidato),
        ),
    ),
  ).sort();
  if (fechasFase.length < 2) return null;

  const indiceFecha = fechasFase.indexOf(fecha);
  return indiceFecha < Math.ceil(fechasFase.length / 2)
    ? 'IDA'
    : 'VUELTA';
};

const obtenerEtiquetaFaseEliminatoria = (
  partido: PartidoTorneo,
  partidos: PartidoTorneo[],
) => {
  const fase = obtenerFaseEliminatoria(partido);
  const pierna = obtenerPiernaCalendario(partido, partidos);
  return OPCIONES_FASE_PLAYOFF.find(
    (opcion) => opcion.fase === fase && opcion.pierna === pierna,
  )?.label;
};

const obtenerPartidosTorneo = async (): Promise<PartidoTorneo[]> => {
  const { data, error } = await supabase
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
      tipo_enfrentamiento,
      jornadas!inner(id, torneo_id, numero_jornada, tipo_fase),
      local:equipos!equipo_local_id(nombre, escudo_url),
      visitante:equipos!equipo_visitante_id(nombre, escudo_url)
    `)
    .eq('jornadas.torneo_id', TORNEO_ID)
    .order('fecha_partido', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true });

  if (error) throw error;
  return ((data ?? []) as FilaPartidoConsulta[]).map((fila) => {
    const jornada = obtenerRelacion(fila.jornadas);
    if (!jornada) {
      throw new Error(`El partido ${fila.id} no tiene una jornada asociada.`);
    }

    return {
      ...fila,
      jornadas: jornada,
      local: obtenerRelacion(fila.local),
      visitante: obtenerRelacion(fila.visitante),
    };
  });
};

const crearResultadoCalendario = (
  partidos: PartidoTorneo[],
  seleccion: string,
): ResultadoJornada => {
  const faseSeleccionada = OPCIONES_FASE_PLAYOFF.find(
    (opcion) => opcion.label === seleccion,
  );
  const numeroJornada = Number(seleccion.match(/^JORNADA (\d+)$/)?.[1]);
  const partidosSeleccionados = faseSeleccionada
    ? partidos.filter(
        (partido) =>
          obtenerFaseEliminatoria(partido) === faseSeleccionada.fase &&
          obtenerPiernaCalendario(partido, partidos) === faseSeleccionada.pierna,
      )
    : partidos.filter(
        (partido) =>
          partido.jornadas.numero_jornada === numeroJornada &&
          esJornadaClasificatoria(partido.jornadas.tipo_fase),
      );

  const gruposPorFecha = new Map<string, GrupoCalendario>();
  partidosSeleccionados.forEach((partido) => {
    const fechaLocal = obtenerFechaPartidoLocal(partido.fecha_partido);
    const clave = fechaLocal?.clave ?? 'sin-fecha';
    let grupo = gruposPorFecha.get(clave);

    if (!grupo) {
      grupo = {
        dia: fechaLocal?.encabezado ?? 'Fecha por definir',
        partidos: [],
      };
      gruposPorFecha.set(clave, grupo);
    }

    grupo.partidos.push({
      id: partido.id,
      localAbre:
        obtenerSiglasEquipo(
          partido.equipo_local_id,
          partido.local?.nombre,
        ) || 'LOC',
      localEscudo: partido.local?.escudo_url || LOGO_LIGA_URL,
      localGoles:
        partido.estado === 'PROGRAMADO'
          ? '--'
          : partido.goles_local ?? '--',
      horaProgramada:
        partido.estado === 'PROGRAMADO'
          ? obtenerHoraPartidoHonduras(partido.fecha_partido) ?? '--:-- --'
          : null,
      visitanteAbre:
        obtenerSiglasEquipo(
          partido.equipo_visitante_id,
          partido.visitante?.nombre,
        ) || 'VIS',
      visitanteEscudo: partido.visitante?.escudo_url || LOGO_LIGA_URL,
      visitanteGoles:
        partido.estado === 'PROGRAMADO'
          ? '--'
          : partido.goles_visitante ?? '--',
    });
  });

  return {
    grupos: Array.from(gruposPorFecha.values()),
    hayPartidoEnVivo: partidosSeleccionados.some(
      (partido) => normalizarEtiqueta(partido.estado) === 'EN JUEGO',
    ),
  };
};

const estanCompletadasLasJornadas = (
  jornadas: JornadaTorneo[],
  partidos: PartidoTorneo[],
  cantidadEquipos: number,
): boolean => {
  if (cantidadEquipos < 2) return false;
  const partidosEsperados = Math.ceil(cantidadEquipos / 2);

  return Array.from({ length: TOTAL_JORNADAS }, (_, index) => index + 1).every(
    (numeroJornada) => {
      const jornada = jornadas.find(
        (item) =>
          item.numero_jornada === numeroJornada &&
          esJornadaClasificatoria(item.tipo_fase),
      );
      if (!jornada) return false;

      const partidosJornada = partidos.filter(
        (partido) => partido.jornada_id === jornada.id,
      );
      return (
        partidosJornada.length === partidosEsperados &&
        partidosJornada.every((partido) =>
          ['FINALIZADO', 'FINALIZADA', 'FINISHED', 'FT'].includes(
            normalizarEtiqueta(partido.estado),
          ),
        )
      );
    },
  );
};

const obtenerJornadasTorneo = async (): Promise<JornadaTorneo[]> => {
  const { data, error } = await supabase
    .from('jornadas')
    .select('id, numero_jornada, tipo_fase')
    .eq('torneo_id', TORNEO_ID)
    .order('numero_jornada', { ascending: true });

  if (error) throw error;
  return (data ?? []) as JornadaTorneo[];
};

const obtenerMensajeError = (error: unknown) =>
  error instanceof Error ? error.message : 'Ocurrió un error inesperado.';

// Función auxiliar para limpiar y abreviar nombres largos de equipos
const formatearNombreEquipo = (nombre: string) => {
  if (!nombre) return '';
  return nombre
    .replace(/Club Deportivo/gi, 'CD')
    .replace(/Fútbol Club/gi, 'FC')
    .replace(/Club de Fútbol/gi, 'CF')
    .replace(/Real Club Deportivo/gi, 'RCD')
    .replace(/Asociación Fútbol Club/gi, 'AFC')
    .trim();
};

const nombresCortosPorId: Record<number, string> = {
  23: 'CD Olimpia',
  24: 'CD Motagua',
  25: 'Lobos UPNFM',
  26: 'Olancho FC',
  27: 'Juticalpa FC',
  28: 'CD Estrella Roja',
  29: 'RCD España',
  30: 'CD Marathón',
  31: 'CD Génesis',
  32: 'Platense FC',
  33: 'CD Choloma',
  34: 'CA Independiente',
};

const obtenerNombreCortoEquipo = (
  equipoId: number | string | null | undefined,
  nombre?: string | null,
) =>
  nombresCortosPorId[Number(equipoId)] ??
  (nombre ? formatearNombreEquipo(nombre) : '');

const crearEquipoBracket = (equipo: TablaPosicionesRow): EquipoBracket => ({
  equipo_id: equipo.equipo_id,
  posicion: equipo.posicion,
  distintivo: `${equipo.posicion}°`,
  nombre: obtenerNombreCortoEquipo(equipo.equipo_id, equipo.nombre),
  escudo_url: equipo.escudo_url || LOGO_LIGA_URL,
});

const crearEquipoPendiente = (
  nombre: string,
  distintivo: string,
): EquipoBracket => ({
  equipo_id: null,
  posicion: null,
  distintivo,
  nombre,
  escudo_url: LOGO_LIGA_URL,
});

const leerGoles = (goles: PartidoTorneo['goles_local']): number | null => {
  if (goles === null || goles === '') return null;
  const valor = Number(goles);
  return Number.isFinite(valor) ? valor : null;
};

const calcularResultadoSerie = (
  fase: FaseEliminatoria,
  equipoMejor: EquipoBracket,
  equipoPeor: EquipoBracket,
  partidos: PartidoTorneo[],
): Pick<
  SerieBracket,
  'globalMejor' | 'globalPeor' | 'ganador'
> => {
  if (equipoMejor.equipo_id === null || equipoPeor.equipo_id === null) {
    return { globalMejor: null, globalPeor: null, ganador: null };
  }

  const partidosSerie = partidos.filter((partido) => {
    const ids = [
      Number(partido.equipo_local_id),
      Number(partido.equipo_visitante_id),
    ];
    return (
      obtenerFaseEliminatoria(partido) === fase &&
      ids.includes(equipoMejor.equipo_id!) &&
      ids.includes(equipoPeor.equipo_id!) &&
      ids[0] !== ids[1]
    );
  });

  let golesMejor = 0;
  let golesPeor = 0;
  let partidosConMarcador = 0;
  partidosSerie.forEach((partido) => {
    const golesLocal = leerGoles(partido.goles_local);
    const golesVisitante = leerGoles(partido.goles_visitante);
    const estado = normalizarEtiqueta(partido.estado);
    const partidoEnCursoOFinalizado = [
      'EN JUEGO',
      'EN VIVO',
      'LIVE',
      'IN PROGRESS',
      'FINALIZADO',
      'FINALIZADA',
      'FINISHED',
      'FT',
    ].includes(estado);
    const hayGolesDisputados =
      (golesLocal ?? 0) > 0 || (golesVisitante ?? 0) > 0;
    if (!partidoEnCursoOFinalizado && !hayGolesDisputados) return;
    if (golesLocal === null || golesVisitante === null) return;

    if (Number(partido.equipo_local_id) === equipoMejor.equipo_id) {
      golesMejor += golesLocal;
      golesPeor += golesVisitante;
    } else {
      golesMejor += golesVisitante;
      golesPeor += golesLocal;
    }
    partidosConMarcador += 1;
  });

  const piernas = new Set(
    partidosSerie
      .map((partido) => obtenerPiernaCalendario(partido, partidos))
      .filter(Boolean),
  );
  const serieCompleta =
    partidosSerie.length === 2 &&
    partidosConMarcador === 2 &&
    piernas.has('IDA') &&
    piernas.has('VUELTA') &&
    partidosSerie.every((partido) =>
      ['FINALIZADO', 'FINALIZADA', 'FINISHED', 'FT'].includes(
        normalizarEtiqueta(partido.estado),
      ),
    );
  const ganador =
    !serieCompleta
      ? null
      : golesMejor > golesPeor
        ? equipoMejor
        : golesMejor < golesPeor
          ? equipoPeor
          : (fase === 'REPECHAJE' || fase === 'SEMIFINAL') &&
              equipoMejor.posicion !== null &&
              equipoPeor.posicion !== null &&
              equipoMejor.posicion !== equipoPeor.posicion
            ? equipoMejor.posicion < equipoPeor.posicion
              ? equipoMejor
              : equipoPeor
            : null;

  return {
    globalMejor: partidosConMarcador > 0 ? golesMejor : null,
    globalPeor: partidosConMarcador > 0 ? golesPeor : null,
    ganador,
  };
};

const crearSerieBracket = (
  fase: FaseEliminatoria,
  equipoMejor: EquipoBracket,
  equipoPeor: EquipoBracket,
  partidos: PartidoTorneo[],
): SerieBracket => {
  const resultado = calcularResultadoSerie(
    fase,
    equipoMejor,
    equipoPeor,
    partidos,
  );
  const mensajeAvance =
    resultado.ganador &&
    resultado.globalMejor !== null &&
    resultado.globalPeor !== null
      ? resultado.globalMejor === resultado.globalPeor
        ? fase === 'FINAL'
          ? null
          : 'Clasificado · Mejor posición'
        : `${fase === 'FINAL' ? 'Campeón' : 'Clasificado'} · Global ${
            resultado.ganador.equipo_id === equipoMejor.equipo_id
              ? `${resultado.globalMejor}-${resultado.globalPeor}`
              : `${resultado.globalPeor}-${resultado.globalMejor}`
          }`
      : null;

  return {
    id: `${fase}-${equipoMejor.equipo_id ?? equipoMejor.distintivo}-${equipoPeor.equipo_id ?? equipoPeor.distintivo}`,
    equipoMejor,
    equipoPeor,
    ...resultado,
    mensajeAvance,
  };
};

const calcularBracketEnVivo = (
  tabla: TablaPosicionesRow[],
  partidos: PartidoTorneo[],
): ResultadoBracket => {
  if (tabla.length < 6) {
    return { repechaje: [], semis: [], final: [] };
  }

  const clasificacion = [...tabla].sort((a, b) => a.posicion - b.posicion);
  const [primero, segundo, tercero, cuarto, quinto, sexto] = clasificacion;
  const equipoPrimero = crearEquipoBracket(primero);
  const equipoSegundo = crearEquipoBracket(segundo);
  const equipoTercero = crearEquipoBracket(tercero);
  const equipoCuarto = crearEquipoBracket(cuarto);
  const equipoQuinto = crearEquipoBracket(quinto);
  const equipoSexto = crearEquipoBracket(sexto);
  const repechaje = [
    crearSerieBracket('REPECHAJE', equipoTercero, equipoSexto, partidos),
    crearSerieBracket('REPECHAJE', equipoCuarto, equipoQuinto, partidos),
  ];

  const ganadoresRepechaje = repechaje
    .map((serie) => serie.ganador)
    .filter((equipo): equipo is EquipoBracket => equipo !== null);
  const semifinalPeorClasificado =
    ganadoresRepechaje.length === 2
      ? [...ganadoresRepechaje].sort(
          (a, b) => (b.posicion ?? 0) - (a.posicion ?? 0),
        )[0]
      : crearEquipoPendiente(
          'Clasificado del Repechaje (posición mayor)',
          'REP',
        );
  const semifinalMejorClasificado =
    ganadoresRepechaje.length === 2
      ? [...ganadoresRepechaje].sort(
          (a, b) => (a.posicion ?? 0) - (b.posicion ?? 0),
        )[0]
      : crearEquipoPendiente(
          'Clasificado del Repechaje (posición menor)',
          'REP',
        );
  const semis = [
    crearSerieBracket(
      'SEMIFINAL',
      equipoPrimero,
      semifinalPeorClasificado,
      partidos,
    ),
    crearSerieBracket(
      'SEMIFINAL',
      equipoSegundo,
      semifinalMejorClasificado,
      partidos,
    ),
  ];

  const ganadoresSemifinales = semis.map((serie) => serie.ganador);
  let finalMejorClasificado =
    ganadoresSemifinales[0] ??
    crearEquipoPendiente('Ganador Semifinal 1', 'SF1');
  let finalPeorClasificado =
    ganadoresSemifinales[1] ??
    crearEquipoPendiente('Ganador Semifinal 2', 'SF2');
  if (ganadoresSemifinales[0] && ganadoresSemifinales[1]) {
    [finalMejorClasificado, finalPeorClasificado] = [
      ganadoresSemifinales[0],
      ganadoresSemifinales[1],
    ].sort((a, b) => (a.posicion ?? 0) - (b.posicion ?? 0));
  }
  const final = [
    crearSerieBracket(
      'FINAL',
      finalMejorClasificado,
      finalPeorClasificado,
      partidos,
    ),
  ];

  return { repechaje, semis, final };
};

export default function PartidosScreen() {
  const { colors, isDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const { width: windowWidth } = useWindowDimensions();
  const maxContentWidth = Platform.OS === 'web' ? 1200 : 600;
  const tableWidth = Math.min(windowWidth, maxContentWidth);
  const isCompactTable = windowWidth < 430 || PixelRatio.getFontScale() > 1;
  const isNarrowTable = windowWidth < 380;
  const isMobileTable = windowWidth <= 600;
  const tableSideInset = isMobileTable ? 8 : 16;
  const positionColumnWidth = isNarrowTable ? 20 : isCompactTable ? 26 : 30;
  const statisticColumnWidth = isNarrowTable ? 16 : isCompactTable ? 23 : 28;
  const goalsColumnWidth = isNarrowTable ? 30 : isCompactTable ? 38 : 44;
  const goalDifferenceColumnWidth = isNarrowTable ? 20 : isCompactTable ? 26 : 30;
  const pointsColumnWidth = isNarrowTable ? 25 : isCompactTable ? 32 : 36;
  const router = useRouter();
  const params = useLocalSearchParams();
  const rawInitialTab = Array.isArray(params.initialTab)
    ? params.initialTab[0]
    : params.initialTab;
  const rawRestoreScrollY = Array.isArray(params.restoreScrollY)
    ? params.restoreScrollY[0]
    : params.restoreScrollY;
  const [activeTab, setActiveTab] = useState<'calendario' | 'posiciones' | 'bracket'>(
    rawInitialTab === 'POSICIONES' ? 'posiciones' : 'calendario',
  );
  const [partidoDetalleId, setPartidoDetalleId] = useState<number | null>(null);
  const [detallePartidoCargado, setDetallePartidoCargado] =
    useState<DetallePartido | null>(null);
  const [estadisticasJugadoresDetalle, setEstadisticasJugadoresDetalle] =
    useState<EstadisticaJugadorPartido[]>([]);
  const [cargandoDetallePartido, setCargandoDetallePartido] = useState(false);
  const [errorDetallePartido, setErrorDetallePartido] = useState<string | null>(
    null,
  );
  const [errorEstadisticasJugadoresDetalle, setErrorEstadisticasJugadoresDetalle] =
    useState<string | null>(null);
  const [pestanaDetallePartido, setPestanaDetallePartido] = useState<
    'jugadas' | 'alineaciones' | 'estadisticas'
  >('jugadas');
  const [pestanaEstadisticasDetalle, setPestanaEstadisticasDetalle] = useState<
    'equipos' | 'jugadores'
  >('equipos');
  const [bracketSubTab, setBracketSubTab] = useState<'repechaje' | 'semifinales' | 'final'>('repechaje');
  const faseInicialBracketAjustada = useRef(false);
  const faseBracketSeleccionadaManualmente = useRef(false);

  const [jornadaSeleccionada, setJornadaSeleccionada] = useState<string>('JORNADA 1');
  const [opcionesJornadas, setOpcionesJornadas] = useState<string[]>(() =>
    crearOpcionesJornadas(),
  );
  const [mostrarSelectorJornadas, setMostrarSelectorJornadas] = useState<boolean>(false);
  const listaJornadasRef = useRef<ScrollViewInstance | null>(null);
  const partidosScrollRef = useRef<ScrollViewInstance | null>(null);
  const posicionesScrollYRef = useRef(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [jornadasTorneoData, setJornadasTorneoData] = useState<JornadaTorneo[]>([]);
  const [partidosTorneoData, setPartidosTorneoData] = useState<PartidoTorneo[]>([]);
  const [tablaPosicionesData, setTablaPosicionesData] = useState<TablaPosicionesRow[]>([]);
  const [errorCalendario, setErrorCalendario] = useState<string | null>(null);
  const [errorPosiciones, setErrorPosiciones] = useState<string | null>(null);

  useEffect(() => {
    if (rawInitialTab !== 'POSICIONES') return;
    const frame = requestAnimationFrame(() => setActiveTab('posiciones'));
    return () => cancelAnimationFrame(frame);
  }, [rawInitialTab]);

  useEffect(() => {
    if (rawInitialTab !== 'POSICIONES' || rawRestoreScrollY === undefined) return;
    const scrollY = Number(rawRestoreScrollY);
    if (!Number.isFinite(scrollY) || scrollY < 0) return;
    if (activeTab !== 'posiciones' || loading) return;

    const frame = requestAnimationFrame(() => {
      partidosScrollRef.current?.scrollTo({ y: scrollY, animated: false });
      posicionesScrollYRef.current = scrollY;
      router.setParams({ initialTab: undefined, restoreScrollY: undefined });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab, loading, rawInitialTab, rawRestoreScrollY, router, tablaPosicionesData.length]);

  useEffect(() => {
    let active = true;

    const cargarDatos = async () => {
      const ahora = new Date();
      setErrorCalendario(null);
      setErrorPosiciones(null);

      const [fixturesResult, jornadasResult] =
        await Promise.allSettled([
        obtenerPartidosTorneo(),
        obtenerJornadasTorneo(),
      ]);

      if (!active) return;

      if (fixturesResult.status === 'fulfilled') {
        setPartidosTorneoData(fixturesResult.value);
        setTablaPosicionesData(
          calcularTablaPosicionesFaseRegular(fixturesResult.value),
        );
        setJornadaSeleccionada(
          obtenerJornadaInicial(
            fixturesResult.value,
            jornadasResult.status === 'fulfilled' ? jornadasResult.value : [],
            ahora,
          ),
        );
      } else {
        console.error('Error al obtener partidos:', fixturesResult.reason);
        setErrorCalendario(
          `No se pudieron cargar los partidos: ${obtenerMensajeError(fixturesResult.reason)}`,
        );
        setErrorPosiciones(
          `No se pudo cargar la tabla: ${obtenerMensajeError(fixturesResult.reason)}`,
        );
      }

      if (jornadasResult.status === 'fulfilled') {
        setJornadasTorneoData(jornadasResult.value);
        setOpcionesJornadas(
          crearOpcionesJornadas(
            jornadasResult.value.map((jornada) => jornada.numero_jornada),
          ),
        );
      } else {
        console.error(
          `Error al consultar jornadas del torneo ${TORNEO_ID}:`,
          jornadasResult.reason,
        );
      }

      setLoading(false);
    };

    void cargarDatos();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (partidoDetalleId === null) return;

    let active = true;
    const cargarDetalle = async () => {
      setCargandoDetallePartido(true);
      setErrorDetallePartido(null);
      setErrorEstadisticasJugadoresDetalle(null);
      setDetallePartidoCargado(null);
      setEstadisticasJugadoresDetalle([]);

      const [detalleResult, jugadoresResult] = await Promise.allSettled([
        getDetallePartido(partidoDetalleId),
        getEstadisticasJugadorPartido(partidoDetalleId),
      ]);
      if (!active) return;

      if (detalleResult.status === 'fulfilled') {
        setDetallePartidoCargado(detalleResult.value);
      } else {
        console.error('Error al cargar el detalle del partido:', detalleResult.reason);
        setErrorDetallePartido(obtenerMensajeError(detalleResult.reason));
      }

      if (jugadoresResult.status === 'fulfilled') {
        setEstadisticasJugadoresDetalle(jugadoresResult.value);
      } else {
        console.error(
          'Error al cargar las estadísticas de jugadores del partido:',
          jugadoresResult.reason,
        );
        setErrorEstadisticasJugadoresDetalle(
          obtenerMensajeError(jugadoresResult.reason),
        );
      }

      setCargandoDetallePartido(false);
    };

    void cargarDetalle();
    return () => {
      active = false;
    };
  }, [partidoDetalleId]);

  useEffect(() => {
    if (loading || faseInicialBracketAjustada.current) return;

    const faseInicial = (['FINAL', 'SEMIFINAL', 'REPECHAJE'] as const).find(
      (fase) =>
        partidosTorneoData.some(
          (partido) => obtenerFaseEliminatoria(partido) === fase,
        ),
    );

    faseInicialBracketAjustada.current = true;
    if (!faseInicial) return;

    const subTabInicial =
      faseInicial === 'FINAL'
        ? 'final'
        : faseInicial === 'SEMIFINAL'
          ? 'semifinales'
          : 'repechaje';
    const frame = requestAnimationFrame(() => {
      if (!faseBracketSeleccionadaManualmente.current) {
        setBracketSubTab(subTabInicial);
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [loading, partidosTorneoData]);

  const seleccionarFaseBracket = (
    fase: 'repechaje' | 'semifinales' | 'final',
  ) => {
    faseBracketSeleccionadaManualmente.current = true;
    setBracketSubTab(fase);
  };

  const seleccionarJornada = (jornada: string) => {
    setJornadaSeleccionada(jornada);
    setMostrarSelectorJornadas(false);
  };

  const resultadoCalendario = crearResultadoCalendario(
    partidosTorneoData,
    jornadaSeleccionada,
  );
  const partidosCalendarioData = resultadoCalendario.grupos;
  const partidoEnVivo = resultadoCalendario.hayPartidoEnVivo;
  const playoffsDisponibles = estanCompletadasLasJornadas(
    jornadasTorneoData,
    partidosTorneoData,
    tablaPosicionesData.length,
  );
  const opcionesCalendario = [
    ...opcionesJornadas,
    ...(playoffsDisponibles ||
    partidosTorneoData.some((partido) => obtenerFaseEliminatoria(partido))
      ? OPCIONES_FASE_PLAYOFF.map((opcion) => opcion.label)
      : []),
  ];
  const indiceJornadaSeleccionada =
    opcionesCalendario.indexOf(jornadaSeleccionada);
  const bracketData = calcularBracketEnVivo(
    tablaPosicionesData,
    partidosTorneoData,
  );
  const partidoDetalle = partidosTorneoData.find(
    (partido) =>
      normalizarIdDetalle(partido.id) ===
      normalizarIdDetalle(partidoDetalleId),
  ) ?? null;
  const equipoLocalIdDetalle = normalizarIdDetalle(
    partidoDetalle?.equipo_local_id,
  );
  const equipoVisitanteIdDetalle = normalizarIdDetalle(
    partidoDetalle?.equipo_visitante_id,
  );
  const estadisticasLocalesDetalle =
    detallePartidoCargado?.estadisticasEquipos.find(
      (estadistica) => {
        const equipoId = normalizarIdDetalle(estadistica.equipo_id);
        return equipoId !== null
          ? equipoId === equipoLocalIdDetalle
          : normalizarLadoDetalle(estadistica.lado) === 'LOCAL';
      },
    ) ?? null;
  const estadisticasVisitantesDetalle =
    detallePartidoCargado?.estadisticasEquipos.find(
      (estadistica) => {
        const equipoId = normalizarIdDetalle(estadistica.equipo_id);
        return equipoId !== null
          ? equipoId === equipoVisitanteIdDetalle
          : normalizarLadoDetalle(estadistica.lado) === 'VISITANTE';
      },
    ) ?? null;
  const goleadoresPartidoDetalle = estadisticasJugadoresDetalle.filter(
    (jugador) => jugador.goles > 0,
  );
  const estadoPartidoDetalle = normalizarEtiqueta(partidoDetalle?.estado);
  const partidoDetalleFinalizado = [
    'FINALIZADO',
    'FINALIZADA',
    'FINISHED',
    'FT',
  ].includes(estadoPartidoDetalle);
  const partidoDetalleProgramado =
    estadoPartidoDetalle === 'PROGRAMADO' ||
    estadoPartidoDetalle === 'PENDIENTE' ||
    !estadoPartidoDetalle;
  const etiquetaEstadoPartidoDetalle = partidoDetalleFinalizado
    ? 'FINAL'
    : estadoPartidoDetalle || 'PROGRAMADO';
  const errorEventosDetalle =
    errorDetallePartido ?? detallePartidoCargado?.errores.eventos ?? null;
  const errorAlineacionesDetalle =
    errorDetallePartido ?? detallePartidoCargado?.errores.alineaciones ?? null;
  const errorEstadisticasEquiposDetalle =
    errorDetallePartido ??
    detallePartidoCargado?.errores.estadisticasEquipos ??
    null;
  const errorNombresJugadoresDetalle =
    detallePartidoCargado?.errores.nombresJugadores ?? null;
  const eventosPartidoDetalle: EventoTimelinePartido[] = (
    detallePartidoCargado?.eventos ?? []
  ).map((evento) => {
    const descripcion = [
      evento.jugadorNombre,
      evento.descripcion &&
      normalizarEtiqueta(evento.descripcion) !== normalizarEtiqueta(evento.tipo)
        ? evento.descripcion
        : null,
    ]
      .filter((parte): parte is string => Boolean(parte))
      .join(' · ');
    return {
      id: evento.id,
      minuto: evento.minuto,
      minutoAdicional: evento.minutoAdicional,
      titulo: evento.tipo ?? 'EVENTO',
      descripcion: descripcion || null,
    };
  });

  const renderSerieBracket = (serie: SerieBracket, esFinal = false) => (
    <View
      key={serie.id}
      style={esFinal ? styles.matchNodeCardFinal : styles.matchNodeCard}
    >
      {[serie.equipoMejor, serie.equipoPeor].map((equipo, index) => {
        const clasificado =
          serie.ganador !== null &&
          serie.ganador.equipo_id === equipo.equipo_id;

        return (
          <View
            key={equipo.distintivo + equipo.nombre}
            style={
              clasificado ? styles.nodeTeamAdvancingContainer : undefined
            }
          >
            <View style={styles.nodeTeamRow}>
              <View style={styles.nodeTeamInfo}>
                <Text
                  style={esFinal ? styles.nodePosBadgeFinal : styles.nodePosBadge}
                  numberOfLines={1}
                >
                  {equipo.distintivo}
                </Text>
                <Image
                  source={{ uri: equipo.escudo_url }}
                  style={styles.nodeEscudoGrande}
                  resizeMode="contain"
                />
                <Text
                  style={
                    esFinal
                      ? styles.nodeTeamNameFinalGrande
                      : styles.nodeTeamNameGrande
                  }
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {equipo.nombre}
                </Text>
              </View>
              <Text
                style={
                  esFinal ? styles.nodeScoreFinalGrande : styles.nodeScoreGrande
                }
              >
                {(index === 0 ? serie.globalMejor : serie.globalPeor) ?? '-'}
              </Text>
            </View>
            {clasificado && serie.mensajeAvance && (
              <Text style={styles.nodeAdvanceMessage}>
                {serie.mensajeAvance}
              </Text>
            )}
          </View>
        );
      })}
      <View style={esFinal ? styles.nodeDividerFinal : styles.nodeDivider} />
    </View>
  );

  return (
    <SafeAreaView
      nativeID="liga-scrollbar-partidos"
      style={styles.safeArea}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <ScrollView
        ref={partidosScrollRef}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        onScroll={(event) => {
          posicionesScrollYRef.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
      >
        <View style={[styles.contentWrapper, { maxWidth: maxContentWidth }]}>
          
          <View style={styles.header}>
            <Image source={{ uri: LOGO_LIGA_URL }} style={styles.leagueLogo} resizeMode="contain" />
            <Text style={styles.headerTitle}>
              {activeTab === 'calendario' && 'CALENDARIO'}
              {activeTab === 'posiciones' && 'POSICIONES'}
              {activeTab === 'bracket' && 'BRACKET'}
            </Text>
          </View>

          <View style={styles.institutionalBannerContainer}>
            <Image source={{ uri: BANNER_UNIDOS_URL }} style={styles.institutionalBannerImage} resizeMode="contain" />
          </View>

          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[styles.tabButton, activeTab === 'calendario' && styles.activeTabButton]}
              onPress={() => setActiveTab('calendario')}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, activeTab === 'calendario' && styles.activeTabText]}>CALENDARIO</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabButton, activeTab === 'posiciones' && styles.activeTabButton]}
              onPress={() => setActiveTab('posiciones')}
              activeOpacity={0.8}
            >
              <View style={styles.tabPosicionesRow}>
                <Text style={[styles.tabText, activeTab === 'posiciones' && styles.activeTabText]}>POSICIONES</Text>
                {partidoEnVivo && <View style={styles.enVivoDot} />}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabButton, activeTab === 'bracket' && styles.activeTabButton]}
              onPress={() => setActiveTab('bracket')}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, activeTab === 'bracket' && styles.activeTabText]}>BRACKET</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.contentContainer}>
            
            {activeTab === 'calendario' && (
              <View style={styles.calendarioWrapper}>
                <TouchableOpacity
                  style={styles.jornadaSelectorButton}
                  activeOpacity={0.8}
                  onPress={() => setMostrarSelectorJornadas(!mostrarSelectorJornadas)}
                >
                  <Text style={styles.jornadaSelectorText}>{jornadaSeleccionada}</Text>
                  <Ionicons name={mostrarSelectorJornadas ? 'chevron-up' : 'chevron-down'} size={18} color={colors.text} style={{ marginLeft: 8 }} />
                </TouchableOpacity>

                {mostrarSelectorJornadas && (
                  <View style={styles.dropdownContainer}>
                    <ScrollView
                      ref={listaJornadasRef}
                      onContentSizeChange={() => {
                        if (indiceJornadaSeleccionada >= 0) {
                          listaJornadasRef.current?.scrollTo({
                            y: Math.max(
                              0,
                              indiceJornadaSeleccionada *
                                ALTURA_OPCION_JORNADA -
                                (220 - ALTURA_OPCION_JORNADA) / 2,
                            ),
                            animated: false,
                          });
                        }
                      }}
                      nestedScrollEnabled
                      style={{ maxHeight: 220 }}
                      showsVerticalScrollIndicator={true}
                    >
                      {opcionesCalendario.map((opcion) => (
                        <TouchableOpacity
                          key={opcion}
                          style={[styles.dropdownItem, jornadaSeleccionada === opcion && styles.dropdownItemActive]}
                          onPress={() => seleccionarJornada(opcion)}
                        >
                          <Text style={[styles.dropdownText, jornadaSeleccionada === opcion && styles.dropdownTextActive]}>{opcion}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}

                {loading ? (
                  <View style={styles.emptyContainer}>
                    <ActivityIndicator size="large" color="#2563eb" />
                  </View>
                ) : errorCalendario ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>{errorCalendario}</Text>
                  </View>
                ) : partidosCalendarioData.length > 0 && partidosCalendarioData[0].partidos.length > 0 ? (
                  partidosCalendarioData.map((grupoDia, indexDia) => (
                    <View key={indexDia} style={styles.diaGrupoContainer}>
                      <View style={styles.diaHeaderBox}>
                        <Text style={styles.diaHeaderText}>{grupoDia.dia}</Text>
                      </View>
                      {grupoDia.partidos.map((partido) => (
                        <TouchableOpacity
                          key={partido.id}
                          style={styles.partidoCard}
                          activeOpacity={0.75}
                          accessibilityRole="button"
                          accessibilityLabel={`Ver detalle de ${partido.localAbre} contra ${partido.visitanteAbre}`}
                          onPress={() => {
                            setPestanaDetallePartido('jugadas');
                            setPartidoDetalleId(partido.id);
                          }}
                        >
                          <View style={styles.equipoContainerLeft}>
                            <Text
                              style={[
                                styles.equipoAbre,
                                styles.siglaLocal,
                                { textAlign: 'right' },
                              ]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {partido.localAbre}
                            </Text>
                            <View
                              style={[
                                styles.escudoEquipoContainer,
                                styles.escudoLocalContainer,
                              ]}
                            >
                              <Image
                                source={{ uri: partido.localEscudo }}
                                style={styles.escudoEquipoGrande}
                                resizeMode="contain"
                              />
                            </View>
                          </View>
                          <View style={styles.marcadorBox}>
                            {partido.horaProgramada ? (
                              <Text
                                style={[
                                  styles.golesTextGrande,
                                  { width: 82 },
                                ]}
                              >
                                {partido.horaProgramada}
                              </Text>
                            ) : (
                              <>
                                <Text style={styles.golesTextGrande}>
                                  {partido.localGoles}
                                </Text>
                                <Text style={styles.guionText}>-</Text>
                                <Text style={styles.golesTextGrande}>
                                  {partido.visitanteGoles}
                                </Text>
                              </>
                            )}
                          </View>
                          <View style={styles.equipoContainerRight}>
                            <View
                              style={[
                                styles.escudoEquipoContainer,
                                styles.escudoVisitanteContainer,
                              ]}
                            >
                              <Image
                                source={{ uri: partido.visitanteEscudo }}
                                style={styles.escudoEquipoGrande}
                                resizeMode="contain"
                              />
                            </View>
                            <Text
                              style={[
                                styles.equipoAbre,
                                styles.siglaVisitante,
                                { textAlign: 'left' },
                              ]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {partido.visitanteAbre}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ))
                ) : (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No hay partidos programados para {jornadaSeleccionada}</Text>
                  </View>
                )}
              </View>
            )}

            {activeTab === 'posiciones' && (
              <View
                style={[
                  styles.posicionesWrapper,
                  {
                    width: tableWidth - (isMobileTable ? 16 : 0),
                    marginLeft: -tableSideInset,
                    marginRight: -tableSideInset,
                  },
                ]}
              >
                {partidoEnVivo && (
                  <View style={styles.tablaEnVivoRow}>
                    <View style={styles.enVivoDotGreen} />
                    <Text style={styles.tablaEnVivoText}>tabla en vivo</Text>
                  </View>
                )}

                <View
                  style={[
                    styles.tableHeaderRowRef,
                    { paddingHorizontal: isCompactTable ? 0 : 8 },
                    windowWidth <= 600 && {
                      borderTopLeftRadius: 0,
                      borderTopRightRadius: 0,
                    },
                  ]}
                >
                  <Text style={[styles.thTextRef, { width: positionColumnWidth, fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>Pos</Text>
                  <Text style={[styles.thTextRef, { flex: 1, fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>Equipo</Text>
                  <Text style={[styles.thTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>J</Text>
                  <Text style={[styles.thTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>V</Text>
                  <Text style={[styles.thTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>E</Text>
                  <Text style={[styles.thTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>P</Text>
                  <Text style={[styles.thTextRef, { width: goalsColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>Goles</Text>
                  <Text style={[styles.thTextRef, { width: goalDifferenceColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>DG</Text>
                  <Text style={[styles.thTextRef, { width: pointsColumnWidth, textAlign: 'right', fontSize: isCompactTable ? 10 : 11 }]} maxFontSizeMultiplier={1.15}>Pts</Text>
                </View>

                {loading ? (
                  <View style={styles.emptyContainer}>
                    <ActivityIndicator size="large" color="#2563eb" />
                  </View>
                ) : errorPosiciones ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>{errorPosiciones}</Text>
                  </View>
                ) : tablaPosicionesData.length > 0 ? (
                  tablaPosicionesData.map((equipo, index) => {
                    const pos = equipo.posicion || index + 1;
                    let indicatorColor = 'transparent';
                    if (pos === 1 || pos === 2) {
                      indicatorColor = '#3b82f6';
                    } else if (pos >= 3 && pos <= 6) {
                      indicatorColor = '#f59e0b';
                    } else if (pos === 12) {
                      indicatorColor = '#ef4444';
                    }

                    return (
                      <View key={equipo.equipo_id || index} style={[styles.tableRowItemRef, { borderLeftColor: indicatorColor, borderLeftWidth: indicatorColor !== 'transparent' ? 4 : 1, paddingHorizontal: isCompactTable ? 0 : 8 }]}>
                        <View style={{ width: positionColumnWidth, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={[styles.tdPosTextRef, { fontSize: isCompactTable ? 14 : 16 }]} maxFontSizeMultiplier={1.15}>{pos}</Text>
                        </View>
                        
                        <TouchableOpacity
                          style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: isNarrowTable ? 1 : isCompactTable ? 4 : 10, paddingRight: 0 }}
                          activeOpacity={0.75}
                          onPress={() =>
                            router.push({
                              pathname: '/(tabs)/equipos',
                              params: {
                                id: String(equipo.equipo_id),
                                from: 'posiciones',
                                scrollY: String(posicionesScrollYRef.current),
                              },
                            })
                          }
                        >
                          <Image
                            source={{ uri: equipo.escudo_url }}
                            style={[
                              styles.tablaEscudoRef,
                              isCompactTable && {
                                width: isNarrowTable ? 18 : 24,
                                height: isNarrowTable ? 18 : 24,
                              },
                            ]}
                            resizeMode="contain"
                          />
                          <Text
                            style={[styles.tdTeamNameRef, { minWidth: 0 }]}
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.15}
                            ellipsizeMode="tail"
                          >
                            {obtenerNombreCortoEquipo(equipo.equipo_id, equipo.nombre)}
                          </Text>
                        </TouchableOpacity>

                        <Text style={[styles.tdCellTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 11 : 13 }]} maxFontSizeMultiplier={1.15}>{equipo.j ?? 0}</Text>
                        <Text style={[styles.tdCellTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 11 : 13 }]} maxFontSizeMultiplier={1.15}>{equipo.v ?? 0}</Text>
                        <Text style={[styles.tdCellTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 11 : 13 }]} maxFontSizeMultiplier={1.15}>{equipo.e ?? 0}</Text>
                        <Text style={[styles.tdCellTextRef, { width: statisticColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 11 : 13 }]} maxFontSizeMultiplier={1.15}>{equipo.p ?? 0}</Text>
                        <Text style={[styles.tdCellTextRef, { width: goalsColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 10 : 12 }]} maxFontSizeMultiplier={1.15}>{equipo.gf ?? 0}:{equipo.gc ?? 0}</Text>
                        <Text style={[styles.tdCellTextRef, { width: goalDifferenceColumnWidth, textAlign: 'center', fontSize: isCompactTable ? 11 : 13 }]} maxFontSizeMultiplier={1.15}>{equipo.dg ?? 0}</Text>
                        <Text style={[styles.tdPointsTextRef, { width: pointsColumnWidth, textAlign: 'right', fontSize: isCompactTable ? 14 : 16 }]} maxFontSizeMultiplier={1.15}>{equipo.pts ?? 0}</Text>
                      </View>
                    );
                  })
                ) : (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>No hay datos en la tabla de posiciones</Text>
                  </View>
                )}

                <View style={styles.legendContainer}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColorBox, { backgroundColor: '#3b82f6' }]} />
                    <Text style={styles.legendText}>Semifinales (1° - 2°)</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColorBox, { backgroundColor: '#f59e0b' }]} />
                    <Text style={styles.legendText}>Repechaje (3° - 6°)</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendColorBox, { backgroundColor: '#ef4444' }]} />
                    <Text style={styles.legendText}>Descenso (12°)</Text>
                  </View>
                </View>

              </View>
            )}

            {activeTab === 'bracket' && (
              <View style={styles.bracketWrapper}>
                
                <View style={styles.subTabContainer}>
                  <TouchableOpacity
                    style={[styles.subTabButton, bracketSubTab === 'repechaje' && styles.activeSubTabButton]}
                    onPress={() => seleccionarFaseBracket('repechaje')}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.subTabText, bracketSubTab === 'repechaje' && styles.activeSubTabText]}>Repechaje</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.subTabButton, bracketSubTab === 'semifinales' && styles.activeSubTabButton]}
                    onPress={() => seleccionarFaseBracket('semifinales')}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.subTabText, bracketSubTab === 'semifinales' && styles.activeSubTabText]}>Semifinales</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.subTabButton, bracketSubTab === 'final' && styles.activeSubTabButton]}
                    onPress={() => seleccionarFaseBracket('final')}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.subTabText, bracketSubTab === 'final' && styles.activeSubTabText]}>Gran Final</Text>
                  </TouchableOpacity>
                </View>

                {bracketSubTab === 'repechaje' && (
                  <View style={styles.bracketPhaseContainer}>
                    <Text style={styles.phaseDateLabel}>IDA Y VUELTA (3° AL 6°)</Text>
                    {bracketData.repechaje.length > 0 ? (
                      bracketData.repechaje.map((serie) =>
                        renderSerieBracket(serie),
                      )
                    ) : (
                      <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>
                          {loading
                            ? 'Cargando datos de la tabla...'
                            : errorPosiciones ?? 'Esperando datos de la tabla general...'}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {bracketSubTab === 'semifinales' && (
                  <View style={styles.bracketPhaseContainer}>
                    <Text style={styles.phaseDateLabel}>1° y 2° vs Ganadores de Repechaje</Text>
                    {bracketData.semis.length > 0 ? (
                      bracketData.semis.map((serie) =>
                        renderSerieBracket(serie),
                      )
                    ) : (
                      <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>
                          {loading
                            ? 'Cargando datos de la tabla...'
                            : errorPosiciones ?? 'Esperando definición de semifinales...'}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {bracketSubTab === 'final' && (
                  <View style={styles.bracketPhaseContainer}>
                    <Text style={styles.phaseDateLabel}>Definición por el Título</Text>
                    {bracketData.final.length > 0 ? (
                      bracketData.final.map((serie) =>
                        renderSerieBracket(serie, true),
                      )
                    ) : (
                      <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>
                          {loading
                            ? 'Cargando datos de la tabla...'
                            : errorPosiciones ?? 'Gran Final pendiente de definir'}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

              </View>
            )}

          </View>

        </View>
      </ScrollView>

      <Modal
        animationType="slide"
        backdropColor="#031336"
        onRequestClose={() => setPartidoDetalleId(null)}
        presentationStyle="fullScreen"
        visible={partidoDetalleId !== null}
      >
        {partidoDetalle && (
          <SafeAreaView
            style={styles.matchDetailScreen}
            edges={['top', 'left', 'right']}
          >
            <StatusBar style="light" />
            <View style={styles.matchDetailTopBar}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Volver al calendario"
                onPress={() => setPartidoDetalleId(null)}
                style={styles.matchDetailBackButton}
              >
                <Ionicons name="chevron-back" size={22} color="#ffffff" />
                <Text style={styles.matchDetailBackText}>Volver</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.matchDetailContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.matchDetailScoreboard}>
                <View style={styles.matchDetailMainRow}>
                  <View style={styles.matchDetailTeam}>
                    <Image
                      source={{
                        uri: partidoDetalle.local?.escudo_url || LOGO_LIGA_URL,
                      }}
                      style={styles.matchDetailTeamLogo}
                      resizeMode="contain"
                    />
                    <Text style={styles.matchDetailTeamCode} numberOfLines={1}>
                      {obtenerSiglasEquipo(
                        partidoDetalle.equipo_local_id,
                        partidoDetalle.local?.nombre,
                      ) || 'LOC'}
                    </Text>
                  </View>

                  <View style={styles.matchDetailScore}>
                    <View style={styles.matchDetailScoreRow}>
                      <Text style={styles.matchDetailScoreText}>
                        {partidoDetalleProgramado
                          ? '--'
                          : partidoDetalle.goles_local ?? '--'}
                      </Text>
                      <Text style={styles.matchDetailScoreDivider}>-</Text>
                      <Text style={styles.matchDetailScoreText}>
                        {partidoDetalleProgramado
                          ? '--'
                          : partidoDetalle.goles_visitante ?? '--'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.matchDetailStatusBadge,
                        partidoDetalleFinalizado &&
                          styles.matchDetailStatusFinal,
                        estadoPartidoDetalle === 'EN JUEGO' &&
                          styles.matchDetailStatusLive,
                      ]}
                    >
                      <Text style={styles.matchDetailStatusText}>
                        {etiquetaEstadoPartidoDetalle}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.matchDetailTeam}>
                    <Image
                      source={{
                        uri:
                          partidoDetalle.visitante?.escudo_url ||
                          LOGO_LIGA_URL,
                      }}
                      style={styles.matchDetailTeamLogo}
                      resizeMode="contain"
                    />
                    <Text style={styles.matchDetailTeamCode} numberOfLines={1}>
                      {obtenerSiglasEquipo(
                        partidoDetalle.equipo_visitante_id,
                        partidoDetalle.visitante?.nombre,
                      ) || 'VIS'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.matchDetailDate}>
                  {obtenerFechaPartidoLocal(partidoDetalle.fecha_partido)
                    ?.encabezado ??
                    `Jornada ${partidoDetalle.jornadas.numero_jornada}`}
                  {obtenerHoraPartidoHonduras(partidoDetalle.fecha_partido)
                    ? ` · ${obtenerHoraPartidoHonduras(partidoDetalle.fecha_partido)}`
                    : ''}
                </Text>
              </View>

              <View style={styles.matchDetailScorers}>
                <Text style={styles.matchDetailSectionTitle}>GOLEADORES</Text>
                {cargandoDetallePartido ? (
                  <ActivityIndicator size="small" color="#60a5fa" />
                ) : errorDetallePartido ? (
                  <Text style={styles.matchDetailEmptyText}>
                    {errorDetallePartido}
                  </Text>
                ) : goleadoresPartidoDetalle.length > 0 ? (
                  goleadoresPartidoDetalle.map((jugador) => (
                    <Text
                      key={`${jugador.equipo_id}-${jugador.jugador_id}`}
                      style={styles.matchDetailScorerText}
                    >
                      {jugador.jugador_nombre}
                      {jugador.goles > 1 ? ` · ${jugador.goles}` : ''}
                    </Text>
                  ))
                ) : (
                  <Text style={styles.matchDetailEmptyText}>
                    No hay goleadores registrados para este partido.
                  </Text>
                )}
              </View>

              <View style={styles.matchDetailTabs}>
                {([
                  ['jugadas', 'JUGADAS'],
                  ['alineaciones', 'ALINEACIONES'],
                  ['estadisticas', 'ESTADÍSTICAS'],
                ] as const).map(([tab, label]) => (
                  <TouchableOpacity
                    key={tab}
                    accessibilityRole="tab"
                    accessibilityState={{
                      selected: pestanaDetallePartido === tab,
                    }}
                    onPress={() => setPestanaDetallePartido(tab)}
                    style={[
                      styles.matchDetailTab,
                      pestanaDetallePartido === tab &&
                        styles.matchDetailTabActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.matchDetailTabText,
                        pestanaDetallePartido === tab &&
                          styles.matchDetailTabTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {pestanaDetallePartido === 'jugadas' ? (
                <View style={styles.matchDetailPanel}>
                  <Text style={styles.matchDetailSectionTitle}>
                    LÍNEA DE TIEMPO
                  </Text>
                  {cargandoDetallePartido ? (
                    <ActivityIndicator size="small" color="#60a5fa" />
                  ) : errorEventosDetalle ? (
                    <Text style={styles.matchDetailEmptyText}>
                      {errorEventosDetalle}
                    </Text>
                  ) : null}
                  {!cargandoDetallePartido && !errorEventosDetalle && (
                  <>
                  {errorNombresJugadoresDetalle ? (
                    <Text style={styles.matchDetailEmptyText}>
                      No se pudieron resolver todos los nombres oficiales: {errorNombresJugadoresDetalle}
                    </Text>
                  ) : null}
                  <View style={styles.matchTimeline}>
                    <View style={styles.matchTimelineTrack} />
                    {!partidoDetalleProgramado && (
                      <View style={styles.matchTimelineEvent}>
                        <View style={styles.matchTimelineMilestone}>
                          <Ionicons
                            name="football-outline"
                            size={15}
                            color="#93c5fd"
                          />
                        </View>
                        <View style={styles.matchTimelineEventCopy}>
                          <Text style={styles.matchTimelineEventTitle}>
                            INICIO DE JUEGO
                          </Text>
                          <Text style={styles.matchTimelineEventDescription}>
                            {obtenerHoraPartidoHonduras(
                              partidoDetalle.fecha_partido,
                            ) ?? 'Partido iniciado'}
                          </Text>
                        </View>
                      </View>
                    )}

                    {eventosPartidoDetalle.map((evento) => (
                      <View
                        key={evento.id}
                        style={styles.matchTimelineEvent}
                      >
                        <View style={styles.matchTimelineMinuteCircle}>
                          <Text style={styles.matchTimelineMinuteText}>
                            {evento.minuto ?? '—'}
                            {evento.minuto !== null && evento.minutoAdicional
                              ? `+${evento.minutoAdicional}`
                              : ''}
                            {evento.minuto === null ? '' : "'"}
                          </Text>
                        </View>
                        <View style={styles.matchTimelineEventCopy}>
                          <Text style={styles.matchTimelineEventTitle}>
                            {evento.titulo}
                          </Text>
                          {evento.descripcion && (
                            <Text
                              style={styles.matchTimelineEventDescription}
                            >
                              {evento.descripcion}
                            </Text>
                          )}
                        </View>
                      </View>
                    ))}

                    {eventosPartidoDetalle.length === 0 && (
                      <View style={styles.matchTimelineEmptyEvent}>
                        <View style={styles.matchTimelineMinuteCircle}>
                          <Ionicons
                            name="ellipsis-horizontal"
                            size={15}
                            color="#94a3b8"
                          />
                        </View>
                        <Text style={styles.matchDetailEmptyText}>
                          {partidoDetalleProgramado
                            ? 'Las jugadas aparecerán cuando comience el partido.'
                            : 'No hay jugadas registradas para este partido.'}
                        </Text>
                      </View>
                    )}

                    {partidoDetalleFinalizado && (
                      <View style={styles.matchTimelineEvent}>
                        <View style={styles.matchTimelineMilestone}>
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color="#86efac"
                          />
                        </View>
                        <View style={styles.matchTimelineEventCopy}>
                          <Text style={styles.matchTimelineEventTitle}>
                            FIN DE JUEGO
                          </Text>
                          <Text style={styles.matchTimelineEventDescription}>
                            {etiquetaEstadoPartidoDetalle}
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>
                  </>
                  )}
                </View>
              ) : (
                <View style={styles.matchDetailPanel}>
                  {cargandoDetallePartido ? (
                    <ActivityIndicator size="small" color="#60a5fa" />
                  ) : pestanaDetallePartido === 'alineaciones' &&
                    errorAlineacionesDetalle ? (
                    <Text style={styles.matchDetailEmptyText}>
                      {errorAlineacionesDetalle}
                    </Text>
                  ) : pestanaDetallePartido === 'alineaciones' ? (
                    <>
                      <Text style={styles.matchDetailSectionTitle}>
                        ALINEACIONES
                      </Text>
                      {errorNombresJugadoresDetalle ? (
                        <Text style={styles.matchDetailEmptyText}>
                          No se pudieron resolver todos los nombres oficiales:
                          {' '}{errorNombresJugadoresDetalle}
                        </Text>
                      ) : null}
                      {[{
                        id: partidoDetalle.equipo_local_id,
                        lado: 'LOCAL',
                        nombre: partidoDetalle.local?.nombre ?? 'Local',
                      }, {
                        id: partidoDetalle.equipo_visitante_id,
                        lado: 'VISITANTE',
                        nombre: partidoDetalle.visitante?.nombre ?? 'Visitante',
                      }].map((equipo) => {
                        const jugadores = (detallePartidoCargado?.alineaciones ?? [])
                          .filter((alineacion) => {
                            const equipoId = normalizarIdDetalle(
                              alineacion.equipo_id,
                            );
                            return equipoId !== null
                              ? equipoId === normalizarIdDetalle(equipo.id)
                              : normalizarLadoDetalle(alineacion.lado) ===
                                  equipo.lado;
                          });
                        return (
                          <View
                            key={equipo.id}
                            style={styles.matchDetailTeamStats}
                          >
                            <Text style={styles.matchDetailTeamStatsTitle}>
                              {equipo.nombre}
                            </Text>
                            {jugadores.length > 0 ? (
                              jugadores.map((jugador) => (
                                <View
                                  key={jugador.id}
                                  style={styles.matchDetailDataRow}
                                >
                                  <Text style={styles.matchDetailDataLabel}>
                                    {jugador.dorsal ? `#${jugador.dorsal} ` : ''}
                                    {jugador.nombre}
                                    {jugador.titular === false
                                      ? ' · Suplente'
                                      : ''}
                                  </Text>
                                  <Text style={styles.matchDetailDataValue}>
                                    {jugador.posicion ?? ''}
                                  </Text>
                                </View>
                              ))
                            ) : (
                              <Text style={styles.matchDetailEmptyText}>
                                No hay alineación registrada.
                              </Text>
                            )}
                          </View>
                        );
                      })}
                    </>
                  ) : (
                    <>
                      <View style={styles.matchDetailStatsTabs}>
                        {([
                          ['equipos', 'EQUIPOS'],
                          ['jugadores', 'JUGADORES'],
                        ] as const).map(([tab, etiqueta]) => (
                          <TouchableOpacity
                            key={tab}
                            accessibilityRole="tab"
                            accessibilityState={{
                              selected: pestanaEstadisticasDetalle === tab,
                            }}
                            onPress={() => setPestanaEstadisticasDetalle(tab)}
                            style={[
                              styles.matchDetailStatsTab,
                              pestanaEstadisticasDetalle === tab &&
                                styles.matchDetailStatsTabActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.matchDetailStatsTabText,
                                pestanaEstadisticasDetalle === tab &&
                                  styles.matchDetailStatsTabTextActive,
                              ]}
                            >
                              {etiqueta}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      {pestanaEstadisticasDetalle === 'equipos' ? (
                        errorEstadisticasEquiposDetalle ? (
                          <Text style={styles.matchDetailEmptyText}>
                            {errorEstadisticasEquiposDetalle}
                          </Text>
                        ) : (
                        <>
                          {[{
                            nombre: partidoDetalle.local?.nombre ?? 'Local',
                            estadisticas: estadisticasLocalesDetalle,
                          }, {
                            nombre: partidoDetalle.visitante?.nombre ?? 'Visitante',
                            estadisticas: estadisticasVisitantesDetalle,
                          }].map((equipo) => (
                            <View
                              key={equipo.nombre}
                              style={styles.matchDetailTeamStats}
                            >
                              <Text style={styles.matchDetailTeamStatsTitle}>
                                {equipo.nombre}
                              </Text>
                              {equipo.estadisticas ? (
                                [
                                  ['Posesión', equipo.estadisticas.posesion === null
                                    ? '—'
                                    : `${equipo.estadisticas.posesion}%`],
                                  ['Remates', equipo.estadisticas.remates],
                                  ['A puerta', equipo.estadisticas.remates_a_puerta],
                                  ['Tiros de esquina', equipo.estadisticas.tiros_esquina],
                                  ['Faltas', equipo.estadisticas.faltas],
                                  ['Fueras de juego', equipo.estadisticas.fueras_de_juego],
                                  ['Amarillas', equipo.estadisticas.tarjetas_amarillas],
                                  ['Rojas', equipo.estadisticas.tarjetas_rojas],
                                ].map(([etiqueta, valor]) => (
                                  <View
                                    key={etiqueta}
                                    style={styles.matchDetailDataRow}
                                  >
                                    <Text style={styles.matchDetailDataLabel}>
                                      {etiqueta}
                                    </Text>
                                    <Text style={styles.matchDetailDataValue}>
                                      {valor ?? '—'}
                                    </Text>
                                  </View>
                                ))
                              ) : (
                                <Text style={styles.matchDetailEmptyText}>
                                  No hay estadísticas registradas.
                                </Text>
                              )}
                            </View>
                          ))}
                        </>
                        )
                      ) : errorEstadisticasJugadoresDetalle ? (
                        <Text style={styles.matchDetailEmptyText}>
                          {errorEstadisticasJugadoresDetalle}
                        </Text>
                      ) : estadisticasJugadoresDetalle.length > 0 ? (
                        estadisticasJugadoresDetalle.map((jugador) => (
                          <View
                            key={`${jugador.equipo_id}-${jugador.jugador_id}`}
                            style={styles.matchDetailPlayerStatsRow}
                          >
                            <View style={styles.matchDetailPlayerStatsCopy}>
                              <Text style={styles.matchDetailDataLabel}>
                                {jugador.jugador_nombre}
                              </Text>
                              <Text style={styles.matchDetailPlayerTeam}>
                                {jugador.equipo}
                              </Text>
                            </View>
                            <Text style={styles.matchDetailDataValue}>
                              {`G ${jugador.goles} · A ${jugador.amarillas} · R ${jugador.rojas}`}
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text style={styles.matchDetailEmptyText}>
                          No hay estadísticas de jugadores registradas.
                        </Text>
                      )}
                    </>
                  )}
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#030814', paddingTop: Platform.OS === 'android' ? 32 : 8 },
  container: { paddingBottom: 40, alignItems: 'center' },
  contentWrapper: {
    width: '100%',
    paddingHorizontal: 16,
  },
  header: { alignItems: 'center', paddingTop: 4, paddingBottom: 12 },
  leagueLogo: { width: 140, height: 60, marginBottom: 4 },
  headerTitle: { color: '#ffffff', fontSize: 22, fontWeight: '900', letterSpacing: 1 },

  institutionalBannerContainer: {
    marginTop: 4, height: 100, borderRadius: 10, overflow: 'hidden',
    backgroundColor: '#000000', borderWidth: 1, borderColor: '#1e293b',
    justifyContent: 'center', alignItems: 'center',
  },
  institutionalBannerImage: { width: '100%', height: '100%' },

  tabContainer: {
    flexDirection: 'row', backgroundColor: '#0f172a', borderRadius: 12, padding: 4,
    marginTop: 16, borderWidth: 1, borderColor: '#1e293b',
  },
  tabButton: { flex: 1, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  activeTabButton: { backgroundColor: '#2563eb' },
  tabText: { color: '#94a3b8', fontSize: 11, fontWeight: 'bold' },
  activeTabText: { color: '#ffffff' },
  tabPosicionesRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  enVivoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22c55e' },

  contentContainer: { marginTop: 20, width: '100%' },

  calendarioWrapper: { width: '100%' },
  jornadaSelectorButton: {
    flexDirection: 'row', backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1,
    borderColor: '#1e293b', paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  jornadaSelectorText: { color: '#ffffff', fontSize: 16, fontWeight: '900', letterSpacing: 1 },
  dropdownContainer: { backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', marginBottom: 16, overflow: 'hidden' },
  dropdownItem: { height: ALTURA_OPCION_JORNADA, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  dropdownItemActive: { backgroundColor: '#2563eb' },
  dropdownText: { color: '#94a3b8', fontSize: 14, fontWeight: 'bold' },
  dropdownTextActive: { color: '#ffffff' },
  diaGrupoContainer: { marginBottom: 16, backgroundColor: '#0f172a', borderRadius: 14, borderWidth: 1, borderColor: '#1e293b', overflow: 'hidden' },
  diaHeaderBox: { backgroundColor: '#131e38', paddingVertical: 8, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  diaHeaderText: { color: '#ffffff', fontSize: 13, fontWeight: '900', letterSpacing: 0.8 },
  partidoCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#18243d' },
  equipoContainerLeft: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flex: 1, minWidth: 0 },
  equipoContainerRight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', flex: 1, minWidth: 0 },
  equipoAbre: { color: '#ffffff', fontSize: 14, fontWeight: '900', letterSpacing: 0.5, flex: 1, flexShrink: 1, minWidth: 0, lineHeight: 17 },
  siglaLocal: { marginRight: 4 },
  siglaVisitante: { marginLeft: 4 },
  escudoEquipoContainer: { width: 40, height: 40, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  escudoLocalContainer: { marginRight: 10 },
  escudoVisitanteContainer: { marginLeft: 10 },
  escudoEquipoGrande: { width: 40, height: 40 },
  golesTextGrande: { color: '#ffffff', fontSize: 18, fontWeight: '900', width: 22, textAlign: 'center' },

  guionText: { color: '#64748b', fontSize: 14, fontWeight: 'bold', width: 8, textAlign: 'center' },
  marcadorBox: { width: 104, flexShrink: 0, flexDirection: 'row', backgroundColor: '#162238', borderRadius: 8, borderWidth: 1, borderColor: '#23324d', paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 6 },

  matchDetailScreen: { flex: 1, backgroundColor: '#031336' },
  matchDetailTopBar: {
    minHeight: 54,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  matchDetailBackButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingRight: 12,
  },
  matchDetailBackText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  matchDetailContent: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingBottom: 36,
  },
  matchDetailScoreboard: {
    backgroundColor: '#0b1c3a',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e355e',
    paddingHorizontal: 14,
    paddingVertical: 22,
    marginBottom: 14,
  },
  matchDetailMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  matchDetailTeam: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 8,
  },
  matchDetailTeamLogo: { width: 56, height: 56 },
  matchDetailTeamCode: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  matchDetailScore: {
    width: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchDetailScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  matchDetailScoreText: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '900',
    minWidth: 32,
    textAlign: 'center',
  },
  matchDetailScoreDivider: { color: '#64748b', fontSize: 24, fontWeight: '700' },
  matchDetailStatusBadge: {
    backgroundColor: '#1d63dc',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  matchDetailStatusFinal: { backgroundColor: '#14532d' },
  matchDetailStatusLive: { backgroundColor: '#991b1b' },
  matchDetailStatusText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  matchDetailDate: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 16,
  },
  matchDetailScorers: {
    backgroundColor: '#0b1c3a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e355e',
    padding: 16,
    marginBottom: 16,
  },
  matchDetailScorerText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  matchDetailSectionTitle: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  matchDetailEmptyText: {
    color: '#94a3b8',
    fontSize: 13,
    lineHeight: 19,
  },
  matchDetailTabs: {
    flexDirection: 'row',
    backgroundColor: '#0b1c3a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e355e',
    padding: 4,
    marginBottom: 16,
  },
  matchDetailTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
    borderRadius: 9,
    paddingHorizontal: 4,
  },
  matchDetailTabActive: { backgroundColor: '#1D63DC' },
  matchDetailTabText: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  matchDetailTabTextActive: { color: '#ffffff' },
  matchDetailPanel: {
    backgroundColor: '#0b1c3a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e355e',
    padding: 16,
    minHeight: 220,
  },
  matchDetailStatsTabs: {
    flexDirection: 'row',
    backgroundColor: '#07162f',
    borderRadius: 10,
    padding: 3,
    marginBottom: 14,
  },
  matchDetailStatsTab: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  matchDetailStatsTabActive: { backgroundColor: '#1D63DC' },
  matchDetailStatsTabText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
  },
  matchDetailStatsTabTextActive: { color: '#ffffff' },
  matchDetailTeamStats: { marginBottom: 18 },
  matchDetailTeamStatsTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    marginBottom: 8,
  },
  matchDetailDataRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e355e',
    paddingVertical: 6,
  },
  matchDetailDataLabel: {
    flex: 1,
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600',
  },
  matchDetailDataValue: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'right',
  },
  matchDetailPlayerStatsRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e355e',
    paddingVertical: 7,
  },
  matchDetailPlayerStatsCopy: { flex: 1 },
  matchDetailPlayerTeam: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 3,
  },
  matchTimeline: { position: 'relative', paddingVertical: 4 },
  matchTimelineTrack: {
    position: 'absolute',
    left: 17,
    top: 20,
    bottom: 20,
    width: 2,
    backgroundColor: '#29446f',
  },
  matchTimelineEvent: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: 12,
  },
  matchTimelineMilestone: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#3b82f6',
    backgroundColor: '#10264a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchTimelineEventCopy: { flex: 1 },
  matchTimelineEventTitle: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  matchTimelineEventDescription: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
  },
  matchTimelineEmptyEvent: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 8,
  },
  matchTimelineMinuteCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#475569',
    backgroundColor: '#15284a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchTimelineMinuteText: {
    color: '#e2e8f0',
    fontSize: 10,
    fontWeight: '900',
  },
  matchDetailPlaceholderPanel: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0b1c3a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e355e',
    padding: 24,
  },

  posicionesWrapper: { width: '100%' },
  tablaEnVivoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12, paddingHorizontal: 4 },
  enVivoDotGreen: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e' },
  tablaEnVivoText: { color: '#22c55e', fontSize: 13, fontWeight: 'bold', textTransform: 'lowercase' },
  
  tableHeaderRowRef: { flexDirection: 'row', backgroundColor: '#0b1329', paddingVertical: 12, paddingHorizontal: 8, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderWidth: 1, borderColor: '#1e293b', alignItems: 'center' },
  thTextRef: { color: '#64748b', fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' },
  
  tableRowItemRef: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0f172a', paddingVertical: 14, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#18243d', borderRightWidth: 1, borderColor: '#1e293b' },
  tdPosTextRef: { color: '#ffffff', fontSize: 16, fontWeight: '900' },
  tablaEscudoRef: { width: 30, height: 30 },
  tdTeamNameRef: { color: '#ffffff', fontSize: 14, fontWeight: 'bold', flex: 1, lineHeight: 18 },
  tdCellTextRef: { color: '#cbd5e1', fontSize: 13, fontWeight: '600' },
  tdPointsTextRef: { color: '#ffffff', fontSize: 16, fontWeight: '900' },

  legendContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
    backgroundColor: '#0f172a',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendColorBox: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  legendText: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: 'bold',
  },

  bracketWrapper: { width: '100%' },
  subTabContainer: {
    flexDirection: 'row', backgroundColor: '#0b1329', borderRadius: 10, padding: 4,
    marginBottom: 14, borderWidth: 1, borderColor: '#1e293b',
  },
  subTabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  activeSubTabButton: { backgroundColor: '#1d4ed8' },
  subTabText: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold' },
  activeSubTabText: { color: '#ffffff' },

  bracketPhaseContainer: { width: '100%', marginBottom: 20 },
  phaseDateLabel: { color: '#64748b', fontSize: 12, fontWeight: 'bold', marginBottom: 10, textTransform: 'uppercase' },

  matchNodeCard: {
    backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b',
    paddingVertical: 12, paddingHorizontal: 14, marginBottom: 10,
  },
  matchNodeCardFinal: {
    backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#2563eb',
    paddingVertical: 14, paddingHorizontal: 14, marginBottom: 10,
  },
  nodeTeamRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  nodeTeamInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 10 },
  nodeTeamAdvancingContainer: {
    backgroundColor: '#123126',
    borderWidth: 1,
    borderColor: '#246b4a',
    borderRadius: 8,
    paddingHorizontal: 8,
    marginVertical: 3,
  },
  nodeAdvanceMessage: {
    color: '#86efac',
    fontSize: 12,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  
  // Insignia o número de posición al lado del escudo en el bracket
  nodePosBadge: {
    color: '#3b82f6',
    fontSize: 13,
    fontWeight: '900',
    backgroundColor: '#162238',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
    textAlign: 'center',
    minWidth: 30,
  },
  nodePosBadgeFinal: {
    color: '#60a5fa',
    fontSize: 13,
    fontWeight: '900',
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
    textAlign: 'center',
    minWidth: 32,
  },

  nodeEscudoGrande: { width: 32, height: 32 },
  nodeTeamNameGrande: { color: '#ffffff', fontSize: 15, fontWeight: 'bold', flex: 1 },
  nodeTeamNameFinalGrande: { color: '#ffffff', fontSize: 16, fontWeight: '900', flex: 1 },
  nodeScoreGrande: { color: '#cbd5e1', fontSize: 17, fontWeight: '900', width: 32, textAlign: 'center' },
  nodeScoreFinalGrande: { color: '#60a5fa', fontSize: 19, fontWeight: '900', width: 32, textAlign: 'center' },
  nodeDivider: { height: 1, backgroundColor: '#18243d', marginVertical: 4 },
  nodeDividerFinal: { height: 1, backgroundColor: '#1e3a8a', marginVertical: 4 },

  emptyContainer: { padding: 30, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#64748b', fontSize: 14, textAlign: 'center', fontWeight: '600' },
});