import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
    ScrollView,
    StatusBar as RNStatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeContext, useThemedStyles } from '../context/ThemeContext';
import { supabase } from '../services/supabase';

const BASE_BUCKET_URL = 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos';

// Palmarés oficial histórico con respaldo de URLs directas de Supabase
const PALMARES_BASE = [
  { nombre: 'Olimpia', titulos: 40, palabrasClave: ['olimpia'], fallbackUrl: `${BASE_BUCKET_URL}/olimpia.png` },
  { nombre: 'Motagua', titulos: 20, palabrasClave: ['motagua'], fallbackUrl: `${BASE_BUCKET_URL}/motagua.png` },
  { nombre: 'Real España', titulos: 12, palabrasClave: ['españa', 'espana', 'real españa', 'real espana'], fallbackUrl: `${BASE_BUCKET_URL}/real_espana.png` },
  { nombre: 'Marathón', titulos: 9, palabrasClave: ['marathon', 'marathón'], fallbackUrl: `${BASE_BUCKET_URL}/marathon.png` },
  { nombre: 'Platense', titulos: 2, palabrasClave: ['platense'], fallbackUrl: `${BASE_BUCKET_URL}/platense.png` },
  { nombre: 'Vida', titulos: 2, palabrasClave: ['vida'], fallbackUrl: `${BASE_BUCKET_URL}/vida.png` },
  { nombre: 'Victoria', titulos: 1, palabrasClave: ['victoria'], fallbackUrl: `${BASE_BUCKET_URL}/victoria.png?v=2` },
  { nombre: 'Honduras Progreso', titulos: 1, palabrasClave: ['honduras', 'progreso'], fallbackUrl: `${BASE_BUCKET_URL}/honduras_progreso.png` },
];

export default function CampeonesScreen() {
  const { colors, isDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const router = useRouter();
  const [campeonesList, setCampeonesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [imageErrors, setImageErrors] = useState<{ [key: string]: boolean }>({});

  const cargarCampeonesDesdeDB = useCallback(async () => {
    const { data: equiposDB, error } = await supabase
      .from('equipos')
      .select('nombre, escudo_url');

    if (error) throw error;

    return PALMARES_BASE.map((item, index) => {
      const coincidencia = equiposDB?.find((e) => {
        const nombreBD = e.nombre.toLowerCase();
        return item.palabrasClave.some((clave) => nombreBD.includes(clave.toLowerCase()));
      });

      const urlFinal = coincidencia?.escudo_url || item.fallbackUrl;

      return {
        id: String(index + 1),
        nombre: item.nombre,
        titulos: item.titulos,
        escudo_url: urlFinal,
      };
    });
  }, []);

  useEffect(() => {
    let active = true;
    void cargarCampeonesDesdeDB()
      .then((list) => {
        if (active) setCampeonesList(list);
      })
      .catch((error) => console.error('Error al cargar campeones:', error))
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cargarCampeonesDesdeDB]);

  const handleImageError = (id: string) => {
    setImageErrors((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {/* BARRA SUPERIOR */}
      <View style={styles.headerBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Palmarés Histórico</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.subHeader}>Palmarés oficial de la Liga Nacional</Text>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.warning} />
          </View>
        ) : (
          <View style={styles.listContainer}>
            {campeonesList.map((item, index) => {
              const hasError = imageErrors[item.id];
              const showImage = item.escudo_url && !hasError;
              const esLider = index === 0;

              return (
                <View
                  key={item.id}
                  style={[
                    styles.rowItem,
                    esLider && styles.rowItemChampion,
                    index === campeonesList.length - 1 && styles.rowItemLast,
                  ]}
                >
                  <View style={styles.rowLeft}>
                    {showImage ? (
                      <Image
                        source={{ uri: item.escudo_url }}
                        style={[styles.escudo, esLider && styles.escudoChampion]}
                        resizeMode="contain"
                        onError={() => handleImageError(item.id)}
                      />
                    ) : (
                      <View
                        style={[
                          styles.escudoPlaceholder,
                          esLider && styles.escudoPlaceholderChampion,
                        ]}
                      >
                        <Ionicons name="shield-outline" size={esLider ? 28 : 20} color={colors.textMuted} />
                      </View>
                    )}
                    <View style={styles.teamNameContainer}>
                      {esLider && <Text style={styles.leaderBadge}>MÁXIMO GANADOR</Text>}
                      <Text
                        style={[styles.nombreEquipo, esLider && styles.nombreEquipoChampion]}
                        numberOfLines={esLider ? 2 : 1}
                      >
                        {item.nombre}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.rowRight}>
                    <Text style={[styles.titulosCount, esLider && styles.titulosCountChampion]}>
                      {item.titulos}
                    </Text>
                    <View
                      style={[
                        styles.trophyIconBox,
                        esLider && styles.trophyIconBoxChampion,
                      ]}
                    >
                      <Ionicons
                        name="trophy"
                        size={esLider ? 27 : 20}
                        color={esLider ? '#fbbf24' : '#f59e0b'}
                      />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#060d1e',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 24) + 4 : 4,
  },
  headerBar: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 1000 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  container: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 1000 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    paddingHorizontal: 16,
    paddingBottom: 40,
    paddingTop: 16,
  },
  subHeader: {
    color: '#64748b',
    fontSize: 13,
    marginBottom: 16,
    fontWeight: '500',
  },
  loadingBox: {
    paddingVertical: 50,
    alignItems: 'center',
  },
  listContainer: {
    backgroundColor: '#0b1528',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 66,
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  rowItemChampion: {
    minHeight: 104,
    paddingVertical: 18,
    backgroundColor: '#10233a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.24)',
    borderLeftWidth: 3,
    borderLeftColor: '#22c55e',
    paddingLeft: 9,
    marginBottom: 8,
  },
  rowItemLast: {
    borderBottomWidth: 0,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  teamNameContainer: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  leaderBadge: {
    color: '#4ade80',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  escudo: {
    width: 38,
    height: 38,
    flexShrink: 0,
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  escudoChampion: {
    width: 58,
    height: 58,
    borderRadius: 12,
  },
  escudoPlaceholder: {
    width: 38,
    height: 38,
    flexShrink: 0,
    borderRadius: 10,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  escudoPlaceholderChampion: {
    width: 58,
    height: 58,
    borderRadius: 12,
  },
  nombreEquipo: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    flex: 1,
    flexShrink: 1,
    textAlign: 'left',
  },
  nombreEquipoChampion: {
    color: '#f8fafc',
    fontSize: 18,
    lineHeight: 22,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    width: 78,
  },
  titulosCount: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    width: 38,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  titulosCountChampion: {
    color: '#fbbf24',
    fontSize: 25,
    lineHeight: 29,
  },
  trophyIconBox: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trophyIconBoxChampion: {
    width: 28,
  },
});