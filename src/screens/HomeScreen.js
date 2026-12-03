import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../services/supabase';

// Imagen por defecto si no hay escudo registrado o la URL falla
const ESCUDO_PLACEHOLDER = 'https://cdn-icons-png.flaticon.com/512/53/53283.png';

// URL directa del logo de la Liga Hondubet guardado en Supabase Storage
const LOGO_LIGA_URL = 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/hondubet.jpeg'; 

// Diccionario de siglas oficiales de la Liga Hondubet
const MAPA_SIGLAS = {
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

// Componente para renderizar la imagen con control de fallos
function EscudoEquipo({ url }) {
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

// Componente principal de la pantalla de inicio
export default function HomeScreen() {
  const router = useRouter(); // <--- Usamos Expo Router en lugar de navigation props
  const [equipos, setEquipos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const [busqueda, setBusqueda] = useState('');
  const [filtroGrupo, setFiltroGrupo] = useState('Todos');

  const obtenerEquipos = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('equipos')
        .select(`
          *,
          estadios (
            id,
            nombre,
            ciudad,
            capacidad,
            imagen_url
          )
        `)
        .order('id', { ascending: true });

      setErrorMsg(null);
      if (error) {
        console.error('Error Supabase:', error.message);
        setErrorMsg(error.message);
      } else {
        const equiposFormateados = (data || []).map((eq) => {
          const estadioObj = Array.isArray(eq.estadios) 
            ? eq.estadios[0] || null 
            : eq.estadios || null;

          return {
            ...eq,
            estadios: estadioObj,
          };
        });

        setEquipos(equiposFormateados);
      }
    } catch (err) {
      console.error('Error de red:', err);
      setErrorMsg(err.message);
    } finally {
      setCargando(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(obtenerEquipos);
  }, [obtenerEquipos]);

  const onRefresh = () => {
    setRefreshing(true);
    obtenerEquipos();
  };

  const equiposFiltrados = useMemo(() => {
    return equipos.filter((item) => {
      const coincideTexto =
        item.nombre?.toLowerCase().includes(busqueda.toLowerCase()) ||
        item.ciudad?.toLowerCase().includes(busqueda.toLowerCase()) ||
        item.estadios?.nombre?.toLowerCase().includes(busqueda.toLowerCase());

      const coincideGrupo =
        filtroGrupo === 'Todos' || item.grupo === filtroGrupo;

      return coincideTexto && coincideGrupo;
    });
  }, [equipos, busqueda, filtroGrupo]);

  const handleNavigateToDetail = (item) => {
    // Navegación limpia pasando el ID correctamente mediante Expo Router
    router.push({
      pathname: '/equipos', // Asegúrate de que coincida con el nombre de tu archivo de detalles
      params: { id: item.id?.toString() },
    });
  };

  const renderEquipoItem = ({ item }) => {
    const siglas = item.siglas || MAPA_SIGLAS[item.nombre] || 'LNH';

    return (
      <TouchableOpacity
        style={styles.gridCard}
        activeOpacity={0.7}
        onPress={() => handleNavigateToDetail(item)}
      >
        <View style={styles.logoCircle}>
          <EscudoEquipo url={item.escudo_url} />
        </View>
        <Text style={styles.teamName} numberOfLines={2}>
          {item.nombre}
        </Text>
        <Text style={styles.teamCode}>{siglas}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.container}>
        <View style={styles.header}>
          <Image
            source={{ uri: LOGO_LIGA_URL }}
            style={styles.leagueLogo}
            resizeMode="contain"
          />
          <Text style={styles.headerTitle}>EQUIPOS</Text>
          <View style={styles.yellowDivider} />
        </View>

        <View style={styles.filterRow}>
          {['Todos', 'Centro-Oriente', 'Norte'].map((grupo) => (
            <TouchableOpacity
              key={grupo}
              style={[
                styles.chip,
                filtroGrupo === grupo && styles.chipActive,
              ]}
              onPress={() => setFiltroGrupo(grupo)}
            >
              <Text
                style={[
                  styles.chipText,
                  filtroGrupo === grupo && styles.chipTextActive,
                ]}
              >
                {grupo}
              </Text>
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

        {cargando && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#f59e0b" />
            <Text style={styles.loadingText}>Cargando equipos...</Text>
          </View>
        ) : (
          <FlatList
            key="grid-3-columns"
            data={equiposFiltrados}
            keyExtractor={(item) => item.id?.toString() || item.nombre}
            numColumns={3}
            contentContainerStyle={styles.gridList}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor="#f59e0b"
              />
            }
            ListEmptyComponent={
              !errorMsg && (
                <Text style={styles.emptyText}>
                  No se encontraron equipos.
                </Text>
              )
            }
            renderItem={renderEquipoItem}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#060d1e',
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 8 : 8,
  },
  container: {
    flex: 1,
    backgroundColor: '#060d1e',
    paddingHorizontal: 12,
  },
  header: {
    alignItems: 'center',
    paddingTop: 4,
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
  yellowDivider: {
    height: 3,
    backgroundColor: '#f59e0b',
    width: '100%',
    marginTop: 10,
    borderRadius: 2,
  },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: 12,
    gap: 8,
  },
  chip: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  chipActive: {
    backgroundColor: '#f59e0b',
    borderColor: '#f59e0b',
  },
  chipText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#060d1e',
    fontWeight: 'bold',
  },
  searchInput: {
    backgroundColor: '#0f172a',
    color: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 16,
  },
  gridList: {
    paddingBottom: 24,
  },
  gridCard: {
    flex: 1 / 3,
    alignItems: 'center',
    marginBottom: 22,
    paddingHorizontal: 4,
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  logoImage: {
    width: 52,
    height: 52,
    resizeMode: 'contain',
  },
  teamName: {
    color: '#ffffff',
    fontSize: 11,
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: 14,
  },
  teamCode: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: 3,
    letterSpacing: 0.5,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#94a3b8',
    marginTop: 12,
    fontSize: 14,
  },
  emptyText: {
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 40,
  },
});