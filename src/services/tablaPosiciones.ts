import { supabase } from './supabase';

export interface FilaPosicionFaseRegular {
  equipo_id: number;
  posicion: number;
  nombre: string;
  escudo_url: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  j: number;
  v: number;
  e: number;
  p: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
}

interface EquipoPartido {
  nombre: string | null;
  escudo_url: string | null;
}

interface JornadaPartido {
  numero_jornada: number;
  tipo_fase: string | null;
}

interface PartidoClasificacion {
  equipo_local_id: number;
  equipo_visitante_id: number;
  goles_local: number | string | null;
  goles_visitante: number | string | null;
  estado: string | null;
  tipo_enfrentamiento?: string | null;
  jornadas: JornadaPartido | JornadaPartido[] | null;
  local: EquipoPartido | EquipoPartido[] | null;
  visitante: EquipoPartido | EquipoPartido[] | null;
}

interface FilaPartidoClasificacion extends Omit<
  PartidoClasificacion,
  'jornadas' | 'local' | 'visitante'
> {
  jornadas: JornadaPartido | JornadaPartido[];
  local: EquipoPartido | EquipoPartido[] | null;
  visitante: EquipoPartido | EquipoPartido[] | null;
}

const normalizarEtiqueta = (valor: string | null | undefined) =>
  (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .toUpperCase();

const obtenerRelacion = <T,>(relacion: T | T[] | null): T | null =>
  Array.isArray(relacion) ? relacion[0] ?? null : relacion;

const esPartidoFaseRegular = (partido: PartidoClasificacion) => {
  const jornada = obtenerRelacion(partido.jornadas);
  if (
    !jornada ||
    jornada.numero_jornada < 1 ||
    jornada.numero_jornada > 16
  ) {
    return false;
  }

  const fase = normalizarEtiqueta(jornada.tipo_fase);
  const etiquetaPartido = normalizarEtiqueta(partido.tipo_enfrentamiento);
  if (
    /REPECHAJE|SEMIFINAL|\bFINAL\b/.test(`${fase} ${etiquetaPartido}`)
  ) {
    return false;
  }

  return (
    fase.includes('CLASIFICATORIA') ||
    fase.includes('REGULAR') ||
    !fase
  );
};

const leerGoles = (valor: number | string | null) => {
  if (valor === null || valor === '') return null;
  const goles = Number(valor);
  return Number.isFinite(goles) && goles >= 0 ? goles : null;
};

const PARTIDOS_FINALIZADOS = new Set([
  'FINALIZADO',
  'FINALIZADA',
  'FINISHED',
  'FT',
]);

export const calcularTablaPosicionesFaseRegular = (
  partidos: readonly PartidoClasificacion[],
): FilaPosicionFaseRegular[] => {
  const equipos = new Map<number, FilaPosicionFaseRegular>();
  const obtenerEquipo = (
    id: number,
    equipo: EquipoPartido | EquipoPartido[] | null,
  ) => {
    let fila = equipos.get(id);
    const relacion = obtenerRelacion(equipo);
    if (!fila) {
      fila = {
        equipo_id: id,
        posicion: 0,
        nombre: relacion?.nombre ?? '',
        escudo_url: relacion?.escudo_url ?? '',
        pj: 0,
        pg: 0,
        pe: 0,
        pp: 0,
        j: 0,
        v: 0,
        e: 0,
        p: 0,
        gf: 0,
        gc: 0,
        dg: 0,
        pts: 0,
      };
      equipos.set(id, fila);
    } else {
      if (!fila.nombre && relacion?.nombre) fila.nombre = relacion.nombre;
      if (!fila.escudo_url && relacion?.escudo_url) {
        fila.escudo_url = relacion.escudo_url;
      }
    }
    return fila;
  };

  partidos.forEach((partido) => {
    if (!esPartidoFaseRegular(partido)) return;

    const local = obtenerEquipo(partido.equipo_local_id, partido.local);
    const visitante = obtenerEquipo(
      partido.equipo_visitante_id,
      partido.visitante,
    );
    if (
      !PARTIDOS_FINALIZADOS.has(normalizarEtiqueta(partido.estado))
    ) {
      return;
    }

    const golesLocal = leerGoles(partido.goles_local);
    const golesVisitante = leerGoles(partido.goles_visitante);
    if (golesLocal === null || golesVisitante === null) return;

    local.pj += 1;
    visitante.pj += 1;
    local.gf += golesLocal;
    local.gc += golesVisitante;
    visitante.gf += golesVisitante;
    visitante.gc += golesLocal;

    if (golesLocal > golesVisitante) {
      local.pg += 1;
      local.pts += 3;
      visitante.pp += 1;
    } else if (golesLocal < golesVisitante) {
      visitante.pg += 1;
      visitante.pts += 3;
      local.pp += 1;
    } else {
      local.pe += 1;
      local.pts += 1;
      visitante.pe += 1;
      visitante.pts += 1;
    }
  });

  return Array.from(equipos.values())
    .map((equipo) => ({
      ...equipo,
      dg: equipo.gf - equipo.gc,
      j: equipo.pj,
      v: equipo.pg,
      e: equipo.pe,
      p: equipo.pp,
    }))
    .sort(
      (a, b) =>
        b.pts - a.pts ||
        b.dg - a.dg ||
        b.gf - a.gf ||
        b.pg - a.pg ||
        a.nombre.localeCompare(b.nombre),
    )
    .map((equipo, index) => ({ ...equipo, posicion: index + 1 }));
};

export const obtenerTablaPosicionesFaseRegular = async (
  torneoId = 1,
) => {
  const { data, error } = await supabase
    .from('partidos')
    .select(`
      equipo_local_id,
      equipo_visitante_id,
      goles_local,
      goles_visitante,
      estado,
      tipo_enfrentamiento,
      jornadas!inner(numero_jornada, tipo_fase, torneo_id),
      local:equipos!equipo_local_id(nombre, escudo_url),
      visitante:equipos!equipo_visitante_id(nombre, escudo_url)
    `)
    .eq('jornadas.torneo_id', torneoId);

  if (error) throw error;
  const partidos = ((data ?? []) as FilaPartidoClasificacion[]).map(
    (partido) => {
      const jornada = obtenerRelacion(partido.jornadas);
      if (!jornada) {
        throw new Error(
          'Hay un partido de clasificación sin una jornada asociada.',
        );
      }
      return {
        ...partido,
        jornadas: jornada,
        local: obtenerRelacion(partido.local),
        visitante: obtenerRelacion(partido.visitante),
      };
    },
  );

  return calcularTablaPosicionesFaseRegular(partidos);
};
