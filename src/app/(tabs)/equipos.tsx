import { FontAwesome5 } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  FlatList,
  Image,
  Linking,
  PixelRatio,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FotoJugador } from '../../components/FotoJugador';
import { useApp } from '../../context/AppContext';
import { useThemeContext, useThemedStyles } from '../../context/ThemeContext';
import {
  calcularMetricasEquipos,
  calcularResultadosEquipo,
  type PartidoEstadistica,
} from '../../services/metricasEquipos';
import {
  CATEGORIAS_TOP_JUGADORES,
  obtenerTopDiezJugadoresPorCategoria,
  type CategoriaTopJugadorId,
  type JugadorEstadisticaRanking,
} from '../../services/rankingJugadores';
import { supabase } from '../../services/supabase';
import { obtenerTablaPosicionesFaseRegular } from '../../services/tablaPosiciones';
import { obtenerSiglasEquipo } from '../../utils/siglasEquipos';
import { confirmUserAction, showUserMessage } from '../../utils/userFeedback';

const ESCUDO_PLACEHOLDER = 'https://cdn-icons-png.flaticon.com/512/53/53283.png';
const LOGO_LIGA_URL = 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/hondubet.jpeg'; 
const BANNER_UNIDOS_URL = 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/banners/banner-unidos-por-el-futbol.png';
const TORNEO_ID = 1;

type PosicionPlantilla =
  | 'ENTRENADOR'
  | 'PORTEROS'
  | 'DEFENSAS'
  | 'MEDIOCAMPISTAS'
  | 'DELANTEROS'
  | 'OTROS';

interface JugadorPlantilla {
  id: number | string;
  dorsal?: number | string | null;
  nombre: string | null;
  posicion: string | null;
  foto_url: string | null;
  nacionalidad: string | null;
}

interface SeccionPlantilla {
  titulo: PosicionPlantilla;
  jugadores: JugadorPlantilla[];
}

interface FilaEstadisticaJugadorTop {
  id: number;
  jugador_id: number;
  equipo_id: number;
  goles: number | string | null;
  asistencias: number | string | null;
  generadores: number | string | null;
  porterias_cero: number | string | null;
  minutos_jugados: number | string | null;
  tarjetas_amarillas: number | string | null;
  tarjetas_rojas: number | string | null;
  jugadores:
    | {
        id: number;
        nombre: string | null;
        foto_url: string | null;
        equipo_id: number | null;
      }
    | {
        id: number;
        nombre: string | null;
        foto_url: string | null;
        equipo_id: number | null;
      }[]
    | null;
}

interface CategoriaTopJugadorEquipo {
  id: CategoriaTopJugadorId;
  titulo: string;
  unidad: string;
  puesto: number;
  valor: number;
}

interface JugadorLiderEquipo {
  jugadorId: number;
  nombre: string;
  fotoUrl: string;
  categorias: CategoriaTopJugadorEquipo[];
}

const POSICIONES_PLANTILLA: PosicionPlantilla[] = [
  'ENTRENADOR',
  'PORTEROS',
  'DEFENSAS',
  'MEDIOCAMPISTAS',
  'DELANTEROS',
  'OTROS',
];

const normalizarPosicionPlantilla = (posicion: string | null): PosicionPlantilla => {
  const posicionNormalizada = String(posicion ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (/^(ENTRENADOR(?:ES)?|DIRECTOR(?:ES)? TECNICO(?:S)?|DT)\b/.test(posicionNormalizada)) {
    return 'ENTRENADOR';
  }
  if (/^(PORTERO|ARQUERO|POR|GK)S?\b/.test(posicionNormalizada)) return 'PORTEROS';
  if (/^(DEFENSA|DEFENSOR|LATERAL|CENTRAL|DEF)(?:ES|S)?\b/.test(posicionNormalizada)) {
    return 'DEFENSAS';
  }
  if (/^(DELANTERO|EXTREMO|ATACANTE|DEL|FW|STRIKER)S?\b/.test(posicionNormalizada)) {
    return 'DELANTEROS';
  }
  if (/^(MEDIOCAMPISTA|MEDIO|VOLANTE|CENTROCAMPISTA|MED|MID)S?\b/.test(posicionNormalizada)) {
    return 'MEDIOCAMPISTAS';
  }
  return 'OTROS';
};

const MAPA_SIGLAS: Record<string, string> = {
  'Club Deportivo Olimpia': 'COD',
  'Real Club Deportivo España': 'CRE',
  'Fútbol Club Motagua': 'AFM',
  'Platense Fútbol Club': 'PLA',
  'Lobos de la UPNFM': 'UPN',
  'Club Deportivo Marathón': 'CDM',
  'Olancho Fútbol Club': 'OFC',
  'Club Deportivo Génesis': 'GEN',
  'Juticalpa Fútbol Club': 'JUT',
  'Club Deportivo Choloma': 'CHO',
  'Club Atlético Independiente': 'CAI',
  'Club Deportivo Estrella Roja': 'CER',
};

const URLS_ESCUDOS_PERSONALIZADAS: Record<string, string> = {
  'Fútbol Club Motagua': 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/motagua.png',
  'Club Atlético Independiente': 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/independiente.png',
};

interface EquipoPartido {
  id: number;
  nombre: string | null;
  escudo_url: string | null;
}

interface PartidoCalendario {
  id: number;
  jornada_id: number | null;
  fecha_partido: string | null;
  equipo_local_id: number;
  equipo_visitante_id: number;
  goles_local: number | string | null;
  goles_visitante: number | string | null;
  estado: string | null;
  jornadas: { numero_jornada: number } | { numero_jornada: number }[] | null;
  local: EquipoPartido | EquipoPartido[] | null;
  visitante: EquipoPartido | EquipoPartido[] | null;
}

interface FilaEstadisticaEquipo {
  disparos_porteria: number | string | null;
  tarjetas_amarillas: number | string | null;
  tarjetas_rojas: number | string | null;
  equipos: EquipoPartido | EquipoPartido[] | null;
}

interface PartidoEstadisticaTorneo extends PartidoEstadistica {
  id: number;
  jornada_id: number | null;
  fecha_partido: string | null;
  jornadas:
    | { numero_jornada: number; tipo_fase: string | null }
    | { numero_jornada: number; tipo_fase: string | null }[]
    | null;
}

interface EstadisticasEquipoPerfil {
  goles: number;
  amarillas: number;
  rojas: number;
  disparosPorteria: number;
  promedioGoles: number;
  promedioAmarillas: number;
  promedioRojas: number;
  promedioDisparosPorteria: number;
  posicion: number;
  puntos: number;
  jugados: number;
  ganados: number;
  empatados: number;
  perdidos: number;
  golesEnContra: number;
  diferenciaGoles: number;
  vallasInvictas: number;
  puestoGoles: number;
  racha: ('G' | 'E' | 'P')[];
}

const leerNumero = (valor: number | string | null | undefined): number => {
  const numero = Number(valor ?? 0);
  return Number.isFinite(numero) ? numero : 0;
};

const obtenerRelacion = <T,>(relacion: T | T[] | null): T | null =>
  Array.isArray(relacion) ? relacion[0] ?? null : relacion;

const obtenerInstantePartido = (fecha: string | null): Date | null => {
  if (!fecha) return null;
  const tieneHora = /[T ]\d{2}:\d{2}/.test(fecha);
  const tieneZona = tieneHora && /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(fecha);
  const fechaConZona = tieneHora
    ? tieneZona
      ? fecha.replace(' ', 'T')
      : `${fecha.replace(' ', 'T')}-06:00`
    : `${fecha}T00:00:00-06:00`;
  const instante = new Date(fechaConZona);
  return Number.isNaN(instante.getTime()) ? null : instante;
};

const obtenerEtiquetaFecha = (fecha: string | null): string => {
  const instante = obtenerInstantePartido(fecha);
  if (!instante) return 'FECHA POR CONFIRMAR';
  const partes = new Intl.DateTimeFormat('es-HN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Tegucigalpa',
  }).formatToParts(instante);
  const dia = partes.find((parte) => parte.type === 'weekday')?.value;
  const numeroDia = partes.find((parte) => parte.type === 'day')?.value;
  const mes = partes.find((parte) => parte.type === 'month')?.value;
  return dia && numeroDia && mes
    ? `${dia.toLocaleUpperCase('es-HN')} ${numeroDia}.${mes}`
    : 'FECHA POR CONFIRMAR';
};

const obtenerHoraPartido = (fecha: string | null): string => {
  if (!fecha || !/[T ]\d{2}:\d{2}/.test(fecha)) return '--:-- --';
  const instante = obtenerInstantePartido(fecha);
  if (!instante) return '--:-- --';
  const partes = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/Tegucigalpa',
  }).formatToParts(instante);
  const hora = partes.find((parte) => parte.type === 'hour')?.value;
  const minuto = partes.find((parte) => parte.type === 'minute')?.value;
  const periodo = partes.find((parte) => parte.type === 'dayPeriod')?.value;
  return hora && minuto && periodo
    ? `${hora}:${minuto} ${periodo.toUpperCase()}`
    : '--:-- --';
};

const compararInstantes = (a: string | null, b: string | null): number => {
  const instanteA = obtenerInstantePartido(a)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const instanteB = obtenerInstantePartido(b)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return instanteA - instanteB;
};

function EscudoEquipo({ url }: { url?: string }) {
  const styles = useThemedStyles(baseStyles);
  const [imgError, setImgError] = useState(false);
  const uriValida = url && typeof url === 'string' && url.trim() !== '';
  const fuenteImagen = uriValida && !imgError ? { uri: url.trim() } : { uri: ESCUDO_PLACEHOLDER };

  return (
    <Image
      source={fuenteImagen}
      style={styles.logoImage}
      onError={() => setImgError(true)}
    />
  );
}

// FRANJA VERDE ANIMADA EN BUCLE
function FranjaVerdeAnimada() {
  const styles = useThemedStyles(baseStyles);
  const [translateX] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loopAnimation = Animated.loop(
      Animated.timing(translateX, {
        toValue: -400,
        duration: 8000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loopAnimation.start();
  }, [translateX]);

  const textoMarquesina = 'Liga Hondubet • Liga Hondubet • Liga Hondubet • Liga Hondubet • ';

  return (
    <View style={styles.greenBannerContainer}>
      <Animated.View style={[styles.marqueeTrack, { transform: [{ translateX }] }]}>
        <Text style={styles.greenBannerText}>{textoMarquesina + textoMarquesina}</Text>
      </Animated.View>
    </View>
  );
}

export default function EquiposScreen() {
  const { isDarkMode, colors } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const { width: windowWidth } = useWindowDimensions();
  const isCompactTeamGrid = windowWidth < 380 || PixelRatio.getFontScale() > 1;
  const columnasEquipos =
    Platform.OS === 'web' && windowWidth >= 1024
      ? 4
      : isCompactTeamGrid
        ? 2
        : 3;
  const router = useRouter();
  const params = useLocalSearchParams();
  
  const { user, authLoading, selectedClub, saveFavoriteClub } = useApp();

  const rawId = params.id;
  const teamId = Array.isArray(rawId) ? rawId[0] : rawId;
  const rawOrigin = Array.isArray(params.from) ? params.from[0] : params.from;
  const rawReturnScrollY = Array.isArray(params.scrollY)
    ? params.scrollY[0]
    : params.scrollY;
  const rawExpandedMetric = Array.isArray(params.expandedMetric)
    ? params.expandedMetric[0]
    : params.expandedMetric;
  const openedFromPositions = rawOrigin === 'posiciones';
  const openedFromStatistics = rawOrigin === 'estadisticas';
  const returnExpandedMetric =
    rawExpandedMetric && rawExpandedMetric !== 'null' ? rawExpandedMetric : null;
  const parsedReturnScrollY = Number(rawReturnScrollY);
  const returnScrollY =
    Number.isFinite(parsedReturnScrollY) && parsedReturnScrollY >= 0
      ? parsedReturnScrollY
      : 0;

  const [equipos, setEquipos] = useState<any[]>([]);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroGrupo, setFiltroGrupo] = useState('Todos');

  const [team, setTeam] = useState<any>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [resumenPartidosEquipo, setResumenPartidosEquipo] = useState({
    ganados: 0,
    empatados: 0,
    perdidos: 0,
  });
  const [errorResumenPartidos, setErrorResumenPartidos] = useState<string | null>(null);
  const [plantillaJugadores, setPlantillaJugadores] = useState<JugadorPlantilla[]>([]);
  const [cargandoPlantilla, setCargandoPlantilla] = useState(false);
  const [errorPlantilla, setErrorPlantilla] = useState<string | null>(null);
  const [activeTabSelection, setActiveTabSelection] = useState({
    teamId,
    tab: 'INFORMACIÓN',
  });
  const activeTab = activeTabSelection.teamId === teamId
    ? activeTabSelection.tab
    : 'INFORMACIÓN';
  const setActiveTab = (tab: string) => setActiveTabSelection({ teamId, tab });
  const [imgErrorDetalle, setImgErrorDetalle] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [partidosEquipo, setPartidosEquipo] = useState<PartidoCalendario[]>([]);
  const [referenciaFechaCalendario, setReferenciaFechaCalendario] =
    useState<number | null>(null);
  const [cargandoCalendario, setCargandoCalendario] = useState(false);
  const [errorCalendario, setErrorCalendario] = useState<string | null>(null);
  const [estadisticasPerfil, setEstadisticasPerfil] =
    useState<EstadisticasEquipoPerfil | null>(null);
  const [cargandoEstadisticasPerfil, setCargandoEstadisticasPerfil] = useState(false);
  const [errorEstadisticasPerfil, setErrorEstadisticasPerfil] = useState<string | null>(null);
  const [jugadoresLideres, setJugadoresLideres] = useState<JugadorLiderEquipo[]>([]);
  const [cargandoJugadoresLideres, setCargandoJugadoresLideres] = useState(false);
  const [errorJugadoresLideres, setErrorJugadoresLideres] = useState<string | null>(null);
  const jugadoresLideresPorCategoria = useMemo(
    () =>
      CATEGORIAS_TOP_JUGADORES.flatMap((categoria) => {
        const jugadores = jugadoresLideres
          .flatMap((jugador) => {
            const estadistica = jugador.categorias.find(
              (item) => item.id === categoria.id,
            );
            return estadistica ? [{ ...jugador, estadistica }] : [];
          })
          .sort(
            (a, b) =>
              a.estadistica.puesto - b.estadistica.puesto ||
              b.estadistica.valor - a.estadistica.valor ||
              a.nombre.localeCompare(b.nombre, 'es'),
          );
        return jugadores.length > 0 ? [{ ...categoria, jugadores }] : [];
      }),
    [jugadoresLideres],
  );

  const handleBackFromTeam = useCallback(() => {
    if (!teamId) return false;

    if ((openedFromPositions || openedFromStatistics) && router.canGoBack()) {
      router.back();
      return true;
    }

    router.setParams({
      id: undefined,
      from: undefined,
      scrollY: undefined,
      expandedMetric: undefined,
    });
    if (openedFromPositions) {
      router.navigate({
        pathname: '/(tabs)/partidos',
        params: {
          initialTab: 'POSICIONES',
          restoreScrollY: String(returnScrollY),
        },
      });
    } else if (openedFromStatistics) {
      router.navigate({
        pathname: '/(tabs)/estadisticas',
        params: {
          restoreScrollY: String(returnScrollY),
          restoreMetric: returnExpandedMetric ?? 'null',
        },
      });
    }
    return true;
  }, [
    openedFromPositions,
    openedFromStatistics,
    returnExpandedMetric,
    returnScrollY,
    router,
    teamId,
  ]);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;

      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        handleBackFromTeam,
      );
      return () => backHandler.remove();
    }, [handleBackFromTeam]),
  );

  const obtenerEquipos = useCallback(async () => {
    try {
      setCargandoLista(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from('equipos')
        .select(`*, estadios ( id, nombre, ciudad, capacidad, imagen_url )`)
        .order('id', { ascending: true });

      if (error) throw new Error(error.message);

      const equiposFormateados = (data || []).map((eq: any) => ({
        ...eq,
        estadios: Array.isArray(eq.estadios) ? eq.estadios[0] || null : eq.estadios || null,
      }));

      setEquipos(equiposFormateados);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setCargandoLista(false);
      setRefreshing(false);
    }
  }, []);

  const toggleFavoritoEquipo = async (equipoActual: any) => {
    if (authLoading) {
      showUserMessage('Un momento', 'Estamos verificando tu sesión. Inténtalo de nuevo.');
      return;
    }
    if (!user) {
      const shouldLogin = await confirmUserAction(
        'Inicia sesión',
        'Debes iniciar sesión o registrarte para elegir tu equipo favorito.',
        { confirmLabel: 'Iniciar sesión' },
      );
      if (shouldLogin) router.push('/login');
      return;
    }

    try {
      const nextClub = selectedClub?.id === equipoActual.id ? null : equipoActual;
      await saveFavoriteClub(nextClub);
      showUserMessage(
        'Equipo favorito actualizado',
        nextClub
          ? `${nextClub.nombre} quedó guardado en tu cuenta.`
          : 'Se quitó tu equipo favorito.',
      );
    } catch (error) {
      console.error('No se pudo guardar el equipo favorito:', error);
      showUserMessage(
        'No se pudo guardar el equipo',
        'Inténtalo de nuevo. Tu selección anterior se mantiene.',
      );
    }
  };

  const equiposFiltrados = useMemo(() => {
    return equipos.filter((item) => {
      const coincideTexto =
        item.nombre?.toLowerCase().includes(busqueda.toLowerCase()) ||
        item.ciudad?.toLowerCase().includes(busqueda.toLowerCase()) ||
        item.estadios?.nombre?.toLowerCase().includes(busqueda.toLowerCase());
      const coincideGrupo = filtroGrupo === 'Todos' || item.grupo === filtroGrupo;
      return coincideTexto && coincideGrupo;
    });
  }, [equipos, busqueda, filtroGrupo]);

  const fetchTeamDetails = useCallback(async (id: string) => {
    try {
      setCargandoDetalle(true);
      setErrorMsg(null);

      const { data: equipoData, error: equipoError } = await supabase
        .from('equipos')
        .select('*')
        .eq('id', id)
        .single();

      if (equipoError) throw new Error(equipoError.message);
      if (!equipoData) throw new Error('No se encontró el equipo.');

      let estadioData = null;
      if (equipoData.estadio_id) {
        const { data: estData } = await supabase
          .from('estadios')
          .select('*')
          .eq('id', equipoData.estadio_id)
          .single();
        estadioData = estData;
      }

      setTeam({ ...equipoData, estadios: estadioData });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error desconocido');
    } finally {
      setCargandoDetalle(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      if (teamId && teamId !== 'undefined' && teamId !== 'null') {
        return fetchTeamDetails(teamId);
      }
      return obtenerEquipos();
    });
  }, [teamId, fetchTeamDetails, obtenerEquipos]);

  useEffect(() => {
    if (!teamId || teamId === 'undefined' || teamId === 'null') return;

    let active = true;
    const cargarResumenPartidos = async () => {
      setResumenPartidosEquipo({ ganados: 0, empatados: 0, perdidos: 0 });
      setErrorResumenPartidos(null);

      try {
        const { data, error } = await supabase
          .from('partidos')
          .select(`
            equipo_local_id,
            equipo_visitante_id,
            goles_local,
            goles_visitante,
            estado,
            tipo_enfrentamiento,
            jornadas!inner(numero_jornada, tipo_fase, torneo_id)
          `)
          .or(
            `equipo_local_id.eq.${Number(teamId)},equipo_visitante_id.eq.${Number(teamId)}`,
          )
          .eq('jornadas.torneo_id', TORNEO_ID)
          .eq('estado', 'FINALIZADO');

        if (error) throw new Error(error.message);
        if (!active) return;
        setResumenPartidosEquipo(
          calcularResultadosEquipo((data ?? []) as PartidoEstadistica[], Number(teamId)),
        );
      } catch (error) {
        if (!active) return;
        console.error('Error al cargar resultados del equipo:', error);
        setErrorResumenPartidos('No se pudieron cargar los resultados del equipo.');
      }
    };

    void cargarResumenPartidos();
    return () => {
      active = false;
    };
  }, [teamId]);

  useEffect(() => {
    if (!teamId || activeTab !== 'PLANTILLA') return;

    let active = true;
    const cargarPlantilla = async () => {
      setCargandoPlantilla(true);
      setErrorPlantilla(null);
      setPlantillaJugadores([]);

      try {
        const { data, error } = await supabase
          .from('jugadores')
          .select('id, nombre, posicion, dorsal, foto_url, nacionalidad')
          .eq('equipo_id', teamId)
          .order('dorsal', { ascending: true })
          .order('nombre', { ascending: true });

        if (error) throw error;
        if (active) setPlantillaJugadores(data ?? []);
      } catch (error) {
        if (!active) return;
        console.error('Error al cargar plantilla:', error);
        setErrorPlantilla(
          error instanceof Error
            ? `No se pudo cargar la plantilla: ${error.message}`
            : 'No se pudo cargar la plantilla. Inténtalo de nuevo más tarde.',
        );
      } finally {
        if (active) setCargandoPlantilla(false);
      }
    };

    void cargarPlantilla();
    return () => {
      active = false;
    };
  }, [activeTab, teamId]);

  const plantillaAgrupada = useMemo<SeccionPlantilla[]>(
    () =>
      POSICIONES_PLANTILLA.map((titulo) => ({
        titulo,
        jugadores: plantillaJugadores.filter(
          (jugador) => normalizarPosicionPlantilla(jugador.posicion) === titulo,
        ),
      })).filter((seccion) => seccion.jugadores.length > 0),
    [plantillaJugadores],
  );

  useEffect(() => {
    if (!teamId || activeTab !== 'CALENDARIO' || !team) return;

    let active = true;
    const cargarCalendario = async () => {
      setCargandoCalendario(true);
      setErrorCalendario(null);
      try {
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
            jornadas!inner(numero_jornada, torneo_id),
            local:equipos!equipo_local_id(id, nombre, escudo_url),
            visitante:equipos!equipo_visitante_id(id, nombre, escudo_url)
          `)
          .eq('jornadas.torneo_id', TORNEO_ID)
          .or(`equipo_local_id.eq.${team.id},equipo_visitante_id.eq.${team.id}`);

        if (error) throw new Error(error.message);
        if (active) {
          setPartidosEquipo((data ?? []) as PartidoCalendario[]);
          setReferenciaFechaCalendario(Date.now());
        }
      } catch (error) {
        if (active) {
          setErrorCalendario(
            error instanceof Error ? error.message : 'No se pudo cargar el calendario.',
          );
        }
      } finally {
        if (active) setCargandoCalendario(false);
      }
    };

    void cargarCalendario();
    return () => {
      active = false;
    };
  }, [activeTab, team, teamId]);

  useEffect(() => {
    if (!teamId || activeTab !== 'ESTADÍSTICAS' || !team) return;

    let active = true;
    const idEquipo = Number(team.id);
    const cargarEstadisticasPerfil = async () => {
      setCargandoEstadisticasPerfil(true);
      setErrorEstadisticasPerfil(null);
      setEstadisticasPerfil(null);
      try {
        const [estadisticasResult, partidosResult, filasPosiciones] = await Promise.all([
          supabase
            .from('estadisticas_equipos')
            .select('*, equipos!inner(id, nombre, escudo_url)'),
          supabase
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
              jornadas!inner(numero_jornada, tipo_fase, torneo_id)
            `)
            .eq('jornadas.torneo_id', TORNEO_ID),
          obtenerTablaPosicionesFaseRegular(),
        ]);

        if (estadisticasResult.error) {
          throw new Error(`No se pudieron cargar las estadísticas del equipo: ${estadisticasResult.error.message}`);
        }
        if (partidosResult.error) {
          throw new Error(`No se pudieron cargar los partidos del torneo: ${partidosResult.error.message}`);
        }
        const filasEstadisticas = (estadisticasResult.data ?? []) as FilaEstadisticaEquipo[];
        const filaEstadisticas = filasEstadisticas.find(
          (fila) => Number(obtenerRelacion(fila.equipos)?.id) === idEquipo,
        );
        if (!filaEstadisticas) {
          throw new Error('No hay estadísticas registradas para este equipo.');
        }

        const filaPosicion = filasPosiciones.find(
          (fila) => Number(fila.equipo_id) === idEquipo,
        );
        if (!filaPosicion) {
          throw new Error('No hay datos de posición para este equipo en el torneo.');
        }

        const partidosTorneo = (partidosResult.data ?? []) as PartidoEstadisticaTorneo[];
        const metricasPorEquipo = calcularMetricasEquipos(partidosTorneo);
        const metricasEquipo = metricasPorEquipo.get(idEquipo);
        const partidosFinalizados = partidosTorneo.filter(
          (partido) =>
            partido.estado === 'FINALIZADO' &&
            [partido.equipo_local_id, partido.equipo_visitante_id].includes(
              idEquipo,
            ),
        );
        const resultadosEquipo = calcularResultadosEquipo(
          partidosFinalizados,
          idEquipo,
        );
        const cantidadPartidos = partidosFinalizados.length;
        const goles = metricasEquipo?.goles ?? 0;
        const golesEnContra = metricasEquipo?.goles_encajados ?? 0;
        const amarillas = leerNumero(filaEstadisticas.tarjetas_amarillas);
        const rojas = leerNumero(filaEstadisticas.tarjetas_rojas);
        const disparosPorteria = leerNumero(filaEstadisticas.disparos_porteria);
        const puestoGoles =
          filasEstadisticas.filter((fila) => {
            const equipoId = Number(obtenerRelacion(fila.equipos)?.id);
            return (metricasPorEquipo.get(equipoId)?.goles ?? 0) > goles;
          }).length + 1;

        const partidosRecientes = [...partidosFinalizados].sort((a, b) => {
          const jornadaA = obtenerRelacion(a.jornadas)?.numero_jornada ?? -1;
          const jornadaB = obtenerRelacion(b.jornadas)?.numero_jornada ?? -1;
          const fechaA = obtenerInstantePartido(a.fecha_partido)?.getTime() ?? 0;
          const fechaB = obtenerInstantePartido(b.fecha_partido)?.getTime() ?? 0;
          return jornadaB - jornadaA || fechaB - fechaA;
        });
        const racha = partidosRecientes
          .map((partido): 'G' | 'E' | 'P' | null => {
            if (partido.goles_local == null || partido.goles_visitante == null) return null;
            const golesLocal = Number(partido.goles_local);
            const golesVisitante = Number(partido.goles_visitante);
            if (!Number.isFinite(golesLocal) || !Number.isFinite(golesVisitante)) return null;
            const esLocal = Number(partido.equipo_local_id) === idEquipo;
            const golesEquipo = esLocal ? golesLocal : golesVisitante;
            const golesRival = esLocal ? golesVisitante : golesLocal;
            return golesEquipo > golesRival ? 'G' : golesEquipo === golesRival ? 'E' : 'P';
          })
          .filter((resultado): resultado is 'G' | 'E' | 'P' => resultado !== null)
          .slice(0, 5);

        const posicionNumerica = leerNumero(filaPosicion.posicion);
        const posicionFallback = [...filasPosiciones]
          .sort(
            (a, b) =>
              leerNumero(b.pts) - leerNumero(a.pts) ||
              leerNumero(b.dg) - leerNumero(a.dg),
          )
          .findIndex((fila) => Number(fila.equipo_id) === idEquipo) + 1;
        const promedio = (total: number) =>
          cantidadPartidos > 0 ? total / cantidadPartidos : 0;

        if (active) {
          setEstadisticasPerfil({
            goles,
            amarillas,
            rojas,
            disparosPorteria,
            promedioGoles: promedio(goles),
            promedioAmarillas: promedio(amarillas),
            promedioRojas: promedio(rojas),
            promedioDisparosPorteria: promedio(disparosPorteria),
            posicion:
              Number.isInteger(posicionNumerica) && posicionNumerica > 0
                ? posicionNumerica
                : posicionFallback,
            puntos: leerNumero(filaPosicion.pts),
            jugados: cantidadPartidos,
            ganados: resultadosEquipo.ganados,
            empatados: resultadosEquipo.empatados,
            perdidos: resultadosEquipo.perdidos,
            golesEnContra,
            diferenciaGoles: goles - golesEnContra,
            vallasInvictas: metricasEquipo?.vallas_invictas ?? 0,
            puestoGoles,
            racha,
          });
        }
      } catch (error) {
        if (active) {
          setErrorEstadisticasPerfil(
            error instanceof Error ? error.message : 'No se pudieron cargar las estadísticas del equipo.',
          );
        }
      } finally {
        if (active) setCargandoEstadisticasPerfil(false);
      }
    };

    void cargarEstadisticasPerfil();
    return () => {
      active = false;
    };
  }, [activeTab, team, teamId]);

  useEffect(() => {
    if (
      !teamId ||
      teamId === 'undefined' ||
      teamId === 'null' ||
      activeTab !== 'ESTADÍSTICAS'
    ) {
      return;
    }

    let active = true;
    const idEquipo = Number(teamId);
    const cargarJugadoresLideres = async () => {
      setCargandoJugadoresLideres(true);
      setErrorJugadoresLideres(null);
      setJugadoresLideres([]);

      try {
        const { data, error } = await supabase
          .from('estadisticas_jugadores')
          .select(`
            id,
            jugador_id,
            equipo_id,
            goles,
            asistencias,
            generadores,
            porterias_cero,
            minutos_jugados,
            tarjetas_amarillas,
            tarjetas_rojas,
            jugadores (
              id,
              nombre,
              foto_url,
              equipo_id
            )
          `);

        if (error) {
          throw new Error(
            `No se pudieron cargar los rankings de jugadores: ${error.message}`,
          );
        }

        const filas = (data ?? []) as FilaEstadisticaJugadorTop[];
        const filasSinJugador = filas.filter((fila) => {
          const jugador = obtenerRelacion(fila.jugadores);
          return !jugador?.nombre?.trim();
        });
        if (filasSinJugador.length > 0) {
          console.error(
            'Registros de estadísticas sin nombre de jugador relacionado:',
            filasSinJugador.map((fila) => fila.id),
          );
        }

        const jugadores: (JugadorEstadisticaRanking & {
          nombre: string;
          fotoUrl: string;
        })[] = filas.flatMap((fila) => {
          const jugador = obtenerRelacion(fila.jugadores);
          if (!jugador?.nombre?.trim()) return [];

          return [{
            id: fila.id,
            jugadorId: fila.jugador_id,
            equipoId: fila.equipo_id,
            nombre: jugador.nombre.trim(),
            fotoUrl: jugador.foto_url ?? '',
            goles: leerNumero(fila.goles),
            asistencias: leerNumero(fila.asistencias),
            generadores: leerNumero(fila.generadores),
            porterias_cero: leerNumero(fila.porterias_cero),
            minutos_jugados: leerNumero(fila.minutos_jugados),
            tarjetas_amarillas: leerNumero(fila.tarjetas_amarillas),
            tarjetas_rojas: leerNumero(fila.tarjetas_rojas),
          }];
        });

        const lideresPorJugador = new Map<number, JugadorLiderEquipo>();
        for (const categoria of CATEGORIAS_TOP_JUGADORES) {
          const topCategoria = obtenerTopDiezJugadoresPorCategoria(
            jugadores,
            categoria.id,
          );

          for (const { jugador, puesto, valor } of topCategoria) {
            if (Number(jugador.equipoId) !== idEquipo) continue;

            const categoriaJugador: CategoriaTopJugadorEquipo = {
              id: categoria.id,
              titulo: categoria.titulo,
              unidad: categoria.unidad,
              puesto,
              valor,
            };
            const liderExistente = lideresPorJugador.get(jugador.jugadorId);
            if (liderExistente) {
              if (
                !liderExistente.categorias.some(
                  (item) => item.id === categoria.id,
                )
              ) {
                liderExistente.categorias.push(categoriaJugador);
              }
              continue;
            }

            lideresPorJugador.set(jugador.jugadorId, {
              jugadorId: jugador.jugadorId,
              nombre: jugador.nombre,
              fotoUrl: jugador.fotoUrl,
              categorias: [categoriaJugador],
            });
          }
        }

        if (active) {
          setJugadoresLideres(
            [...lideresPorJugador.values()].sort((a, b) =>
              a.nombre.localeCompare(b.nombre, 'es'),
            ),
          );
          if (filasSinJugador.length > 0) {
            setErrorJugadoresLideres(
              `Se omitieron ${filasSinJugador.length} registros sin jugador relacionado.`,
            );
          }
        }
      } catch (error) {
        console.error('Error al cargar los jugadores líderes del equipo:', error);
        if (active) {
          setErrorJugadoresLideres(
            error instanceof Error
              ? error.message
              : 'No se pudieron cargar los rankings de jugadores.',
          );
        }
      } finally {
        if (active) setCargandoJugadoresLideres(false);
      }
    };

    void cargarJugadoresLideres();
    return () => {
      active = false;
    };
  }, [activeTab, teamId]);

  const partidosProgramados = useMemo(
    () => {
      return partidosEquipo
        .filter((partido) =>
          ['PROGRAMADO', 'PENDIENTE', 'PENDING', 'SCHEDULED'].includes(
            (partido.estado ?? '').trim().toUpperCase(),
          ),
        )
        .filter((partido) => {
          const instante = obtenerInstantePartido(partido.fecha_partido);
          return (
            referenciaFechaCalendario === null ||
            instante === null ||
            instante.getTime() >= referenciaFechaCalendario
          );
        })
        .sort((a, b) => {
          const porFecha = compararInstantes(a.fecha_partido, b.fecha_partido);
          if (porFecha !== 0) return porFecha;
          return (
            (obtenerRelacion(a.jornadas)?.numero_jornada ?? Number.MAX_SAFE_INTEGER) -
            (obtenerRelacion(b.jornadas)?.numero_jornada ?? Number.MAX_SAFE_INTEGER)
          );
        });
    },
    [partidosEquipo, referenciaFechaCalendario],
  );
  const partidosFinalizados = useMemo(
    () =>
      partidosEquipo
        .filter((partido) => partido.estado === 'FINALIZADO')
        .sort((a, b) => {
          const jornadaA = obtenerRelacion(a.jornadas)?.numero_jornada ?? -1;
          const jornadaB = obtenerRelacion(b.jornadas)?.numero_jornada ?? -1;
          return jornadaB - jornadaA || compararInstantes(b.fecha_partido, a.fecha_partido);
        }),
    [partidosEquipo],
  );

  const openSocialLink = async (url?: string) => {
    if (!url || typeof url !== 'string' || url.trim() === '') return;
    try {
      let formattedUrl = url.trim();
      if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
        formattedUrl = `https://${formattedUrl}`;
      }
      await Linking.openURL(formattedUrl);
    } catch (error) {
      console.log('Error al abrir enlace social:', error);
    }
  };

  // ==========================================
  // VISTA 1: DETALLE DEL EQUIPO
  // ==========================================
  if (teamId) {
    if (cargandoDetalle) {
      return (
        <SafeAreaView nativeID="liga-scrollbar-equipos" style={styles.safeArea}>
          <ExpoStatusBar style={isDarkMode ? 'light' : 'dark'} />
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#f59e0b" />
            <Text style={styles.loadingText}>Cargando información del club...</Text>
          </View>
        </SafeAreaView>
      );
    }

    if (errorMsg || !team) {
      return (
        <SafeAreaView nativeID="liga-scrollbar-equipos" style={styles.safeArea}>
          <ExpoStatusBar style={isDarkMode ? 'light' : 'dark'} />
          <View style={styles.loadingContainer}>
            <Text style={styles.emptyText}>Error: {errorMsg || 'Equipo no encontrado'}</Text>
            <TouchableOpacity style={styles.backButtonSimple} onPress={handleBackFromTeam}>
              <Text style={styles.backButtonTextSimple}>Regresar</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    const urlPersonalizada = URLS_ESCUDOS_PERSONALIZADAS[team.nombre];
    const urlFinalEscudo = urlPersonalizada || team.escudo_url;
    const fuenteEscudo = urlFinalEscudo && !imgErrorDetalle ? { uri: urlFinalEscudo } : { uri: ESCUDO_PLACEHOLDER };
    const esFavorito = selectedClub?.id === team.id;

    return (
      <SafeAreaView
        nativeID="liga-scrollbar-equipos"
        style={styles.safeArea}
        edges={['top', 'left', 'right']}
      >
        <ExpoStatusBar style={isDarkMode ? 'light' : 'dark'} />
        
        <View style={styles.teamNavigationBar}>
          <TouchableOpacity style={styles.backButton} onPress={handleBackFromTeam}>
            <Text style={styles.backText}>‹ Volver</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.profileScrollView}
          contentContainerStyle={styles.scrollContainer}
          scrollEnabled={true}
          showsVerticalScrollIndicator={true}
        >
          <View style={styles.immersiveHeaderContainer}>
            <Image source={fuenteEscudo} style={styles.immersiveBackgroundWatermark} blurRadius={15} resizeMode="cover" />
            <View style={styles.immersiveOverlay} />

            <View style={styles.headerProfileContent}>
              <View style={styles.logoWrapperImmersive}>
                <View style={styles.logoCircleImmersive}>
                  <Image source={fuenteEscudo} style={styles.teamLogoImmersive} resizeMode="contain" onError={() => setImgErrorDetalle(true)} />
                </View>

                <TouchableOpacity
                  style={styles.heartButtonImmersive}
                  onPress={() => toggleFavoritoEquipo(team)}
                  activeOpacity={0.7}
                >
                  <FontAwesome5
                    name="heart"
                    size={18}
                    color={esFavorito ? '#ef4444' : '#ffffff'}
                    solid={esFavorito}
                  />
                </TouchableOpacity>
              </View>

              <Text style={styles.teamTitleImmersive}>{team.nombre}</Text>
              <View style={styles.teamRecordRow}>
                {[
                  {
                    key: 'ganados',
                    label: 'V',
                    value: resumenPartidosEquipo.ganados,
                    color: '#22C55E',
                  },
                  {
                    key: 'empatados',
                    label: 'E',
                    value: resumenPartidosEquipo.empatados,
                    color: isDarkMode ? '#CBD5E1' : '#64748B',
                  },
                  {
                    key: 'perdidos',
                    label: 'D',
                    value: resumenPartidosEquipo.perdidos,
                    color: '#EF4444',
                  },
                ].map((metrica) => (
                  <View
                    key={metrica.key}
                    style={[
                      styles.teamRecordCard,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderBottomColor: metrica.color,
                      },
                    ]}
                  >
                    <Text style={[styles.teamRecordValue, { color: colors.text }]}>
                      {metrica.value}
                    </Text>
                    <Text style={[styles.teamRecordLabel, { color: metrica.color }]}>
                      {metrica.label}
                    </Text>
                  </View>
                ))}
              </View>
              {errorResumenPartidos ? (
                <Text style={[styles.teamRecordError, { color: colors.danger }]}>
                  {errorResumenPartidos}
                </Text>
              ) : null}
            </View>
          </View>

          <FranjaVerdeAnimada />

          <View style={styles.tabsContainer}>
            {['INFORMACIÓN', 'PLANTILLA', 'ESTADÍSTICAS', 'CALENDARIO'].map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[styles.tabButtonCard, activeTab === tab && styles.tabButtonCardActive]}
                onPress={() => setActiveTab(tab)}
                activeOpacity={0.8}
              >
                <Text style={[styles.tabTextCard, activeTab === tab && styles.tabTextCardActive]} numberOfLines={1}>
                  {tab}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {activeTab === 'INFORMACIÓN' && (
            <View style={styles.infoSection}>
              {team.estadios?.imagen_url && (
                <View style={styles.stadiumImageContainer}>
                  <Image source={{ uri: team.estadios.imagen_url }} style={styles.stadiumImage} resizeMode="cover" />
                </View>
              )}

              <Text style={styles.sectionMainTitle}>{team.nombre.toUpperCase()}</Text>

              {team.estadios && (
                <View style={styles.stadiumInfoBox}>
                  <Text style={styles.stadiumLabel}>ESTADIO</Text>
                  <Text style={styles.stadiumName}>{team.estadios.nombre}</Text>
                  <Text style={styles.stadiumDetail}>📍 {team.estadios.ciudad}</Text>
                  <Text style={styles.stadiumDetail}>👥 Capacidad: {team.estadios.capacidad?.toLocaleString()} espectadores</Text>
                </View>
              )}

              {(team.facebook_url || team.instagram_url || team.twitter_url || team.tiktok_url) && (
                <View style={styles.socialSectionContainer}>
                  <Text style={styles.socialSectionLabel}>REDES SOCIALES</Text>
                  <View style={styles.socialIconsRow}>
                    {team.facebook_url && (
                      <TouchableOpacity style={[styles.socialIconButton, { backgroundColor: '#1877F2' }]} onPress={() => openSocialLink(team.facebook_url)} activeOpacity={0.8}>
                        <FontAwesome5 name="facebook-f" size={18} color="#ffffff" />
                      </TouchableOpacity>
                    )}
                    {team.instagram_url && (
                      <TouchableOpacity style={[styles.socialIconButton, { backgroundColor: '#E4405F' }]} onPress={() => openSocialLink(team.instagram_url)} activeOpacity={0.8}>
                        <FontAwesome5 name="instagram" size={19} color="#ffffff" />
                      </TouchableOpacity>
                    )}
                    {team.twitter_url && (
                      <TouchableOpacity style={[styles.socialIconButton, { backgroundColor: '#000000', borderWidth: 1.5, borderColor: '#334155' }]} onPress={() => openSocialLink(team.twitter_url)} activeOpacity={0.8}>
                        <FontAwesome5 name="twitter" size={17} color="#ffffff" />
                      </TouchableOpacity>
                    )}
                    {team.tiktok_url && (
                      <TouchableOpacity style={[styles.socialIconButton, { backgroundColor: '#0f172a', borderWidth: 1.5, borderColor: '#334155' }]} onPress={() => openSocialLink(team.tiktok_url)} activeOpacity={0.8}>
                        <FontAwesome5 name="tiktok" size={16} color="#ffffff" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
            </View>
          )}

          {activeTab === 'PLANTILLA' && (
            <View style={styles.infoSection}>
              {cargandoPlantilla && (
                <View style={styles.loadingContainerPlantilla}>
                  <ActivityIndicator size="small" color="#22c55e" />
                  <Text style={styles.loadingText}>Cargando plantilla...</Text>
                </View>
              )}
              {errorPlantilla ? <Text style={styles.emptyText}>{errorPlantilla}</Text> : null}
              {plantillaAgrupada.map((seccion) => (
                <View key={seccion.titulo} style={styles.grupoPlantillaContainer}>
                  <Text style={styles.grupoPlantillaTitulo}>{seccion.titulo}</Text>

                  <View style={styles.grupoPlantillaLista}>
                    {seccion.jugadores.map((jugador) => {
                      const tieneDorsal =
                        jugador.dorsal !== null &&
                        jugador.dorsal !== undefined &&
                        String(jugador.dorsal).trim() !== '';
                      const nacionalidad =
                        seccion.titulo === 'ENTRENADOR' ? jugador.nacionalidad?.trim() : null;

                      return (
                        <View key={jugador.id} style={styles.jugadorRowItem}>
                          <View style={styles.jugadorRowLeft}>
                            <Text
                              style={[
                                styles.jugadorDorsal,
                                !tieneDorsal && styles.jugadorDorsalPlaceholder,
                              ]}
                            >
                              {tieneDorsal ? String(jugador.dorsal) : '-'}
                            </Text>
                            <FotoJugador
                              key={`${jugador.id}-${jugador.foto_url ?? ''}`}
                              uri={jugador.foto_url}
                              style={styles.jugadorAvatar}
                            />
                            <View style={styles.jugadorDividerVertical} />
                          </View>
                          <View style={styles.jugadorInfo}>
                            <Text style={styles.jugadorNombre} numberOfLines={2}>
                              {jugador.nombre?.toUpperCase() ?? 'Nombre no disponible'}
                            </Text>
                            {nacionalidad ? (
                              <Text style={styles.jugadorMeta} numberOfLines={1}>
                                {nacionalidad}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          )}

          {activeTab === 'ESTADÍSTICAS' && (
            <View style={styles.teamStatsSection}>
              {cargandoEstadisticasPerfil ? (
                <View style={styles.loadingContainerPlantilla}>
                  <ActivityIndicator size="large" color="#22c55e" />
                  <Text style={styles.loadingText}>Cargando estadísticas...</Text>
                </View>
              ) : errorEstadisticasPerfil ? (
                <Text style={styles.teamStatsMessage}>{errorEstadisticasPerfil}</Text>
              ) : estadisticasPerfil ? (
                <>
                  <View style={styles.teamStatGrid}>
                    {[
                      {
                        titulo: 'GOLES',
                        valor: estadisticasPerfil.goles,
                        promedio: estadisticasPerfil.promedioGoles,
                      },
                      {
                        titulo: 'AMARILLAS',
                        valor: estadisticasPerfil.amarillas,
                        promedio: estadisticasPerfil.promedioAmarillas,
                      },
                      {
                        titulo: 'ROJAS',
                        valor: estadisticasPerfil.rojas,
                        promedio: estadisticasPerfil.promedioRojas,
                      },
                      {
                        titulo: 'DISPAROS A PORTERÍA',
                        valor: estadisticasPerfil.disparosPorteria,
                        promedio: estadisticasPerfil.promedioDisparosPorteria,
                      },
                    ].map((metrica) => (
                      <View key={metrica.titulo} style={styles.teamStatCard}>
                        <View style={styles.teamStatAccent} />
                        <Text style={styles.teamStatTitle}>{metrica.titulo}</Text>
                        <Text style={styles.teamStatValue}>{metrica.valor}</Text>
                        <Text style={styles.teamStatAverage}>
                          {metrica.promedio.toFixed(1)} / por partido
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.teamFormCard}>
                    <Text style={styles.teamStatsHeading}>RACHA</Text>
                    {estadisticasPerfil.racha.length > 0 ? (
                      <View style={styles.teamFormRow}>
                        {estadisticasPerfil.racha.map((resultado, index) => (
                          <View
                            key={`${resultado}-${index}`}
                            style={[
                              styles.teamFormResult,
                              resultado === 'G'
                                ? styles.teamFormWin
                                : resultado === 'E'
                                  ? styles.teamFormDraw
                                  : styles.teamFormLoss,
                            ]}
                          >
                            <Text style={styles.teamFormResultText}>{resultado}</Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={styles.teamStatsSubtle}>Sin partidos finalizados.</Text>
                    )}
                  </View>

                  <View style={styles.teamGeneralCard}>
                    <Text style={styles.teamStatsHeading}>GENERAL</Text>
                    {[
                      ['Posición', `${estadisticasPerfil.posicion}.º`],
                      ['Puntos', estadisticasPerfil.puntos],
                      ['Jugados', estadisticasPerfil.jugados],
                      ['Ganados', estadisticasPerfil.ganados],
                      ['Empatados', estadisticasPerfil.empatados],
                      ['Perdidos', estadisticasPerfil.perdidos],
                      ['Goles en contra', estadisticasPerfil.golesEnContra],
                      [
                        'Diferencia de gol',
                        estadisticasPerfil.diferenciaGoles > 0
                          ? `+${estadisticasPerfil.diferenciaGoles}`
                          : estadisticasPerfil.diferenciaGoles,
                      ],
                      ['Vallas invictas', estadisticasPerfil.vallasInvictas],
                    ].map(([etiqueta, valor]) => (
                      <View key={etiqueta} style={styles.teamGeneralRow}>
                        <Text style={styles.teamGeneralLabel}>{etiqueta}</Text>
                        <Text style={styles.teamGeneralValue}>{valor}</Text>
                      </View>
                    ))}
                    <View style={styles.teamGeneralRow}>
                      <Text style={styles.teamGeneralLabel}>Goles</Text>
                      <View style={styles.teamGoalsSummary}>
                        <Text style={styles.teamGoalsRank}>
                          {estadisticasPerfil.puestoGoles}.º DE LA LIGA
                        </Text>
                        <Text style={styles.teamGeneralValue}>{estadisticasPerfil.goles}</Text>
                      </View>
                    </View>
                    {[
                      ['Amarillas', estadisticasPerfil.amarillas],
                      ['Rojas', estadisticasPerfil.rojas],
                    ].map(([etiqueta, valor]) => (
                      <View key={etiqueta} style={styles.teamGeneralRow}>
                        <Text style={styles.teamGeneralLabel}>{etiqueta}</Text>
                        <Text style={styles.teamGeneralValue}>{valor}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.teamTopPlayersCard}>
                    <Text style={styles.teamStatsHeading}>JUGADORES LÍDERES</Text>
                    {cargandoJugadoresLideres ? (
                      <View style={styles.teamTopPlayersLoading}>
                        <ActivityIndicator size="small" color="#22c55e" />
                        <Text style={styles.teamStatsSubtle}>
                          Cargando rankings de jugadores...
                        </Text>
                      </View>
                    ) : errorJugadoresLideres &&
                      jugadoresLideres.length === 0 ? (
                      <Text style={styles.teamStatsSubtle}>
                        {errorJugadoresLideres}
                      </Text>
                    ) : (
                      <>
                        {errorJugadoresLideres ? (
                          <Text style={styles.teamStatsSubtle}>
                            {errorJugadoresLideres}
                          </Text>
                        ) : null}
                        {jugadoresLideresPorCategoria.length > 0 ? (
                          <View style={styles.teamTopPlayersList}>
                            {jugadoresLideresPorCategoria.map(
                              (categoria, categoryIndex) => (
                                <View
                                  key={`${categoria.id}-${categoryIndex}`}
                                  style={styles.teamTopPlayerCategorySection}
                                >
                                  <Text
                                    style={styles.teamTopPlayerCategoryHeading}
                                  >
                                    {categoria.titulo}
                                  </Text>
                                  {categoria.jugadores.map(
                                    (jugador, jugadorIndex) => (
                                      <View
                                        key={`${categoria.id}-${jugador.jugadorId}-${jugadorIndex}`}
                                        style={styles.teamTopPlayerRow}
                                      >
                                        <FotoJugador
                                          uri={jugador.fotoUrl}
                                          style={styles.teamTopPlayerAvatar}
                                        />
                                        <View
                                          style={[
                                            styles.teamTopPlayerRankBadge,
                                            jugador.estadistica.puesto === 1 &&
                                              styles.teamTopPlayerRankBadgeFirst,
                                          ]}
                                        >
                                          <Text
                                            style={[
                                              styles.teamTopPlayerRankText,
                                              jugador.estadistica.puesto === 1 &&
                                                styles.teamTopPlayerRankTextFirst,
                                            ]}
                                          >
                                            #{jugador.estadistica.puesto}
                                          </Text>
                                        </View>
                                        <View style={styles.teamTopPlayerInfo}>
                                          <Text
                                            style={styles.teamTopPlayerName}
                                          >
                                            {jugador.nombre}
                                          </Text>
                                        </View>
                                        <View style={styles.teamTopPlayerMetric}>
                                          <Text
                                            style={styles.teamTopPlayerMetricValue}
                                          >
                                            {jugador.estadistica.valor}
                                          </Text>
                                          <Text
                                            style={styles.teamTopPlayerMetricLabel}
                                          >
                                            {jugador.estadistica.unidad}
                                          </Text>
                                        </View>
                                      </View>
                                    ),
                                  )}
                                </View>
                              ),
                            )}
                          </View>
                        ) : (
                          <Text style={styles.teamStatsSubtle}>
                            Ningún jugador del club aparece en el Top 10.
                          </Text>
                        )}
                      </>
                    )}
                  </View>
                </>
              ) : null}
            </View>
          )}

          {activeTab === 'CALENDARIO' && (
            <View style={styles.calendarSection}>
              {cargandoCalendario ? (
                <View style={styles.loadingContainerPlantilla}>
                  <ActivityIndicator size="large" color="#2563eb" />
                  <Text style={styles.loadingText}>Cargando calendario...</Text>
                </View>
              ) : errorCalendario ? (
                <Text style={styles.calendarEmptyText}>{errorCalendario}</Text>
              ) : (
                <>
                  {partidosProgramados.length > 0 && (
                    <>
                      <Text style={styles.calendarSectionTitle}>PRÓXIMOS PARTIDOS</Text>
                      {partidosProgramados.map((partido) => (
                        <VistaPartidoCalendario
                          key={partido.id}
                          partido={partido}
                          esProgramado
                        />
                      ))}
                    </>
                  )}

                  <Text style={[styles.calendarSectionTitle, styles.resultsTitle]}>
                    ÚLTIMOS RESULTADOS
                  </Text>
                  {partidosFinalizados.length > 0 ? (
                    partidosFinalizados.map((partido) => (
                      <VistaPartidoCalendario key={partido.id} partido={partido} />
                    ))
                  ) : (
                    <Text style={styles.calendarEmptyText}>
                      Aún no hay resultados finalizados.
                    </Text>
                  )}
                </>
              )}
            </View>
          )}

        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==========================================
  // VISTA 2: LISTA DE EQUIPOS
  // ==========================================
  return (
    <SafeAreaView nativeID="liga-scrollbar-equipos" style={styles.safeArea}>
      <ExpoStatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={styles.container}>
        <View style={styles.header}>
          <Image source={{ uri: LOGO_LIGA_URL }} style={styles.leagueLogo} resizeMode="contain" />
          <Text style={styles.headerTitle}>EQUIPOS</Text>
          <View style={styles.yellowDivider} />
        </View>

        <View style={styles.bannerContainer}>
          <Image source={{ uri: BANNER_UNIDOS_URL }} style={styles.bannerImage} resizeMode="contain" />
        </View>

        <View style={styles.filterRow}>
          {['Todos', 'Centro-Oriente', 'Norte'].map((grupo) => (
            <TouchableOpacity
              key={grupo}
              style={[styles.chip, filtroGrupo === grupo && styles.chipActive]}
              onPress={() => setFiltroGrupo(grupo)}
            >
              <Text style={[styles.chipText, filtroGrupo === grupo && styles.chipTextActive]}>{grupo}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={styles.searchInput}
          placeholder="Buscar equipo, ciudad o estadio..."
          placeholderTextColor="#64748b"
          value={busqueda}
          onChangeText={setBusqueda}
        />

        {cargandoLista && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#f59e0b" />
            <Text style={styles.loadingText}>Cargando equipos...</Text>
          </View>
        ) : (
          <FlatList
            key={`grid-${columnasEquipos}-columns`}
            data={equiposFiltrados}
            keyExtractor={(item) => item.id?.toString() || item.nombre}
            numColumns={columnasEquipos}
            contentContainerStyle={styles.gridList}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); obtenerEquipos(); }} tintColor="#f59e0b" />
            }
            ListEmptyComponent={
              errorMsg ? undefined : <Text style={styles.emptyText}>No se encontraron equipos.</Text>
            }
            renderItem={({ item }) => {
              const siglas = item?.siglas || (item?.nombre ? MAPA_SIGLAS[item.nombre] : undefined) || 'LNH';
              return (
                <TouchableOpacity
                  style={[styles.gridCard, { flex: 1 / columnasEquipos }]}
                  activeOpacity={0.7}
                  onPress={() => router.setParams({ id: item.id?.toString() })}
                >
                  <View style={styles.logoCircle}>
                    <EscudoEquipo url={item.escudo_url} />
                  </View>
                  <Text
                    style={[
                      styles.teamName,
                      isCompactTeamGrid && { fontSize: 10, lineHeight: 12 },
                    ]}
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.15}
                  >
                    {item.nombre}
                  </Text>
                  <Text style={styles.teamCode}>{siglas}</Text>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

function VistaPartidoCalendario({
  partido,
  esProgramado = false,
}: {
  partido: PartidoCalendario;
  esProgramado?: boolean;
}) {
  const styles = useThemedStyles(baseStyles);
  const local = obtenerRelacion(partido.local);
  const visitante = obtenerRelacion(partido.visitante);

  return (
    <View style={styles.calendarMatch}>
      <View style={styles.calendarDateBar}>
        <Text style={styles.calendarDateText}>
          {obtenerEtiquetaFecha(partido.fecha_partido)}
        </Text>
      </View>
      <View style={styles.calendarMatchRow}>
        <View style={styles.calendarTeamSide}>
          <Text style={styles.calendarTeamCode} numberOfLines={1}>
            {obtenerSiglasEquipo(partido.equipo_local_id, local?.nombre)}
          </Text>
          <Image
            source={{ uri: local?.escudo_url || ESCUDO_PLACEHOLDER }}
            style={styles.calendarShield}
            resizeMode="contain"
          />
        </View>
        <View style={styles.calendarScoreBox}>
          <Text style={styles.calendarScoreText}>
            {esProgramado
              ? obtenerHoraPartido(partido.fecha_partido)
              : `${partido.goles_local ?? '--'}  -  ${partido.goles_visitante ?? '--'}`}
          </Text>
        </View>
        <View style={[styles.calendarTeamSide, styles.calendarTeamSideRight]}>
          <Image
            source={{ uri: visitante?.escudo_url || ESCUDO_PLACEHOLDER }}
            style={styles.calendarShield}
            resizeMode="contain"
          />
          <Text style={styles.calendarTeamCode} numberOfLines={1}>
            {obtenerSiglasEquipo(partido.equipo_visitante_id, visitante?.nombre)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, minHeight: 0, backgroundColor: '#030814', paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 8 : 8 },
  container: {
    flex: 1,
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 1200 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    backgroundColor: '#030814',
    paddingHorizontal: 12,
  },
  profileScrollView: {
    flex: 1,
    minHeight: 0,
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 1200 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
  },
  scrollContainer: { flexGrow: 1, paddingBottom: 24, paddingTop: 0 },
  header: { alignItems: 'center', paddingTop: 4, paddingBottom: 4 },
  leagueLogo: { width: 170, height: 70, marginBottom: 2 },
  headerTitle: { color: '#ffffff', fontSize: 20, fontWeight: '900', letterSpacing: 1.5 },
  yellowDivider: { height: 3, backgroundColor: '#f59e0b', width: '100%', marginTop: 10, borderRadius: 2 },
  
  bannerContainer: { height: 65, backgroundColor: '#000000', marginVertical: 12, borderRadius: 8, overflow: 'hidden', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#1e293b' },
  bannerImage: { width: '100%', height: '100%' },

  filterRow: { flexDirection: 'row', justifyContent: 'center', marginVertical: 8, gap: 8 },
  chip: { paddingVertical: 5, paddingHorizontal: 12, borderRadius: 16, backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#1e293b' },
  chipActive: { backgroundColor: '#f59e0b', borderColor: '#f59e0b' },
  chipText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#060d1e', fontWeight: 'bold' },
  searchInput: { backgroundColor: '#0f172a', color: '#ffffff', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, fontSize: 13, borderWidth: 1, borderColor: '#1e293b', marginBottom: 16 },
  gridList: { paddingBottom: 24 },
  gridCard: { flex: 1 / 3, alignItems: 'center', marginBottom: 22, paddingHorizontal: 4 },
  
  logoCircle: { width: 76, height: 76, borderRadius: 38, borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.25)', backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  logoImage: { width: 52, height: 52, resizeMode: 'contain' },

  teamName: { color: '#ffffff', fontSize: 11, textAlign: 'center', fontWeight: '500', lineHeight: 14 },
  teamCode: { color: '#ffffff', fontSize: 12, fontWeight: 'bold', textAlign: 'center', marginTop: 3, letterSpacing: 0.5 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  loadingContainerPlantilla: { paddingVertical: 40, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#94a3b8', marginTop: 12, fontSize: 14 },
  emptyText: { color: '#94a3b8', textAlign: 'center', marginTop: 40 },

  immersiveHeaderContainer: {
    width: '100%',
    height: 230,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  immersiveBackgroundWatermark: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    opacity: 0.18,
    transform: [{ scale: 1.3 }],
  },
  immersiveOverlay: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(3, 8, 20, 0.85)',
  },
  teamNavigationBar: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 1200 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    zIndex: 10,
  },
  backButton: { paddingVertical: 4 },
  backText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },

  headerProfileContent: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
    marginTop: 10,
  },
  logoWrapperImmersive: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logoCircleImmersive: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  teamLogoImmersive: {
    width: 72,
    height: 72,
    resizeMode: 'contain',
  },
  heartButtonImmersive: {
    position: 'absolute',
    right: -10,
    top: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    padding: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 4,
  },
  teamTitleImmersive: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  teamRecordRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: 10,
  },
  teamRecordCard: {
    width: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    borderRadius: 8,
    borderBottomWidth: 2.5,
  },
  teamRecordValue: {
    fontSize: 17,
    fontWeight: '900',
  },
  teamRecordLabel: {
    fontSize: 14,
    fontWeight: '900',
  },
  teamRecordError: {
    fontSize: 10,
    marginTop: 4,
  },

  greenBannerContainer: {
    width: '100%',
    height: 42,
    backgroundColor: '#10b981',
    overflow: 'hidden',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#059669',
  },
  marqueeTrack: {
    flexDirection: 'row',
    width: 2000,
  },
  greenBannerText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  tabsContainer: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    paddingHorizontal: 16, 
    marginBottom: 20, 
    gap: 8,
  },
  tabButtonCard: { 
    flex: 1,
    backgroundColor: '#0f172a',
    paddingVertical: 10, 
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonCardActive: { 
    backgroundColor: '#2563eb',
    borderColor: '#3b82f6',
  },
  tabTextCard: { 
    color: '#94a3b8', 
    fontSize: 10, 
    fontWeight: 'bold',
    textAlign: 'center',
  },
  tabTextCardActive: { 
    color: '#ffffff', 
  },

  infoSection: { paddingHorizontal: 16 },
  teamStatsSection: { paddingHorizontal: 16, paddingBottom: 8 },
  teamStatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 18,
  },
  teamStatCard: {
    width: '48%',
    minHeight: 122,
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },
  teamStatAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: '#22c55e',
  },
  teamStatTitle: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  teamStatValue: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 32,
  },
  teamStatAverage: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 4,
  },
  teamFormCard: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    marginBottom: 14,
  },
  teamStatsHeading: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 12,
  },
  teamFormRow: { flexDirection: 'row-reverse', gap: 8 },
  teamFormResult: {
    width: 34,
    height: 34,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teamFormWin: { backgroundColor: '#15803d' },
  teamFormDraw: { backgroundColor: '#a16207' },
  teamFormLoss: { backgroundColor: '#b91c1c' },
  teamFormResultText: { color: '#ffffff', fontSize: 14, fontWeight: '900' },
  teamStatsSubtle: { color: '#64748b', fontSize: 12, paddingVertical: 3 },
  teamGeneralCard: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
    marginBottom: 10,
  },
  teamTopPlayersCard: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    marginBottom: 10,
  },
  teamTopPlayersLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  teamTopPlayersList: {
    gap: 10,
  },
  teamTopPlayerCategorySection: {
    gap: 8,
  },
  teamTopPlayerCategoryHeading: {
    color: '#22c55e',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  teamTopPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    backgroundColor: '#111c2f',
    borderWidth: 1,
    borderColor: '#24324a',
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  teamTopPlayerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#475569',
  },
  teamTopPlayerRankBadge: {
    width: 38,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
  },
  teamTopPlayerRankBadgeFirst: {
    backgroundColor: '#064e3b',
    borderColor: '#16a34a',
  },
  teamTopPlayerRankText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  teamTopPlayerRankTextFirst: {
    color: '#4ade80',
  },
  teamTopPlayerInfo: {
    flex: 1,
    minWidth: 0,
  },
  teamTopPlayerName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  teamTopPlayerMetric: {
    width: 86,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  teamTopPlayerMetricValue: {
    color: '#ffffff',
    fontSize: 22,
    lineHeight: 25,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  teamTopPlayerMetricLabel: {
    color: '#94a3b8',
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'right',
  },
  teamGeneralRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    gap: 10,
  },
  teamGeneralLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  teamGeneralValue: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
  teamGoalsSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  teamGoalsRank: {
    color: '#22c55e',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  teamStatsMessage: {
    color: '#94a3b8',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
  calendarSection: { paddingHorizontal: 16, paddingBottom: 8 },
  calendarSectionTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  resultsTitle: { marginTop: 24 },
  calendarEmptyText: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 18,
    backgroundColor: '#0a1222',
    borderRadius: 8,
    marginBottom: 8,
  },
  calendarMatch: {
    overflow: 'hidden',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#1e3558',
    backgroundColor: '#0c182b',
    marginBottom: 10,
  },
  calendarDateBar: {
    backgroundColor: '#102d58',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  calendarDateText: {
    color: '#dbeafe',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  calendarMatchRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  calendarTeamSide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 7,
  },
  calendarTeamSideRight: { justifyContent: 'flex-start' },
  calendarTeamCode: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '900',
    flexShrink: 1,
  },
  calendarShield: { width: 34, height: 38 },
  calendarScoreBox: {
    minWidth: 88,
    paddingHorizontal: 8,
    paddingVertical: 9,
    marginHorizontal: 8,
    borderRadius: 6,
    backgroundColor: '#07101e',
    borderWidth: 1,
    borderColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarScoreText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },

  stadiumImageContainer: { 
    width: '100%',
    aspectRatio: 1080 / 810, 
    borderRadius: 12, 
    overflow: 'hidden', 
    marginBottom: 16, 
    borderWidth: 1, 
    borderColor: '#1e293b', 
  },
  stadiumImage: { 
    width: '100%', 
    height: '100%', 
  },

  sectionMainTitle: { color: '#ffffff', fontSize: 16, fontWeight: '900', marginBottom: 12 },
  stadiumInfoBox: { backgroundColor: '#0f172a', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#1e293b', marginBottom: 16 },
  stadiumLabel: { color: '#22c55e', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
  stadiumName: { color: '#ffffff', fontSize: 15, fontWeight: 'bold', marginBottom: 6 },
  stadiumDetail: { color: '#94a3b8', fontSize: 13, marginTop: 3 },
  socialSectionContainer: { marginTop: 10 },
  socialSectionLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '800', letterSpacing: 1, marginBottom: 10 },
  socialIconsRow: { flexDirection: 'row', gap: 14 },
  socialIconButton: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 4, elevation: 5 },
  backButtonSimple: { backgroundColor: '#3b82f6', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8 },
  backButtonTextSimple: { color: '#ffffff', fontWeight: 'bold' },

  // Estilos visuales exactos para la Plantilla de Jugadores
  grupoPlantillaContainer: {
    marginBottom: 20,
  },
  grupoPlantillaTitulo: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 10,
  },
  grupoPlantillaLista: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    overflow: 'hidden',
  },
  jugadorRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  jugadorRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: 100,
  },
  jugadorDorsal: {
    color: '#22c55e',
    fontSize: 16,
    fontWeight: '900',
    width: 26,
    textAlign: 'right',
  },
  jugadorDorsalPlaceholder: {
    color: '#64748b',
  },
  jugadorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
  },
  jugadorDividerVertical: {
    width: 2,
    height: 26,
    backgroundColor: '#2563eb',
    marginLeft: 4,
  },
  jugadorNombre: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
    flex: 1,
    marginLeft: 12,
  },
  jugadorInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  jugadorMeta: {
    color: '#94a3b8',
    fontSize: 12,
    marginLeft: 12,
    marginTop: 3,
  },
});