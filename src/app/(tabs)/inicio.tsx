import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeContext, useThemedStyles } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { obtenerSiglasEquipo } from '../../utils/siglasEquipos';

const CARD_GAP = 16;

const isHistoryState = (state: unknown): state is Record<string, unknown> =>
  typeof state === 'object' && state !== null && !Array.isArray(state);

const LOGO_LIGA_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/hondubet.jpeg';

const BANNER_TEMPORADA_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/banners/temporada_2026_2027.jpg';

const BANNER_UNIDOS_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/banners/banner-unidos-por-el-futbol.png';

interface SocialPost {
  id: string;
  username: string;
  user_avatar: string;
  post_date: string;
  image_url: string;
  caption: string;
  post_url: string;
}

interface YouTubeVideo {
  id: string | number;
  title: string;
  thumbnail_url: string;
  video_url: string;
  published_at: string;
}

interface EquipoProximoPartido {
  id: number;
  nombre: string | null;
  escudo_url: string | null;
}

interface PartidoProximoPartido {
  fecha_partido: string | null;
  estado: string | null;
  tipo_enfrentamiento: string | null;
  equipo_local_id: number;
  equipo_visitante_id: number;
  jornadas:
    | { numero_jornada: number; tipo_fase: string | null }
    | { numero_jornada: number; tipo_fase: string | null }[]
    | null;
  local: EquipoProximoPartido | EquipoProximoPartido[] | null;
  visitante: EquipoProximoPartido | EquipoProximoPartido[] | null;
}

interface ProximoPartidoCountdownData {
  etiquetaJornada: string;
  timestamp: number;
  fecha: string;
  hora: string;
  local: { sigla: string; escudo: string };
  visitante: { sigla: string; escudo: string };
}

const TORNEO_ID = 1;
const ZONA_HORARIA_HONDURAS = 'America/Tegucigalpa';
const formatoClaveFechaPartido = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_HONDURAS,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const obtenerEtiquetaJornadaPartido = (
  partido: PartidoProximoPartido,
  partidos: PartidoProximoPartido[],
) => {
  const normalizar = (valor: string | null) =>
    (valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[_-]+/g, ' ')
      .toUpperCase();
  const obtenerEtiqueta = (partidoActual: PartidoProximoPartido) =>
    normalizar(
      `${obtenerPrimerElementoRelacion(partidoActual.jornadas)?.tipo_fase ?? ''} ${
        partidoActual.tipo_enfrentamiento ?? ''
      }`,
    );
  const etiqueta = obtenerEtiqueta(partido);
  const fases = [
    { fase: 'REPECHAJE', titulo: 'REPECHAJE' },
    { fase: 'SEMIFINAL', titulo: 'SEMIFINAL' },
    { fase: 'FINAL', titulo: 'FINAL' },
  ];
  const fase = fases.find((opcion) => etiqueta.includes(opcion.fase));
  if (!fase) {
    const jornada = obtenerPrimerElementoRelacion(partido.jornadas);
    return `JORNADA ${jornada?.numero_jornada ?? 1}`;
  }

  let pierna = /\b(VUELTA|REVANCHA|SEGUNDO)\b/.test(etiqueta)
    ? 'VUELTA'
    : /\b(IDA|PRIMERO)\b/.test(etiqueta)
      ? 'IDA'
      : null;
  if (!pierna) {
    const obtenerFechaClave = (partidoActual: PartidoProximoPartido) => {
      if (!partidoActual.fecha_partido) return null;
      const fecha = parsearFechaPartido(partidoActual.fecha_partido);
      return fecha ? formatoClaveFechaPartido.format(fecha) : null;
    };
    const fechaActual = obtenerFechaClave(partido);
    if (fechaActual) {
      const mismaSerie = partidos.filter(
        (candidato) =>
          candidato !== partido &&
          obtenerEtiqueta(candidato).includes(fase.fase) &&
          [candidato.equipo_local_id, candidato.equipo_visitante_id]
            .sort((a, b) => a - b)
            .join(':') ===
            [partido.equipo_local_id, partido.equipo_visitante_id]
              .sort((a, b) => a - b)
              .join(':'),
      );
      const fechasSerie = Array.from(
        new Set([
          fechaActual,
          ...mismaSerie
            .map(obtenerFechaClave)
            .filter((fecha): fecha is string => Boolean(fecha)),
        ]),
      ).sort();
      let fechasFase: string[] = [];
      if (fechasSerie.length > 1) {
        pierna = fechaActual === fechasSerie[0] ? 'IDA' : 'VUELTA';
      } else {
        fechasFase = Array.from(
          new Set(
            partidos
              .filter((candidato) =>
                obtenerEtiqueta(candidato).includes(fase.fase),
              )
              .map(obtenerFechaClave)
              .filter((fecha): fecha is string => Boolean(fecha)),
          ),
        ).sort();
        if (fechasFase.length > 1) {
          const indiceFecha = fechasFase.indexOf(fechaActual);
          pierna =
            indiceFecha < Math.ceil(fechasFase.length / 2)
              ? 'IDA'
              : 'VUELTA';
        }
      }
    }
  }
  return pierna ? `${fase.titulo} ${pierna}` : fase.titulo;
};
const formatoFechaProximoPartido = new Intl.DateTimeFormat('es-HN', {
  timeZone: ZONA_HORARIA_HONDURAS,
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
});
const formatoHoraProximoPartido = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_HORARIA_HONDURAS,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const obtenerPrimerElementoRelacion = <T,>(
  relacion: T | T[] | null | undefined,
): T | null => (Array.isArray(relacion) ? relacion[0] ?? null : relacion ?? null);

const parsearFechaPartido = (valor: string): Date | null => {
  const fechaTexto = valor.trim().replace(' ', 'T');
  if (!/T\d{2}:\d{2}/.test(fechaTexto)) return null;

  const tieneZonaExplicita = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(fechaTexto);
  let fechaConZona = tieneZonaExplicita
    ? fechaTexto
    : `${fechaTexto}-06:00`;
  fechaConZona = fechaConZona
    .replace(/([+-]\d{2})$/, '$1:00')
    .replace(/([+-]\d{2})(\d{2})$/, '$1:$2');

  const fecha = new Date(fechaConZona);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
};

const formatearFechaProximoPartido = (fecha: Date) => {
  const partes = formatoFechaProximoPartido.formatToParts(fecha);
  const diaSemana = partes
    .find((parte) => parte.type === 'weekday')
    ?.value.replace(/\.$/, '')
    .toUpperCase();
  const dia = partes.find((parte) => parte.type === 'day')?.value;
  const mes = partes.find((parte) => parte.type === 'month')?.value;
  return diaSemana && dia && mes ? `${diaSemana}. ${dia}/${mes}` : '';
};

const formatearHoraProximoPartido = (fecha: Date) => {
  const partes = formatoHoraProximoPartido.formatToParts(fecha);
  const hora = partes.find((parte) => parte.type === 'hour')?.value;
  const minuto = partes.find((parte) => parte.type === 'minute')?.value;
  const periodo = partes.find((parte) => parte.type === 'dayPeriod')?.value;
  return hora && minuto && periodo
    ? `${hora}:${minuto} ${periodo.toUpperCase()}`
    : '';
};

function ProximoPartidoCountdown() {
  const styles = useThemedStyles(baseStyles);
  const [partido, setPartido] = useState<ProximoPartidoCountdownData | null>(null);
  const [error, setError] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    let active = true;

    const cargarProximoPartido = async () => {
      try {
        const { data, error: errorConsulta } = await supabase
          .from('partidos')
          .select(`
            fecha_partido,
            estado,
            tipo_enfrentamiento,
            equipo_local_id,
            equipo_visitante_id,
            jornadas!inner(numero_jornada, tipo_fase, torneo_id),
            local:equipos!equipo_local_id(id, nombre, escudo_url),
            visitante:equipos!equipo_visitante_id(id, nombre, escudo_url)
          `)
          .eq('jornadas.torneo_id', TORNEO_ID)
          .order('fecha_partido', { ascending: true });

        if (!active) return;
        if (errorConsulta) {
          console.error('Error al consultar el próximo partido:', errorConsulta);
          setError(true);
          return;
        }

        const partidos = (data ?? []) as PartidoProximoPartido[];
        const ahoraConsulta = Date.now();
        const fila = partidos
          .filter((candidato) => candidato.estado === 'PROGRAMADO')
          .map((candidato) => ({
            candidato,
            fecha: candidato.fecha_partido
              ? parsearFechaPartido(candidato.fecha_partido)
              : null,
          }))
          .filter(
            (candidato) =>
              candidato.fecha !== null &&
              candidato.fecha.getTime() >= ahoraConsulta,
          )
          .sort((a, b) => a.fecha!.getTime() - b.fecha!.getTime())[0]
          ?.candidato;
        if (!fila) return;

        const jornada = obtenerPrimerElementoRelacion(fila.jornadas);
        if (!fila.fecha_partido || !jornada) {
          console.error('El próximo partido no incluye fecha o jornada.');
          setError(true);
          return;
        }

        const fecha = parsearFechaPartido(fila.fecha_partido);
        if (!fecha) {
          console.error(
            'El próximo partido incluye una fecha inválida:',
            fila.fecha_partido,
          );
          setError(true);
          return;
        }

        const local = obtenerPrimerElementoRelacion(fila.local);
        const visitante = obtenerPrimerElementoRelacion(fila.visitante);
        setAhora(Date.now());
        setPartido({
          etiquetaJornada: obtenerEtiquetaJornadaPartido(
            fila,
            partidos,
          ),
          timestamp: fecha.getTime(),
          fecha: formatearFechaProximoPartido(fecha),
          hora: formatearHoraProximoPartido(fecha),
          local: {
            sigla: obtenerSiglasEquipo(local?.id, local?.nombre) || 'LNH',
            escudo: local?.escudo_url || LOGO_LIGA_URL,
          },
          visitante: {
            sigla: obtenerSiglasEquipo(visitante?.id, visitante?.nombre) || 'LNH',
            escudo: visitante?.escudo_url || LOGO_LIGA_URL,
          },
        });
      } catch (errorConsulta) {
        if (!active) return;
        console.error('No se pudo consultar el próximo partido:', errorConsulta);
        setError(true);
      }
    };

    void cargarProximoPartido();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!partido) return;

    const intervalId = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(intervalId);
  }, [partido]);

  if (error) {
    return (
      <View style={styles.nextMatchError}>
        <Text style={styles.nextMatchErrorText}>
          No se pudo cargar el próximo partido.
        </Text>
      </View>
    );
  }
  if (!partido) return null;

  const restante = Math.max(0, partido.timestamp - ahora);
  const cuentaRegresiva = [
    { etiqueta: 'DIAS', valor: Math.floor(restante / 86400000) },
    { etiqueta: 'HORAS', valor: Math.floor((restante / 3600000) % 24) },
    { etiqueta: 'MIN', valor: Math.floor((restante / 60000) % 60) },
    { etiqueta: 'SEG', valor: Math.floor((restante / 1000) % 60) },
  ];

  return (
    <View style={styles.nextMatchCard}>
      <Text style={styles.nextMatchLabel}>PRÓXIMO PARTIDO</Text>
      <Text style={styles.nextMatchRound}>{partido.etiquetaJornada}</Text>

      <View style={styles.nextMatchTeams}>
        <View style={styles.nextMatchTeam}>
          <Image
            source={{ uri: partido.local.escudo }}
            style={styles.nextMatchLogo}
            resizeMode="contain"
          />
          <Text style={styles.nextMatchSigla} numberOfLines={1}>
            {partido.local.sigla}
          </Text>
        </View>
        <Text style={styles.nextMatchVs}>VS</Text>
        <View style={styles.nextMatchTeam}>
          <Image
            source={{ uri: partido.visitante.escudo }}
            style={styles.nextMatchLogo}
            resizeMode="contain"
          />
          <Text style={styles.nextMatchSigla} numberOfLines={1}>
            {partido.visitante.sigla}
          </Text>
        </View>
      </View>

      <View style={styles.nextMatchCountdown}>
        {cuentaRegresiva.map((unidad) => (
          <View key={unidad.etiqueta} style={styles.nextMatchCountdownUnit}>
            <Text style={styles.nextMatchCountdownValue}>
              {String(unidad.valor).padStart(2, '0')}
            </Text>
            <Text style={styles.nextMatchCountdownLabel}>
              {unidad.etiqueta}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.nextMatchFooter}>
        <Text style={styles.nextMatchFooterText}>{partido.fecha}</Text>
        <View style={styles.nextMatchFooterDot} />
        <Text style={styles.nextMatchFooterTime}>{partido.hora}</Text>
      </View>
    </View>
  );
}

export default function InicioScreen() {
  const router = useRouter();
  const { isDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const { width: screenWidth } = useWindowDimensions();
  const [exitConfirmationVisible, setExitConfirmationVisible] = useState(false);
  const webPopStateHandlerRef = useRef<((event: PopStateEvent) => void) | null>(null);
  const hasPreviousWebHistoryRef = useRef(false);
  const webGuardReinsertedRef = useRef(false);
  const cardWidth = screenWidth > 768 ? 450 : Math.max(0, screenWidth - 32);
  const cardTotalWidth = cardWidth + CARD_GAP;
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);

  const [youtubeVideos, setYoutubeVideos] = useState<YouTubeVideo[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [activeVideoSlide, setActiveVideoSlide] = useState(0);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const activeSlideRef = useRef(activeSlide);

  const videoScrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const activeVideoSlideRef = useRef(activeVideoSlide);

  const isInteracting = useRef(false);
  const autoplayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') {
        const currentState = isHistoryState(window.history.state)
          ? window.history.state
          : {};
        const guardAlreadyExists = currentState.ligaExitGuard === true;

        if (guardAlreadyExists) {
          hasPreviousWebHistoryRef.current =
            currentState.ligaHadPreviousHistory === true;
        } else {
          hasPreviousWebHistoryRef.current = window.history.length > 1;
          window.history.pushState(
            {
              ...currentState,
              ligaExitGuard: true,
              ligaHadPreviousHistory: hasPreviousWebHistoryRef.current,
            },
            '',
            window.location.href,
          );
        }

        const handlePopState = (_event: PopStateEvent) => {
          const currentPath = window.location.pathname;
          if (currentPath !== '/inicio' && currentPath !== '/') return;
          if (router.canGoBack()) {
            webGuardReinsertedRef.current = false;
            return;
          }

          const poppedState = isHistoryState(window.history.state)
            ? window.history.state
            : {};
          webGuardReinsertedRef.current = poppedState.ligaExitGuard !== true;

          if (webGuardReinsertedRef.current) {
            window.history.pushState(
              {
                ...poppedState,
                ligaExitGuard: true,
                ligaHadPreviousHistory: hasPreviousWebHistoryRef.current,
              },
              '',
              window.location.href,
            );
          }
          setExitConfirmationVisible(true);
        };
        webPopStateHandlerRef.current = handlePopState;
        window.addEventListener('popstate', handlePopState);

        return () => {
          window.removeEventListener('popstate', handlePopState);
          if (webPopStateHandlerRef.current === handlePopState) {
            webPopStateHandlerRef.current = null;
          }
          webGuardReinsertedRef.current = false;
          setExitConfirmationVisible(false);
        };
      }

      if (Platform.OS === 'android') {
        const subscription = BackHandler.addEventListener(
          'hardwareBackPress',
          () => {
            if (router.canGoBack()) return false;
            setExitConfirmationVisible(true);
            return true;
          },
        );

        return () => {
          subscription.remove();
          setExitConfirmationVisible(false);
        };
      }
    }, [router]),
  );

  const handleExitConfirmation = () => {
    setExitConfirmationVisible(false);

    if (Platform.OS === 'web') {
      const popStateHandler = webPopStateHandlerRef.current;
      if (popStateHandler) {
        window.removeEventListener('popstate', popStateHandler);
        webPopStateHandlerRef.current = null;
      }

      if (hasPreviousWebHistoryRef.current) {
        if (webGuardReinsertedRef.current) {
          window.history.go(-2);
        } else {
          window.history.back();
        }
      } else {
        window.close();
      }
      webGuardReinsertedRef.current = false;
      return;
    }

    if (Platform.OS === 'android') {
      BackHandler.exitApp();
    }
  };

  const updateActiveSlide = useCallback((slide: number) => {
    activeSlideRef.current = slide;
    setActiveSlide(slide);
  }, []);

  const updateActiveVideoSlide = useCallback((slide: number) => {
    activeVideoSlideRef.current = slide;
    setActiveVideoSlide(slide);
  }, []);

  useEffect(() => {
    async function fetchData() {
      try {
        const { data: postsData } = await supabase
          .from('social_posts')
          .select('*')
          .order('post_date', { ascending: false })
          .limit(5);

        if (postsData && postsData.length > 0) {
          setPosts(postsData);
        }

        const { data: videosData } = await supabase
          .from('youtube_videos')
          .select('*')
          .order('published_at', { ascending: false })
          .limit(6);

        if (videosData && videosData.length > 0) {
          setYoutubeVideos(videosData);
        }
      } catch (err) {
        console.log('Excepción en fetchData:', err);
      } finally {
        setLoadingPosts(false);
        setLoadingVideos(false);
      }
    }
    fetchData();
  }, []);

  const stopGlobalAutoplay = useCallback(() => {
    if (autoplayTimerRef.current) {
      clearInterval(autoplayTimerRef.current);
      autoplayTimerRef.current = null;
    }
  }, []);

  const startGlobalAutoplay = useCallback(() => {
    if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current);

    autoplayTimerRef.current = setInterval(() => {
      if (isInteracting.current) return;

      if (posts.length > 1) {
        let nextSocialSlide = activeSlideRef.current + 1;
        if (nextSocialSlide >= posts.length) nextSocialSlide = 0;

        scrollViewRef.current?.scrollTo({
          x: nextSocialSlide * cardTotalWidth,
          animated: true,
        });
        updateActiveSlide(nextSocialSlide);
      }

      if (youtubeVideos.length > 1) {
        let nextVideoSlide = activeVideoSlideRef.current + 1;
        if (nextVideoSlide >= youtubeVideos.length) nextVideoSlide = 0;

        videoScrollViewRef.current?.scrollTo({
          x: nextVideoSlide * cardTotalWidth,
          animated: true,
        });
        updateActiveVideoSlide(nextVideoSlide);
      }
    }, 8000);
  }, [
    posts.length,
    youtubeVideos.length,
    cardTotalWidth,
    updateActiveSlide,
    updateActiveVideoSlide,
  ]);

  useEffect(() => {
    if (posts.length > 1 || youtubeVideos.length > 1) {
      startGlobalAutoplay();
    }
    return () => stopGlobalAutoplay();
  }, [posts.length, youtubeVideos.length, startGlobalAutoplay, stopGlobalAutoplay]);

  const openExternalLink = async (url?: string) => {
    const targetUrl = url || 'https://x.com/lnfphonduras';
    try {
      await Linking.openURL(targetUrl);
    } catch (e) {
      console.log('Error al abrir enlace:', e);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* CONTENEDOR PRINCIPAL CENTRADO PARA PC Y MÓVIL */}
        <View style={styles.contentWrapper}>
          {/* ENCABEZADO SUPERIOR */}
          <View style={styles.header}>
            <Image source={{ uri: LOGO_LIGA_URL }} style={styles.leagueLogo} resizeMode="contain" />
            <View style={styles.yellowDivider} />
          </View>

          {/* BANNER INSTITUCIONAL: UNIDOS POR EL FÚTBOL (Alargado y completo) */}
          <View style={styles.institutionalBannerContainer}>
            <Image
              source={{ uri: BANNER_UNIDOS_URL }}
              style={styles.institutionalBannerImage}
              resizeMode="contain"
            />
          </View>

          {/* TARJETA DESTACADA: TEMPORADA 2026-2027 */}
          <View style={styles.newsCard}>
            <View style={styles.imageFrame}>
              <Image
                source={{ uri: BANNER_TEMPORADA_URL }}
                style={styles.cardImage}
                resizeMode="contain"
              />
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>
                Equipos participantes para la Temporada 2026-2027
              </Text>
            </View>
          </View>

          <ProximoPartidoCountdown />

          {/* SECCIÓN SOCIAL */}
          <View style={styles.socialSection}>
            <Text style={styles.socialSectionTitle}>SOCIAL</Text>

            {loadingPosts ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color="#2563eb" />
              </View>
            ) : posts.length === 0 ? (
              <View style={styles.socialCard}>
                <Text style={{ color: '#0f172a', textAlign: 'center', padding: 20 }}>
                  No hay publicaciones cargadas.
                </Text>
              </View>
            ) : (
              <>
                <ScrollView
                  ref={scrollViewRef}
                  horizontal
                  pagingEnabled={false}
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={cardTotalWidth}
                  snapToAlignment="start"
                  decelerationRate="fast"
                  bounces={false}
                  overScrollMode="never"
                  contentContainerStyle={styles.horizontalScrollContent}
                  onScrollBeginDrag={() => {
                    isInteracting.current = true;
                    stopGlobalAutoplay();
                  }}
                  onMomentumScrollEnd={(e) => {
                    isInteracting.current = false;
                    const contentOffsetX = e.nativeEvent.contentOffset.x;
                    const slide = Math.round(contentOffsetX / cardTotalWidth);
                    if (slide >= 0 && slide < posts.length) {
                      updateActiveSlide(slide);
                    }
                    startGlobalAutoplay();
                  }}
                  scrollEventThrottle={16}
                >
                  {posts.map((post, index) => {
                    const postImageUri =
                      post.image_url && post.image_url.trim() !== ''
                        ? post.image_url
                        : BANNER_TEMPORADA_URL;

                    const cleanDate = post.post_date
                      ? post.post_date.split('T')[0]
                      : 'Reciente';

                    return (
                      <TouchableOpacity
                        key={post.id}
                        activeOpacity={0.95}
                        style={[
                          styles.socialCard,
                          { 
                            width: cardWidth, 
                            marginRight: index === posts.length - 1 ? 0 : CARD_GAP 
                          }
                        ]}
                        onPress={() => openExternalLink(post.post_url)}
                      >
                        <View style={styles.socialHeaderRow}>
                          <Image
                            source={{ uri: post.user_avatar || LOGO_LIGA_URL }}
                            style={styles.avatarImage}
                            resizeMode="cover"
                          />
                          <View style={styles.socialUserMeta}>
                            <Text style={styles.socialUsername}>
                              {post.username || 'Infphonduras'}
                            </Text>
                            <Text style={styles.socialPostDate}>{cleanDate}</Text>
                          </View>
                        </View>

                        <View style={styles.socialMediaContainer}>
                          <Image
                            source={{ uri: postImageUri }}
                            style={styles.socialMediaImage}
                            resizeMode="contain"
                          />
                        </View>

                        <View style={styles.socialCaptionContainer}>
                          <Text style={styles.socialCaptionText}>
                            <Text style={styles.socialCaptionBold}>
                              {post.username || 'Infphonduras'}{' '}
                            </Text>
                            {post.caption}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {posts.length > 1 && (
                  <View style={styles.paginationDots}>
                    {posts.map((_, index) => (
                      <View
                        key={index}
                        style={[
                          styles.dot,
                          activeSlide === index ? styles.activeDot : styles.inactiveDots,
                        ]}
                      />
                    ))}
                  </View>
                )}
              </>
            )}
          </View>

          {/* SECCIÓN YOUTUBE */}
          <View style={styles.socialSection}>
            <Text style={styles.socialSectionTitle}>VIDEOS RECIENTES</Text>

            {loadingVideos ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color="#ef4444" />
              </View>
            ) : youtubeVideos.length === 0 ? (
              <View style={styles.socialCard}>
                <Text style={{ color: '#0f172a', textAlign: 'center', padding: 20 }}>
                  No hay videos de YouTube cargados.
                </Text>
              </View>
            ) : (
              <>
                <ScrollView
                  ref={videoScrollViewRef}
                  horizontal
                  pagingEnabled={false}
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={cardTotalWidth}
                  snapToAlignment="start"
                  decelerationRate="fast"
                  bounces={false}
                  overScrollMode="never"
                  contentContainerStyle={styles.horizontalScrollContent}
                  onScrollBeginDrag={() => {
                    isInteracting.current = true;
                    stopGlobalAutoplay();
                  }}
                  onMomentumScrollEnd={(e) => {
                    isInteracting.current = false;
                    const contentOffsetX = e.nativeEvent.contentOffset.x;
                    const slide = Math.round(contentOffsetX / cardTotalWidth);
                    if (slide >= 0 && slide < youtubeVideos.length) {
                      updateActiveVideoSlide(slide);
                    }
                    startGlobalAutoplay();
                  }}
                  scrollEventThrottle={16}
                >
                  {youtubeVideos.map((video, index) => {
                    const cleanDate = video.published_at
                      ? video.published_at.split('T')[0]
                      : 'Reciente';

                    return (
                      <TouchableOpacity
                        key={video.id}
                        activeOpacity={0.95}
                        style={[
                          styles.socialCard,
                          { 
                            width: cardWidth, 
                            marginRight: index === youtubeVideos.length - 1 ? 0 : CARD_GAP 
                          }
                        ]}
                        onPress={() => openExternalLink(video.video_url)}
                      >
                        <View style={styles.socialHeaderRow}>
                          <Image
                            source={{ uri: LOGO_LIGA_URL }}
                            style={styles.avatarImage}
                            resizeMode="cover"
                          />
                          <View style={styles.socialUserMeta}>
                            <Text style={styles.socialUsername}>Liga Hondubet</Text>
                            <Text style={styles.socialPostDate}>{cleanDate}</Text>
                          </View>
                        </View>

                        <View style={styles.youtubeMediaContainer}>
                          <Image
                            source={{ uri: video.thumbnail_url }}
                            style={styles.socialMediaImage}
                            resizeMode="cover"
                          />
                        </View>

                        <View style={styles.socialCaptionContainer}>
                          <Text style={styles.socialCaptionText} numberOfLines={2}>
                            {video.title}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {youtubeVideos.length > 1 && (
                  <View style={styles.paginationDots}>
                    {youtubeVideos.map((_, index) => (
                      <View
                        key={index}
                        style={[
                          styles.dot,
                          activeVideoSlide === index ? styles.activeDot : styles.inactiveDots,
                        ]}
                      />
                    ))}
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={exitConfirmationVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          webGuardReinsertedRef.current = false;
          setExitConfirmationVisible(false);
        }}
      >
        <View style={styles.exitModalOverlay}>
          <View style={styles.exitModalContent}>
            <Text style={styles.exitModalTitle}>¿Quieres salir de esta app?</Text>
            <View style={styles.exitModalDivider} />
            <Text style={styles.exitModalMessage}>
              Podrás volver a abrir la aplicación cuando quieras.
            </Text>
            <View style={styles.exitModalActions}>
              <TouchableOpacity
                style={styles.exitCancelButton}
                onPress={() => {
                  webGuardReinsertedRef.current = false;
                  setExitConfirmationVisible(false);
                }}
                accessibilityRole="button"
              >
                <Text style={styles.exitCancelButtonText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.exitConfirmButton}
                onPress={handleExitConfirmation}
                accessibilityRole="button"
              >
                <Text style={styles.exitConfirmButtonText}>Sí, salir</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  exitModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  exitModalContent: {
    width: '100%',
    maxWidth: 420,
    padding: 22,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  exitModalTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  exitModalDivider: {
    height: 2,
    backgroundColor: '#f59e0b',
    marginTop: 14,
    marginBottom: 18,
  },
  exitModalMessage: {
    color: '#e2e8f0',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  exitModalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  exitCancelButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: '#1e293b',
  },
  exitCancelButtonText: {
    color: '#cbd5e1',
    fontSize: 14,
    fontWeight: '700',
  },
  exitConfirmButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: '#b91c1c',
  },
  exitConfirmButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  safeArea: { flex: 1, backgroundColor: '#030814', paddingTop: Platform.OS === 'android' ? 32 : 8 },
  container: { paddingBottom: 40, alignItems: 'center' },
  contentWrapper: { width: '100%', maxWidth: Platform.OS === 'web' ? 1200 : 600 },
  header: { paddingHorizontal: 16, alignItems: 'center', paddingTop: 4, paddingBottom: 8 },
  leagueLogo: { width: 170, height: 70 },
  yellowDivider: { height: 3, backgroundColor: '#f59e0b', width: '100%', marginTop: 8, borderRadius: 2 },
  
  // Estilos del Banner Institucional (Alargado a 100 de altura y resizeMode contain para no cortar texto)
  institutionalBannerContainer: {
    marginHorizontal: 16,
    marginTop: 12,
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

  newsCard: { marginHorizontal: 16, backgroundColor: '#030814', marginTop: 16 },
  imageFrame: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#0f172a', borderWidth: 1, borderColor: '#1e293b', height: 460, width: '100%' },
  cardImage: { width: '100%', height: '100%' },
  cardContent: { marginTop: 14, paddingHorizontal: 4 },
  cardTitle: { color: '#ffffff', fontSize: 20, fontWeight: 'bold', lineHeight: 26 },
  nextMatchCard: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  nextMatchLabel: {
    color: '#22c55e',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  nextMatchRound: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    marginTop: 4,
  },
  nextMatchTeams: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  nextMatchTeam: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  nextMatchLogo: { width: 58, height: 58 },
  nextMatchSigla: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 6,
  },
  nextMatchVs: {
    width: 42,
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  nextMatchCountdown: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
  nextMatchCountdownUnit: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    backgroundColor: '#14284a',
    borderRadius: 8,
    paddingVertical: 10,
  },
  nextMatchCountdownValue: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  nextMatchCountdownLabel: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 3,
  },
  nextMatchFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    marginTop: 14,
    paddingTop: 12,
  },
  nextMatchFooterText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  nextMatchFooterDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#22c55e',
  },
  nextMatchFooterTime: {
    color: '#22c55e',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  nextMatchError: {
    marginHorizontal: 16,
    marginTop: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  nextMatchErrorText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  socialSection: { marginTop: 28 },
  socialSectionTitle: { marginHorizontal: 16, color: '#ffffff', fontSize: 20, fontWeight: '900', letterSpacing: 1, marginBottom: 14 },
  loadingBox: { paddingVertical: 30, alignItems: 'center' },
  horizontalScrollContent: { paddingHorizontal: 16 },
  socialCard: { backgroundColor: '#ffffff', borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', padding: 16, overflow: 'hidden' },
  socialHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  avatarImage: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#e2e8f0' },
  socialUserMeta: { flex: 1, marginLeft: 12 },
  socialUsername: { color: '#0f172a', fontSize: 15, fontWeight: 'bold' },
  socialPostDate: { color: '#64748b', fontSize: 12, marginTop: 2 },
  socialMediaContainer: { height: 480, borderRadius: 12, overflow: 'hidden', backgroundColor: '#f8fafc' },
  youtubeMediaContainer: { height: 220, borderRadius: 12, overflow: 'hidden', backgroundColor: '#f8fafc' },
  socialMediaImage: { width: '100%', height: '100%' },
  socialCaptionContainer: { marginTop: 14 },
  socialCaptionText: { color: '#1e293b', fontSize: 14, lineHeight: 20 },
  socialCaptionBold: { fontWeight: 'bold', color: '#0f172a' },
  paginationDots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 16, gap: 6 },
  dot: { height: 6, borderRadius: 3 },
  activeDot: { width: 22, backgroundColor: '#2563eb' },
  inactiveDots: { width: 6, backgroundColor: '#cbd5e1' },
});