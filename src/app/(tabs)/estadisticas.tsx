import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentRef } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Platform,
  StatusBar as RNStatusBar,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FotoJugador } from '../../components/FotoJugador';
import { useThemeContext, useThemedStyles } from '../../context/ThemeContext';
import {
  CATEGORIAS_TOP_JUGADORES,
  obtenerColumnaMetricaJugador,
  obtenerPuestosCompetitivos,
  ordenarJugadoresPorCategoria,
} from '../../services/rankingJugadores';
import {
  getEstadisticasTorneo,
  type EstadisticaEquipoTorneo,
  type JugadorEstadisticaTorneo,
} from '../../services/estadisticasService';
import { obtenerUrlFotoJugador } from '../../utils/fotosJugadores';

type EstadisticaEquipo = EstadisticaEquipoTorneo & {
  fotoUrl?: string;
  club?: string;
};
type EstadisticaJugador = JugadorEstadisticaTorneo & {
  fotoUrl?: string | null;
  club?: string;
};

interface RestauracionEstadisticas {
  scrollY: number;
  metric: string | null;
}

type CampoMetricaEquipo =
  | 'goles'
  | 'goles_encajados'
  | 'vallas_invictas'
  | 'remates'
  | 'remates_a_puerta'
  | 'tiros_esquina'
  | 'faltas'
  | 'fueras_de_juego'
  | 'tarjetas_amarillas'
  | 'tarjetas_rojas';

const TORNEO_ID = 1;

const contarEmpatesPrimerPuesto = <T,>(
  elementos: T[],
  obtenerValor: (elemento: T) => number,
): number => {
  if (elementos.length === 0) return 0;
  const valorLider = obtenerValor(elementos[0]);
  return elementos.filter((elemento) => obtenerValor(elemento) === valorLider)
    .length;
};

// URL global del logotipo oficial de la liga
const LOGO_LIGA_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/hondubet.jpeg';

// URL del banner institucional mostrado en la vista principal
const BANNER_UNIDOS_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/banners/banner-unidos-por-el-futbol.png';

const categoriasEstadisticasEquipo = [
  { id: 'equipo_goles', titulo: 'GOLES', unidad: 'GOLES', totalDetalle: 12 },
  { id: 'equipo_goles_encajados', titulo: 'GOLES ENCAJADOS', unidad: 'ENCAJADOS', totalDetalle: 12 },
  { id: 'equipo_vallas_invictas', titulo: 'VALLAS INVICTAS', unidad: 'VALLAS INVICTAS', totalDetalle: 12 },
  { id: 'equipo_remates', titulo: 'REMATES', unidad: 'REMATES', totalDetalle: 12 },
  { id: 'equipo_remates_a_puerta', titulo: 'REMATES A PORTERÍA', unidad: 'A PORTERÍA', totalDetalle: 12 },
  { id: 'equipo_tiros_esquina', titulo: 'TIROS DE ESQUINA', unidad: 'ESQUINAS', totalDetalle: 12 },
  { id: 'equipo_faltas', titulo: 'FALTAS', unidad: 'FALTAS', totalDetalle: 12 },
  { id: 'equipo_fueras_de_juego', titulo: 'FUERAS DE JUEGO', unidad: 'FUERAS DE JUEGO', totalDetalle: 12 },
  { id: 'equipo_tarjetas_amarillas', titulo: 'TARJETAS AMARILLAS', unidad: 'AMARILLAS', totalDetalle: 12 },
  { id: 'equipo_tarjetas_rojas', titulo: 'TARJETAS ROJAS', unidad: 'ROJAS', totalDetalle: 12 },
];

export default function EstadisticasScreen() {
  const { colors, isDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const { width: windowWidth } = useWindowDimensions();
  const useDesktopGrid = Platform.OS === 'web' && windowWidth >= 1024;
  const router = useRouter();
  const params = useLocalSearchParams();
  const rawRestoreScrollY = Array.isArray(params.restoreScrollY)
    ? params.restoreScrollY[0]
    : params.restoreScrollY;
  const rawRestoreMetric = Array.isArray(params.restoreMetric)
    ? params.restoreMetric[0]
    : params.restoreMetric;
  const [activeTab, setActiveTab] = useState<'equipo' | 'jugador'>('equipo');
  const [vistaDetalleCategoria, setVistaDetalleCategoria] = useState<any | null>(null);

  const [equiposDataState, setEquiposDataState] = useState<EstadisticaEquipo[]>([]);
  const [jugadoresDataState, setJugadoresDataState] = useState<EstadisticaJugador[]>([]);
  const [errorEstadisticasEquipos, setErrorEstadisticasEquipos] =
    useState<string | null>(null);
  const [errorEstadisticasJugadores, setErrorEstadisticasJugadores] =
    useState<string | null>(null);
  const [equiposDatosListos, setEquiposDatosListos] = useState(false);
  const [cargandoJugadores, setCargandoJugadores] = useState(false);
  const [restauracionPendiente, setRestauracionPendiente] =
    useState<RestauracionEstadisticas | null>(null);

  const solicitudEstadisticasRef = useRef(0);
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollOffsetRef = useRef<number>(0);
  const expandedScrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const expandedScrollOffsetRef = useRef<number>(0);

  useEffect(() => {
    const backAction = () => {
      if (vistaDetalleCategoria) {
        setVistaDetalleCategoria(null);
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [vistaDetalleCategoria]);

  useEffect(() => {
    if (!vistaDetalleCategoria) {
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({ y: scrollOffsetRef.current, animated: false });
      }, 50);
    }
  }, [vistaDetalleCategoria]);

  const cargarDatosSupabase = useCallback(async () => {
    const cargarEquipos = activeTab === 'equipo';
    const solicitud = ++solicitudEstadisticasRef.current;
    try {
      if (cargarEquipos) {
        setEquiposDatosListos(false);
        setErrorEstadisticasEquipos(null);
        setEquiposDataState([]);
      } else {
        setCargandoJugadores(true);
        setErrorEstadisticasJugadores(null);
        setJugadoresDataState([]);
      }

      const datos = await getEstadisticasTorneo(TORNEO_ID);
      if (solicitud !== solicitudEstadisticasRef.current) return;
      setEquiposDataState(datos.equipos);
      setJugadoresDataState(
        datos.jugadores.map((jugador) => ({
          ...jugador,
          fotoUrl: obtenerUrlFotoJugador(jugador.fotoUrl ?? undefined),
        })),
      );
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error inesperado.';
      if (solicitud !== solicitudEstadisticasRef.current) return;
      console.error(
        'Error al cargar las estadísticas del torneo:',
        error,
      );
      if (cargarEquipos) {
        setErrorEstadisticasEquipos(
          `No se pudieron cargar las estadísticas de equipos: ${mensaje}`,
        );
      } else {
        setErrorEstadisticasJugadores(
          `No se pudieron cargar las estadísticas de jugadores: ${mensaje}`,
        );
      }
    } finally {
      if (solicitud === solicitudEstadisticasRef.current) {
        if (cargarEquipos) setEquiposDatosListos(true);
        else setCargandoJugadores(false);
      }
    }
  }, [activeTab]);

  useFocusEffect(
    useCallback(() => {
      void cargarDatosSupabase();
      return () => {
        solicitudEstadisticasRef.current += 1;
      };
    }, [cargarDatosSupabase]),
  );

  const categoriasEstadisticasJugador = [
    ...CATEGORIAS_TOP_JUGADORES.map((categoria) => ({
      ...categoria,
      totalDetalle: 10,
    })),
    { id: 'tarjetas_amarillas', titulo: 'TARJETAS AMARILLAS', unidad: 'AMARILLAS', totalDetalle: 10 },
    { id: 'tarjetas_rojas', titulo: 'TARJETAS ROJAS', unidad: 'ROJAS', totalDetalle: 10 },
  ];

  const obtenerCampoMetricaEquipo = (categoriaId: string): CampoMetricaEquipo => {
     switch (categoriaId) {
      case 'equipo_goles_encajados':
        return 'goles_encajados';
      case 'equipo_vallas_invictas':
        return 'vallas_invictas';
      case 'equipo_remates':
        return 'remates';
      case 'equipo_remates_a_puerta':
        return 'remates_a_puerta';
      case 'equipo_tiros_esquina':
        return 'tiros_esquina';
      case 'equipo_faltas':
        return 'faltas';
      case 'equipo_fueras_de_juego':
        return 'fueras_de_juego';
      case 'equipo_tarjetas_amarillas':
        return 'tarjetas_amarillas';
      case 'equipo_tarjetas_rojas':
        return 'tarjetas_rojas';
      default:
        return 'goles';
    }
  };

  const ordenarEquiposPorCategoria = (
    equipos: EstadisticaEquipo[],
    categoriaId: string,
  ): EstadisticaEquipo[] => {
    switch (categoriaId) {
      case 'equipo_goles_encajados':
        return [...equipos].sort(
          (a, b) => a.goles_encajados - b.goles_encajados,
        );
      case 'equipo_vallas_invictas':
        return [...equipos].sort(
          (a, b) => b.vallas_invictas - a.vallas_invictas,
        );
      case 'equipo_remates':
        return [...equipos].sort((a, b) => b.remates - a.remates);
      case 'equipo_remates_a_puerta':
        return [...equipos].sort(
          (a, b) => b.remates_a_puerta - a.remates_a_puerta,
        );
      case 'equipo_tiros_esquina':
        return [...equipos].sort((a, b) => b.tiros_esquina - a.tiros_esquina);
      case 'equipo_faltas':
        return [...equipos].sort((a, b) => b.faltas - a.faltas);
      case 'equipo_fueras_de_juego':
        return [...equipos].sort(
          (a, b) => b.fueras_de_juego - a.fueras_de_juego,
        );
      case 'equipo_tarjetas_amarillas':
        return [...equipos].sort(
          (a, b) => b.tarjetas_amarillas - a.tarjetas_amarillas,
        );
      case 'equipo_tarjetas_rojas':
        return [...equipos].sort(
          (a, b) => b.tarjetas_rojas - a.tarjetas_rojas,
        );
      default:
        return [...equipos].sort((a, b) => b.goles - a.goles);
    }
  };

  const categoriasConMetricaPositiva = new Set([
    'equipo_remates',
    'equipo_remates_a_puerta',
    'equipo_tiros_esquina',
    'equipo_faltas',
    'equipo_fueras_de_juego',
    'equipo_tarjetas_amarillas',
    'equipo_tarjetas_rojas',
  ]);
  const obtenerEquiposPorCategoria = (
    equipos: EstadisticaEquipo[],
    categoriaId: string,
  ): EstadisticaEquipo[] => {
    const equiposOrdenados = ordenarEquiposPorCategoria(equipos, categoriaId);
    if (!categoriasConMetricaPositiva.has(categoriaId)) {
      return equiposOrdenados;
    }

    const campoMetrica = obtenerCampoMetricaEquipo(categoriaId);
    return equiposOrdenados.filter((equipo) => equipo[campoMetrica] > 0);
  };

  const totalDetalleCount = vistaDetalleCategoria?.totalDetalle || 10;
  const datosListadoDetalle =
    activeTab === 'equipo' && vistaDetalleCategoria
      ? obtenerEquiposPorCategoria(
          equiposDataState,
          vistaDetalleCategoria.id,
        )
      : activeTab === 'equipo'
        ? equiposDataState
        : ordenarJugadoresPorCategoria(
            jugadoresDataState,
            vistaDetalleCategoria?.id ?? 'maximo_goleador',
          );
  const campoMetricaDetalle = vistaDetalleCategoria
    ? obtenerCampoMetricaEquipo(vistaDetalleCategoria.id)
    : 'goles';
  const obtenerValorDetalle = (item: any): number =>
    activeTab === 'equipo'
      ? Number(item?.[campoMetricaDetalle] ?? 0)
      : Number(
          item?.[
            obtenerColumnaMetricaJugador(
              vistaDetalleCategoria?.id ?? 'maximo_goleador',
            )
          ] ?? 0,
        );
  const puestosDetalle = obtenerPuestosCompetitivos(
    datosListadoDetalle,
    obtenerValorDetalle,
  );
  const empatadosPrimeroDetalle = contarEmpatesPrimerPuesto(
    datosListadoDetalle,
    obtenerValorDetalle,
  );
  const cantidadLideresDetalle = datosListadoDetalle.length
    ? empatadosPrimeroDetalle
    : 1;
  const lideresDetalle = datosListadoDetalle.length
    ? datosListadoDetalle.slice(0, empatadosPrimeroDetalle)
    : [null];
  const restoDetalle = datosListadoDetalle.slice(
    empatadosPrimeroDetalle,
    Math.max(totalDetalleCount, empatadosPrimeroDetalle),
  );
  const detalleSinEquiposConMetrica =
    activeTab === 'equipo' &&
    vistaDetalleCategoria &&
    categoriasConMetricaPositiva.has(vistaDetalleCategoria.id) &&
    datosListadoDetalle.length === 0;
  const cantidadFilasDetalle = Math.max(
    categoriasConMetricaPositiva.has(vistaDetalleCategoria?.id)
      ? restoDetalle.length
      : totalDetalleCount - cantidadLideresDetalle,
    restoDetalle.length,
  );

  const abrirPerfilEquipo = useCallback(
    (equipo: EstadisticaEquipo | null | undefined, expandedMetric: string | null) => {
      if (!equipo || !Number.isInteger(equipo.equipoId)) return;
      const scrollY = expandedMetric
        ? expandedScrollOffsetRef.current
        : scrollOffsetRef.current;
      router.push({
        pathname: '/(tabs)/equipos',
        params: {
          id: String(equipo.equipoId),
          from: 'estadisticas',
          scrollY: String(scrollY),
          expandedMetric: expandedMetric ?? 'null',
        },
      });
    },
    [router],
  );

  useEffect(() => {
    if (rawRestoreScrollY === undefined) return;
    const scrollY = Number(rawRestoreScrollY);
    if (!Number.isFinite(scrollY) || scrollY < 0) return;

    const metricId =
      rawRestoreMetric && rawRestoreMetric !== 'null' ? rawRestoreMetric : null;
    const metric = metricId
      ? categoriasEstadisticasEquipo.find((categoria) => categoria.id === metricId) ?? null
      : null;
    if (metricId && !metric) return;

    const frame = requestAnimationFrame(() => {
      setActiveTab('equipo');
      setVistaDetalleCategoria(metric);
      setRestauracionPendiente({ scrollY, metric: metric?.id ?? null });
    });
    return () => cancelAnimationFrame(frame);
  }, [rawRestoreMetric, rawRestoreScrollY]);

  useEffect(() => {
    if (
      !restauracionPendiente ||
      !equiposDatosListos ||
      activeTab !== 'equipo' ||
      (vistaDetalleCategoria?.id ?? null) !== restauracionPendiente.metric
    ) {
      return;
    }

    const scrollRef = restauracionPendiente.metric
      ? expandedScrollViewRef.current
      : scrollViewRef.current;
    if (!scrollRef) return;

    const frame = requestAnimationFrame(() => {
      scrollRef.scrollTo({ y: restauracionPendiente.scrollY, animated: false });
      if (restauracionPendiente.metric) {
        expandedScrollOffsetRef.current = restauracionPendiente.scrollY;
      } else {
        scrollOffsetRef.current = restauracionPendiente.scrollY;
      }
      setRestauracionPendiente(null);
      router.setParams({ restoreScrollY: undefined, restoreMetric: undefined });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    activeTab,
    equiposDatosListos,
    restauracionPendiente,
    router,
    vistaDetalleCategoria?.id,
  ]);

  return (
    <SafeAreaView
      nativeID="liga-scrollbar-estadisticas"
      style={styles.safeArea}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {vistaDetalleCategoria ? (
        <View style={styles.detalleFixedContainer}>
          <ScrollView
            ref={expandedScrollViewRef}
            style={styles.expandedScrollView}
            contentContainerStyle={styles.expandedScrollContent}
            showsVerticalScrollIndicator={false}
            onScroll={(event) => {
              expandedScrollOffsetRef.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
          >
          <View style={styles.contentWrapperFixed}>
            
            <TouchableOpacity
              style={styles.volverButtonReferencia}
              activeOpacity={0.7}
              onPress={() => setVistaDetalleCategoria(null)}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
              <Text style={styles.volverTextReferencia}>Volver</Text>
            </TouchableOpacity>

            <View style={styles.headerFixed}>
              <Image source={{ uri: LOGO_LIGA_URL }} style={styles.leagueLogoFixed} resizeMode="contain" />
              <Text style={styles.headerTitleFixed}>ESTADÍSTICAS</Text>
            </View>

            <View style={styles.unifiedCardContainer}>
              <Text style={styles.detalleMainTitle}>{vistaDetalleCategoria.titulo}</Text>

              {detalleSinEquiposConMetrica ? (
                <Text style={styles.emptyMetricText}>
                  Sin equipos con datos para esta métrica
                </Text>
              ) : (
                <>
              {lideresDetalle.map((liderDetalleItem, idx) => {
                const valorLider =
                  liderDetalleItem !== null
                    ? obtenerValorDetalle(liderDetalleItem)
                    : 0;
                return (
                  <View
                      key={`lider-${activeTab}-${vistaDetalleCategoria.id}-${liderDetalleItem?.id ?? 'sin-id'}-${idx}`}
                    style={styles.unifiedTopItem}
                  >
                    <View style={styles.statCardTopLeft}>
                      <View style={styles.greenIndicatorBar} />
                      <View style={styles.unifiedBadgeBox}>
                        <Text style={styles.unifiedBadgeText}>1</Text>
                      </View>
                      {activeTab === 'equipo' ? (
                        <TouchableOpacity
                          style={styles.teamProfilePressableCompact}
                          activeOpacity={0.75}
                          disabled={!liderDetalleItem?.equipoId}
                          onPress={() =>
                            abrirPerfilEquipo(
                              liderDetalleItem as EstadisticaEquipo,
                              vistaDetalleCategoria.id,
                            )
                          }
                        >
                          <Image
                            source={{ uri: liderDetalleItem?.escudoUrl ?? undefined }}
                            style={styles.unifiedTeamTopAvatar}
                            resizeMode="contain"
                          />
                          <View style={[styles.statTopTextContainer, styles.expandedTeamNameContainer]}>
                            <Text style={styles.statTopName} numberOfLines={1}>
                              {liderDetalleItem?.nombre || 'Esperando datos'}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      ) : (
                        <>
                          <FotoJugador
                            uri={liderDetalleItem?.fotoUrl}
                            style={styles.unifiedTopAvatar}
                          />
                          <View style={styles.statTopTextContainer}>
                            <Text style={styles.statTopName} numberOfLines={1}>
                              {liderDetalleItem?.nombre || 'Esperando datos'}
                            </Text>
                            <View style={styles.statClubRow}>
                              {liderDetalleItem?.escudoUrl ? (
                                <Image
                                  source={{ uri: liderDetalleItem.escudoUrl }}
                                  style={styles.statMiniEscudo}
                                  resizeMode="contain"
                                />
                              ) : null}
                              <Text style={styles.statClubName} numberOfLines={1}>
                                {liderDetalleItem?.club || 'Club Deportivo'}
                              </Text>
                            </View>
                          </View>
                        </>
                      )}
                    </View>
                    <View style={styles.statTopValueBox}>
                      <Text style={styles.unifiedTopValueNumber}>
                        {valorLider}
                      </Text>
                      <Text style={styles.unifiedTopValueLabel}>
                        {vistaDetalleCategoria.unidad}
                      </Text>
                    </View>
                  </View>
                );
              })}

              <View style={styles.unifiedListContainer}>
                {Array.from({ length: cantidadFilasDetalle }).map((_, idx) => {
                  const item = restoDetalle[idx];
                  const indiceListado = empatadosPrimeroDetalle + idx;
                  const puestoReal =
                    item !== undefined
                      ? puestosDetalle[indiceListado] ?? indiceListado + 1
                      : datosListadoDetalle.length
                        ? indiceListado + 1
                        : idx + 2;
                  const valorItemDetalle = item
                    ? obtenerValorDetalle(item)
                    : 0;
                  return (
                    <View
                      key={`${activeTab}-${vistaDetalleCategoria.id}-${item?.id ?? 'sin-id'}-${idx}`}
                      style={styles.unifiedRowItem}
                    >
                      <View style={styles.statRowLeft}>
                        <Text style={styles.statRowPuesto}>{puestoReal}</Text>
                        {activeTab === 'equipo' ? (
                          <TouchableOpacity
                            style={styles.teamProfilePressable}
                            activeOpacity={0.75}
                            disabled={!item?.equipoId}
                            onPress={() =>
                              abrirPerfilEquipo(
                                item as EstadisticaEquipo,
                                vistaDetalleCategoria.id,
                              )
                            }
                          >
                            <Image
                              source={{ uri: item?.escudoUrl ?? undefined }}
                              style={styles.unifiedTeamRowAvatar}
                              resizeMode="contain"
                            />
                            <View style={[styles.statTopTextContainer, styles.expandedTeamNameContainer]}>
                              <Text style={styles.statRowName} numberOfLines={1}>
                                {item?.nombre || 'Esperando datos'}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        ) : (
                          <>
                            <FotoJugador
                              uri={item?.fotoUrl}
                              style={styles.unifiedRowAvatar}
                            />
                            <View style={styles.statTopTextContainer}>
                              <Text style={styles.statRowName} numberOfLines={1}>
                                {item?.nombre || 'Esperando datos'}
                              </Text>
                              <View style={styles.statClubRow}>
                                {item?.escudoUrl ? (
                                  <Image
                                    source={{ uri: item.escudoUrl }}
                                    style={styles.statMiniEscudo}
                                    resizeMode="contain"
                                  />
                                ) : null}
                                <Text style={styles.statClubName} numberOfLines={1}>
                                  {item?.club || 'Club Deportivo'}
                                </Text>
                              </View>
                            </View>
                          </>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.unifiedRowValueNumber,
                          activeTab === 'equipo' && styles.expandedTeamValue,
                        ]}
                      >
                        {valorItemDetalle}
                      </Text>
                    </View>
                  );
                })}
              </View>
                </>
              )}
            </View>

          </View>
          </ScrollView>
        </View>
      ) : (
        <ScrollView 
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContainer} 
          showsVerticalScrollIndicator={false}
          onScroll={(event) => {
            scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
        >
          <View style={styles.contentWrapper}>
            
            <View style={styles.header}>
              <Image source={{ uri: LOGO_LIGA_URL }} style={styles.leagueLogo} resizeMode="contain" />
              <Text style={styles.headerTitle}>ESTADÍSTICAS</Text>
            </View>

            <View style={styles.institutionalBannerContainer}>
              <Image
                source={{ uri: BANNER_UNIDOS_URL }}
                style={styles.institutionalBannerImage}
                resizeMode="contain"
              />
            </View>

            <View style={styles.tabContainer}>
              <TouchableOpacity
                style={[styles.tabButton, activeTab === 'equipo' && styles.activeTabButton]}
                onPress={() => setActiveTab('equipo')}
                activeOpacity={0.8}
              >
                <Text style={[styles.tabText, activeTab === 'equipo' && styles.activeTabText]} numberOfLines={1}>
                  Equipos
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabButton, activeTab === 'jugador' && styles.activeTabButton]}
                onPress={() => setActiveTab('jugador')}
                activeOpacity={0.8}
              >
                <Text style={[styles.tabText, activeTab === 'jugador' && styles.activeTabText]} numberOfLines={1}>
                  Jugadores
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.contentContainer}>
              
              {activeTab === 'equipo' && (
                <View
                  style={[
                    styles.goleadoresWrapper,
                    useDesktopGrid && styles.goleadoresGrid,
                  ]}
                >
                  {errorEstadisticasEquipos ? (
                    <View>
                      <Text style={styles.playerStatsError}>
                        {errorEstadisticasEquipos}
                      </Text>
                      <TouchableOpacity
                        style={styles.verTodosButton}
                        activeOpacity={0.7}
                        onPress={() => void cargarDatosSupabase()}
                      >
                        <Text style={styles.verTodosText}>REINTENTAR</Text>
                      </TouchableOpacity>
                    </View>
                  ) : !equiposDatosListos ? (
                    <View>
                      <ActivityIndicator size="large" color="#22c55e" />
                      <Text style={styles.emptyMetricText}>
                        Cargando estadísticas de equipos...
                      </Text>
                    </View>
                  ) : equiposDataState.length === 0 ? (
                    <Text style={styles.emptyMetricText}>
                      No hay estadísticas de equipos para este torneo.
                    </Text>
                  ) : (
                    categoriasEstadisticasEquipo.map((cat) => {
                    const campoMetrica = obtenerCampoMetricaEquipo(cat.id);
                    const filtrarConMetricaPositiva =
                      categoriasConMetricaPositiva.has(cat.id);
                    const equiposCategoria = obtenerEquiposPorCategoria(
                      equiposDataState,
                      cat.id,
                    );
                    const puestosEquiposCategoria =
                      obtenerPuestosCompetitivos(
                        equiposCategoria,
                        (equipo) => equipo[campoMetrica],
                      );
                    const empatadosPrimeroEquipos =
                      contarEmpatesPrimerPuesto(
                        equiposCategoria,
                        (equipo) => equipo[campoMetrica],
                      );
                    const lideresEquiposResumen = equiposCategoria.length
                      ? equiposCategoria.slice(0, empatadosPrimeroEquipos)
                      : [null];
                    const cantidadFilasEquiposResumen =
                      equiposCategoria.length > 0
                        ? filtrarConMetricaPositiva
                          ? Math.min(
                              Math.max(0, 4 - empatadosPrimeroEquipos),
                              Math.max(
                                0,
                                equiposCategoria.length -
                                  empatadosPrimeroEquipos,
                              ),
                            )
                          : Math.max(3, 4 - empatadosPrimeroEquipos)
                        : filtrarConMetricaPositiva
                          ? 0
                          : 3;
                    const restoEquiposCategoria = equiposCategoria.slice(
                      empatadosPrimeroEquipos,
                      empatadosPrimeroEquipos +
                        cantidadFilasEquiposResumen,
                    );
                    const filasEquiposCategoria = Array.from({
                      length: cantidadFilasEquiposResumen,
                    }).map((_, idx) => {
                      const equipoItem = restoEquiposCategoria[idx];
                      const indiceListado = empatadosPrimeroEquipos + idx;
                      return {
                        puesto:
                          equipoItem !== undefined
                            ? puestosEquiposCategoria[indiceListado] ??
                              indiceListado + 1
                            : equiposCategoria.length
                              ? indiceListado + 1
                              : idx + 2,
                        equipoItem,
                      };
                    });
                    const liderEquipoCategoria = equiposCategoria[0] || null;

                    return (
                    <View
                      key={cat.id}
                      style={[
                        styles.statCardContainerEquipo,
                        useDesktopGrid && styles.statCardDesktop,
                      ]}
                    >
                      <Text style={styles.statCardTitle}>{cat.titulo}</Text>

                      {filtrarConMetricaPositiva && !liderEquipoCategoria ? (
                        <Text style={styles.emptyMetricText}>
                          Sin equipos con datos para esta métrica
                        </Text>
                      ) : (
                        <>
                      {lideresEquiposResumen.map((equipoLider, idx) => (
                        <View
                          key={`${cat.id}-lider-${equipoLider?.id ?? 'sin-id'}-${idx}`}
                          style={styles.teamTopCard}
                        >
                          <View style={styles.teamTopCardLeft}>
                            <View style={styles.greenIndicatorBar} />
                            <View style={styles.teamBadgeBox}>
                              <Text style={styles.teamBadgeText}>1</Text>
                            </View>
                            <TouchableOpacity
                              style={styles.teamProfilePressable}
                              activeOpacity={0.75}
                              disabled={!equipoLider?.equipoId}
                              onPress={() =>
                                abrirPerfilEquipo(equipoLider, null)
                              }
                            >
                              <Image
                                source={
                                  equipoLider?.escudoUrl
                                    ? { uri: equipoLider.escudoUrl }
                                    : undefined
                                }
                                style={styles.teamTopEscudo}
                                resizeMode="contain"
                              />
                              <View style={styles.teamTopTextContainer}>
                                <Text
                                  style={styles.teamTopName}
                                  numberOfLines={2}
                                >
                                  {equipoLider?.nombre ||
                                    'Esperando datos de API'}
                                </Text>
                                <Text style={styles.teamTopSubtitle}>
                                  Líder
                                </Text>
                              </View>
                            </TouchableOpacity>
                          </View>
                          <View style={styles.statTopValueBox}>
                            <Text style={styles.statTopValueNumber}>
                              {equipoLider?.[campoMetrica] ?? 0}
                            </Text>
                            <Text style={styles.statTopValueLabel}>
                              {cat.unidad}
                            </Text>
                          </View>
                        </View>
                      ))}

                      <View style={styles.statCardList}>
                        {filasEquiposCategoria.map(({ puesto, equipoItem }, idx) => {
                          return (
                            <View
                              key={`${cat.id}-${puesto}-${equipoItem?.equipoId ?? 'sin-equipo'}-${idx}`}
                              style={styles.statRowItem}
                            >
                              <View style={styles.statRowLeft}>
                                <Text style={styles.statRowPuesto}>
                                  {puesto}
                                </Text>
                                <TouchableOpacity
                                  style={styles.teamProfilePressable}
                                  activeOpacity={0.75}
                                  disabled={!equipoItem?.equipoId}
                                  onPress={() => abrirPerfilEquipo(equipoItem, null)}
                                >
                                  <Image
                                    source={
                                      equipoItem?.escudoUrl
                                        ? { uri: equipoItem.escudoUrl }
                                        : undefined
                                    }
                                    style={styles.statRowAvatar}
                                    resizeMode="contain"
                                  />
                                  <View style={styles.statRowTextContainer}>
                                    <Text style={styles.statRowName} numberOfLines={1}>
                                      {equipoItem?.nombre || 'Esperando datos'}
                                    </Text>
                                  </View>
                                </TouchableOpacity>
                              </View>
                              <Text style={styles.statRowValueNumber}>
                                {equipoItem?.[campoMetrica] ?? 0}
                              </Text>
                            </View>
                          );
                          },
                        )}
                      </View>
                        </>
                      )}

                      <TouchableOpacity
                        style={styles.verTodosButton}
                        activeOpacity={0.7}
                        onPress={() => setVistaDetalleCategoria(cat)}
                      >
                        <Text style={styles.verTodosText}>VER TODOS →</Text>
                      </TouchableOpacity>
                    </View>
                    );
                    })
                  )}
                </View>
              )}

              {activeTab === 'jugador' && (
                <View
                  style={[
                    styles.goleadoresWrapper,
                    useDesktopGrid && styles.goleadoresGrid,
                  ]}
                >
                  {cargandoJugadores ? (
                    <View>
                      <ActivityIndicator size="large" color="#22c55e" />
                      <Text style={styles.emptyMetricText}>
                        Cargando estadísticas de jugadores...
                      </Text>
                    </View>
                  ) : errorEstadisticasJugadores &&
                  jugadoresDataState.length === 0 ? (
                    <View>
                      <Text style={styles.playerStatsError}>
                        {errorEstadisticasJugadores}
                      </Text>
                      <TouchableOpacity
                        style={styles.verTodosButton}
                        activeOpacity={0.7}
                        onPress={() => void cargarDatosSupabase()}
                      >
                        <Text style={styles.verTodosText}>REINTENTAR</Text>
                      </TouchableOpacity>
                    </View>
                  ) : jugadoresDataState.length === 0 ? (
                    <Text style={styles.emptyMetricText}>
                      No hay estadísticas de jugadores para este torneo.
                    </Text>
                  ) : (
                    <>
                      {errorEstadisticasJugadores ? (
                        <Text style={styles.playerStatsError}>
                          {errorEstadisticasJugadores}
                        </Text>
                      ) : null}
                  {categoriasEstadisticasJugador.map((cat) => {
                    const jugadoresCategoria = ordenarJugadoresPorCategoria(
                      jugadoresDataState,
                      cat.id,
                    );
                    const columnaMetrica = obtenerColumnaMetricaJugador(cat.id);
                    const puestosCategoria = obtenerPuestosCompetitivos(
                      jugadoresCategoria,
                      (jugador) => jugador[columnaMetrica],
                    );
                    const empatadosPrimero = contarEmpatesPrimerPuesto(
                      jugadoresCategoria,
                      (jugador) => jugador[columnaMetrica],
                    );
                    const lideresCategoria = jugadoresCategoria.length
                      ? jugadoresCategoria.slice(0, empatadosPrimero)
                      : [null];
                    const cantidadFilas = jugadoresCategoria.length
                      ? Math.max(0, 5 - empatadosPrimero)
                      : 4;
                    const restoCategoria = jugadoresCategoria.slice(
                      empatadosPrimero,
                      empatadosPrimero + cantidadFilas,
                    );

                    return (
                      <View
                        key={cat.id}
                        style={[
                          styles.statCardContainer,
                          useDesktopGrid && styles.statCardDesktop,
                        ]}
                      >
                        <Text style={styles.statCardTitle}>{cat.titulo}</Text>

                        {lideresCategoria.map((jugadorLider, idx) => (
                          <View
                            key={`${cat.id}-lider-${jugadorLider?.jugadorId ?? jugadorLider?.id ?? 'sin-jugador'}-${idx}`}
                            style={styles.statCardTopItem}
                          >
                            <View style={styles.statCardTopLeft}>
                              <View style={styles.greenIndicatorBar} />
                              <View style={styles.statBadgeBox}>
                                <Text style={styles.statBadgeText}>1</Text>
                              </View>
                              <FotoJugador
                                uri={jugadorLider?.fotoUrl}
                                style={styles.statTopAvatar}
                              />
                              <View style={styles.statTopTextContainer}>
                                <Text
                                  style={styles.statTopName}
                                  numberOfLines={1}
                                >
                                  {jugadorLider?.nombre || 'Esperando datos'}
                                </Text>
                                <View style={styles.statClubRow}>
                                  {jugadorLider?.escudoUrl ? (
                                    <Image
                                      source={{ uri: jugadorLider.escudoUrl }}
                                      style={styles.statMiniEscudo}
                                      resizeMode="contain"
                                    />
                                  ) : null}
                                  <Text
                                    style={styles.statClubName}
                                    numberOfLines={1}
                                  >
                                    {jugadorLider?.club || 'Club Deportivo'}
                                  </Text>
                                </View>
                              </View>
                            </View>
                            <View style={styles.statTopValueBox}>
                              <Text style={styles.statTopValueNumber}>
                                {jugadorLider?.[columnaMetrica] ?? 0}
                              </Text>
                              <Text style={styles.statTopValueLabel}>
                                {cat.unidad}
                              </Text>
                            </View>
                          </View>
                        ))}

                        <View style={styles.statCardList}>
                          {Array.from({ length: cantidadFilas }).map((_, idx) => {
                            const jugadorItem = restoCategoria[idx];
                            const indiceListado = empatadosPrimero + idx;
                            const puesto =
                              jugadorItem !== undefined
                                ? puestosCategoria[indiceListado] ??
                                  indiceListado + 1
                                : jugadoresCategoria.length
                                  ? indiceListado + 1
                                  : idx + 2;
                            return (
                              <View
                                key={`${cat.id}-${puesto}-${jugadorItem?.jugadorId ?? jugadorItem?.id ?? 'sin-jugador'}-${idx}`}
                                style={styles.statRowItem}
                              >
                                <View style={styles.statRowLeft}>
                                  <Text style={styles.statRowPuesto}>
                                    {puesto}
                                  </Text>
                                  <FotoJugador
                                    uri={jugadorItem?.fotoUrl}
                                    style={styles.statRowAvatar}
                                  />
                                  <View style={styles.statRowTextContainer}>
                                    <Text
                                      style={styles.statRowName}
                                      numberOfLines={1}
                                    >
                                      {jugadorItem?.nombre || 'Esperando datos'}
                                    </Text>
                                    <View style={styles.statClubRow}>
                                      {jugadorItem?.escudoUrl ? (
                                        <Image
                                          source={{
                                            uri: jugadorItem.escudoUrl,
                                          }}
                                          style={styles.statMiniEscudo}
                                          resizeMode="contain"
                                        />
                                      ) : null}
                                      <Text
                                        style={styles.statClubName}
                                        numberOfLines={1}
                                      >
                                        {jugadorItem?.club || 'Club Deportivo'}
                                      </Text>
                                    </View>
                                  </View>
                                </View>
                                <Text style={styles.statRowValueNumber}>
                                  {jugadorItem?.[columnaMetrica] ?? 0}
                                </Text>
                              </View>
                            );
                          })}
                        </View>

                        <TouchableOpacity
                          style={styles.verTodosButton}
                          activeOpacity={0.7}
                          onPress={() => setVistaDetalleCategoria(cat)}
                        >
                          <Text style={styles.verTodosText}>VER TODOS →</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                    </>
                  )}
                </View>
              )}

            </View>

          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { 
    flex: 1, 
    backgroundColor: '#060d1e', 
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 24) + 6 : 6, 
  },
  scrollContainer: { 
    paddingBottom: 40, 
    alignItems: 'center', 
  },
  contentWrapper: { 
    width: '100%', 
    maxWidth: Platform.OS === 'web' ? 1200 : 600, 
    paddingHorizontal: 16, 
  },
  volverButtonReferencia: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 2,
    marginBottom: 2,
  },
  volverTextReferencia: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 2,
  },
  header: { 
    alignItems: 'center', 
    paddingTop: 2, 
    paddingBottom: 4, 
  },
  leagueLogo: { 
    width: 170, 
    height: 70, 
    marginBottom: 2, 
  },
  headerTitle: { 
    color: '#ffffff', 
    fontSize: 20, 
    fontWeight: '900', 
    letterSpacing: 1.5, 
  },
  institutionalBannerContainer: {
    marginTop: 8,
    height: 100,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  institutionalBannerImage: {
    width: '100%',
    height: '100%',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 4,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  activeTabButton: {
    backgroundColor: '#2563eb',
  },
  tabText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  activeTabText: {
    color: '#ffffff',
  },
  contentContainer: {
    marginTop: 20,
    width: '100%',
  },
  goleadoresWrapper: {
    width: '100%',
  },
  goleadoresGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  statCardDesktop: {
    width: '48%',
    maxWidth: 584,
    minWidth: 0,
    marginBottom: 0,
  },
  statCardContainerEquipo: {
    backgroundColor: '#060d1e',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 24,
    overflow: 'hidden',
    padding: 14,
  },
  teamTopCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    position: 'relative',
    overflow: 'hidden',
  },
  teamTopCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  teamProfilePressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  teamProfilePressableCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  teamBadgeBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  teamBadgeText: {
    color: '#22c55e',
    fontSize: 13,
    fontWeight: '900',
  },
  teamTopEscudo: {
    width: 44,
    height: 44,
    backgroundColor: 'transparent',
  },
  teamTopTextContainer: {
    flex: 1,
  },
  teamTopName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 18,
    marginBottom: 2,
  },
  teamTopSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  statCardContainer: {
    backgroundColor: '#060d1e',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 24,
    overflow: 'hidden',
    padding: 14,
  },
  statCardTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  statCardTopItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    position: 'relative',
    overflow: 'hidden',
  },
  statCardTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  greenIndicatorBar: {
    position: 'absolute',
    left: -12,
    top: 0,
    bottom: 0,
    width: 6,
    backgroundColor: '#22c55e',
  },
  statBadgeBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  statBadgeText: {
    color: '#22c55e',
    fontSize: 13,
    fontWeight: '900',
  },
  statTopAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1e293b',
  },
  statTopTextContainer: {
    flex: 1,
  },
  statTopName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    marginBottom: 2,
  },
  statClubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statMiniEscudo: {
    width: 14,
    height: 14,
  },
  statClubName: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  statTopValueBox: {
    alignItems: 'flex-end',
    paddingLeft: 10,
  },
  statTopValueNumber: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 24,
  },
  statTopValueLabel: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  statCardList: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    overflow: 'hidden',
    marginBottom: 10,
  },
  statRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  statRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  statRowTextContainer: {
    flex: 1,
  },
  statRowPuesto: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: 'bold',
    width: 16,
    textAlign: 'center',
  },
  statRowAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1e293b',
  },
  statRowName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  statRowValueNumber: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    marginLeft: 10,
  },
  verTodosButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  verTodosText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  detalleFixedContainer: {
    flex: 1,
    backgroundColor: '#060d1e',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 2,
  },
  expandedScrollView: { flex: 1, width: '100%' },
  expandedScrollContent: { flexGrow: 1, alignItems: 'center' },
  contentWrapperFixed: {
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1200 : 600,
    paddingHorizontal: 16,
    flexGrow: 1,
    justifyContent: 'flex-start',
    paddingBottom: 16,
  },
  headerFixed: {
    alignItems: 'center',
    marginBottom: 4,
  },
  leagueLogoFixed: {
    width: 120,
    height: 38,
    marginBottom: -2,
  },
  headerTitleFixed: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  unifiedCardContainer: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 10,
    width: '100%',
    flexGrow: 1,
    marginBottom: 4,
    justifyContent: 'space-between',
  },
  detalleMainTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 8,
    letterSpacing: 1.2,
  },
  emptyMetricText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 16,
  },
  playerStatsError: {
    color: '#f87171',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 16,
  },
  unifiedTopItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#162238',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#23324d',
    position: 'relative',
    overflow: 'hidden',
  },
  unifiedBadgeBox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  unifiedBadgeText: {
    color: '#22c55e',
    fontSize: 12,
    fontWeight: '900',
  },
  unifiedTopAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1e293b',
  },
  unifiedTeamTopAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1e293b',
    flexShrink: 0,
  },
  unifiedTeamRowAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1e293b',
    flexShrink: 0,
  },
  expandedTeamNameContainer: {
    flex: 1,
    flexShrink: 1,
  },
  unifiedTopValueNumber: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    lineHeight: 16,
  },
  unifiedTopValueLabel: {
    color: '#64748b',
    fontSize: 8,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  unifiedListContainer: {
    flexGrow: 1,
    justifyContent: 'space-evenly',
    paddingVertical: 2,
  },
  unifiedRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#18263f',
  },
  unifiedRowAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#1e293b',
  },
  unifiedRowValueNumber: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    marginLeft: 8,
  },
  expandedTeamValue: {
    flexShrink: 0,
  },
});