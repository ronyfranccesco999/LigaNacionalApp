import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCodeView from '../../components/QRCodeView';
import { useApp } from '../../context/AppContext';
import { useThemeContext, useThemedStyles } from '../../context/ThemeContext';
import { confirmUserAction, showUserMessage } from '../../utils/userFeedback';

const LOGO_LIGA_URL = 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/hondubet.jpeg';

// URL del PDF oficial con las Bases del Campeonato
const PDF_BASES_URL =
  'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/documentos/BASES-DE-LA-TEMPORADA-2026-2027-DE-LA-PRIMERA-DIVISION-DE-LOS-TORNEOS-DE-APERTURA-Y-CLAUSURA.pdf';

// Lista de miembros de la Junta Directiva directamente desde tu Supabase Storage
const MIEMBROS_JUNTA_DIRECTIVA = [
  {
    id: '1',
    cargo: 'PRESIDENTE',
    nombrePrincipal: 'ABOG. JORGE ALBERTO',
    nombreSecundario: 'HERRERA',
    fotoUrl: 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/junta-directiva/Abog.-Jorge-Herrera-Presidente-scaled-e173231414.png',
  },
  {
    id: '2',
    cargo: 'VICEPRESIDENTE',
    nombrePrincipal: 'LIC. JULIO CÉSAR',
    nombreSecundario: 'GUTIÉRREZ',
    fotoUrl: 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/junta-directiva/Lic.-Julio-Gutierrez-Vicepresidente-scaled-e1732.png',
  },
  {
    id: '3',
    cargo: 'SECRETARIO GENERAL',
    nombrePrincipal: 'ABOG. ROQUE GERARDO',
    nombreSecundario: 'PASCUA',
    fotoUrl: 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/junta-directiva/Abog.-Roque-Pascua-Secretario-General--scaled-e1.png',
  },
  {
    id: '4',
    cargo: 'VOCAL 1',
    nombrePrincipal: 'ABOG. PAOLO ALFREDO',
    nombreSecundario: 'ALVARADO',
    fotoUrl: 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/junta-directiva/Abog.-Paolo-Alvarado-Vocal-I-scaled-e17323144844.png',
  },
];

export default function MasScreen() {
  const { colors, isDarkMode, toggleDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const router = useRouter();
  const [modalVisible, setModalVisible] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  
  // Estados para los modales adicionales
  const [socialModalVisible, setSocialModalVisible] = useState(false);
  const [juntaModalVisible, setJuntaModalVisible] = useState(false);

  // Incluimos `user` del contexto global para validar la sesión
  const {
    user,
    authLoading,
    selectedClub,
    saveFavoriteClub,
    equipos,
    loadingEquipos,
  } = useApp();

  // Función para abrir el modal de equipo favorito validando sesión
  const handleOpenEquipoModal = () => {
    if (authLoading) {
      showUserMessage('Un momento', 'Estamos verificando tu sesión. Inténtalo de nuevo.');
      return;
    }
    if (!user) {
      void confirmUserAction(
        'Inicia sesión',
        'Debes iniciar sesión o registrarte para elegir tu equipo favorito.',
        { confirmLabel: 'Iniciar sesión' },
      ).then((shouldLogin) => {
        if (shouldLogin) router.push('/login');
      });
      return;
    }
    setModalVisible(true);
  };

  const handleSelectFavoriteClub = async (equipo: any) => {
    const nextClub = selectedClub?.id === equipo.id ? null : equipo;
    try {
      await saveFavoriteClub(nextClub);
      setModalVisible(false);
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

  // Función para abrir enlaces y archivos PDF
  const openLink = async (url: string) => {
    try {
      const fullUrl = url.startsWith('http') ? url : `https://${url}`;
      await Linking.openURL(fullUrl);
    } catch (error) {
      console.error('Error al abrir enlace:', error);
      showUserMessage('Error', 'No se pudo abrir el enlace o documento en este dispositivo.');
    }
  };

  const handleOpenQRCode = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      showUserMessage('Código QR no disponible', 'Abre esta opción desde la versión web.');
      return;
    }

    try {
      const appUrl = new URL('/', window.location.origin).toString();
      setQrUrl(appUrl);
      setQrModalVisible(true);
    } catch (error) {
      console.error('No se pudo determinar la URL pública de la aplicación:', error);
      showUserMessage('No se pudo crear el código QR', 'Inténtalo de nuevo más tarde.');
    }
  };

  const qrModalContent = (
    <View
      style={[
        styles.modalContent,
        styles.qrModalContent,
        { backgroundColor: colors.screenBackground, borderColor: colors.border },
      ]}
    >
      <View style={styles.modalTitleRow}>
        <Text style={[styles.modalTitle, { color: colors.text }]}>Compartir Liga Hondubet</Text>
        <TouchableOpacity
          onPress={() => setQrModalVisible(false)}
          accessibilityRole="button"
          accessibilityLabel="Cerrar código QR"
        >
          <Ionicons name="close" size={24} color={colors.text} />
        </TouchableOpacity>
      </View>
      <ScrollView
        contentContainerStyle={styles.qrModalScrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.qrDescription, { color: colors.textMuted }]}>
          Escanea el código con tu teléfono para abrir la aplicación.
        </Text>
        {qrUrl ? (
          <>
            <QRCodeView
              value={qrUrl}
              foregroundColor="#030814"
              backgroundColor="#ffffff"
            />
            <Text selectable style={[styles.qrUrl, { color: colors.textSecondary }]}>
              {qrUrl}
            </Text>
          </>
        ) : (
          <Text style={[styles.qrDescription, { color: colors.textMuted }]}>
            No se pudo determinar la dirección pública de la aplicación.
          </Text>
        )}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView
      nativeID="liga-scrollbar-mas"
      style={styles.safeArea}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        
        <View style={styles.header}>
          <Image source={{ uri: LOGO_LIGA_URL }} style={styles.leagueLogo} resizeMode="contain" />
          <Text style={styles.headerTitle}>MÁS</Text>
          <View style={styles.yellowDivider} />
        </View>

        <View style={styles.sectionContainer}>
          
          {/* 1. Mi Cuenta */}
          <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={() => router.push('/mi-cuenta')}>
            <View style={styles.menuLeft}>
              <Ionicons name="person-outline" size={22} color={colors.textMuted} />
              <Text style={styles.menuText}>Mi Cuenta</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.menuItemStatic}>
            <View style={styles.menuLeft}>
              <Ionicons name="moon-outline" size={22} color={colors.textMuted} />
              <Text style={styles.menuText}>Modo oscuro</Text>
            </View>
            <Switch
              trackColor={{ false: colors.switchOff, true: colors.accentGreen }}
              thumbColor={colors.switchThumb}
              value={isDarkMode}
              onValueChange={toggleDarkMode}
              accessibilityLabel="Modo oscuro"
            />
          </View>

          {/* 3. Elige tu equipo favorito (Validado con sesión) */}
          <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={handleOpenEquipoModal}>
            <View style={styles.menuLeft}>
              <Ionicons name="heart-outline" size={22} color={colors.textMuted} />
              <Text style={styles.menuText}>Elige tu equipo favorito</Text>
            </View>
            <View style={styles.rowRightEdit}>
              {selectedClub && user && (
                <>
                  <Image source={{ uri: selectedClub.escudo_url }} style={styles.selectedClubLogo} resizeMode="contain" />
                  <Text style={styles.rowValueClub} numberOfLines={1}>{selectedClub.nombre}</Text>
                </>
              )}
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} style={{ marginLeft: 4 }} />
            </View>
          </TouchableOpacity>

          {/* 4. Campeones Históricos */}
          <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={() => router.push('/campeones')}>
            <View style={styles.menuLeft}>
              <Ionicons name="trophy-outline" size={22} color={colors.textMuted} />
              <Text style={styles.menuText}>Campeones</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          {/* 5. Bases del Campeonato (PDF) */}
          <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={() => openLink(PDF_BASES_URL)}>
            <View style={styles.menuLeft}>
              <Ionicons name="document-text-outline" size={22} color={colors.textMuted} />
              <Text style={styles.menuText}>Bases del Campeonato</Text>
            </View>
            <Ionicons name="open-outline" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          {/* 6. Junta Directiva */}
          <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={() => setJuntaModalVisible(true)}>
            <View style={styles.menuLeft}>
              <Ionicons name="people-outline" size={22} color={colors.textMuted} />
              <Text style={styles.menuText}>Junta Directiva</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          {Platform.OS === 'web' && (
            <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={handleOpenQRCode}>
              <View style={styles.menuLeft}>
                <Ionicons name="qr-code-outline" size={22} color={colors.textMuted} />
                <Text style={styles.menuText}>Compartir Liga Hondubet</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          )}

          {/* Redes Sociales */}
          <TouchableOpacity 
            style={[styles.menuItem, { borderBottomWidth: 0 }]} 
            activeOpacity={0.7}
            onPress={() => setSocialModalVisible(true)}
          >
            <View style={styles.menuLeft}>
              <Ionicons name="share-social-outline" size={22} color={colors.textMuted} />
              <Text style={styles.menuText}>Redes Sociales</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>

        </View>
      </ScrollView>

      {/* MODAL DE EQUIPO FAVORITO */}
      {modalVisible && (
        <Modal
          animationType="slide"
          transparent
          visible
          onRequestClose={() => setModalVisible(false)}
        >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalDragIndicator} />
              <View style={styles.modalTitleRow}>
                <Text style={styles.modalTitle}>Elegí tu club favorito</Text>
                <TouchableOpacity onPress={() => setModalVisible(false)}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            {loadingEquipos ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.warning} />
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.equiposGrid} showsVerticalScrollIndicator={false}>
                {equipos.map((equipo) => {
                  const isSelected = selectedClub?.id === equipo.id;
                  return (
                    <TouchableOpacity
                      key={equipo.id}
                      style={[styles.equipoCard, isSelected && styles.equipoCardSelected]}
                      activeOpacity={0.8}
                      onPress={() => void handleSelectFavoriteClub(equipo)}
                    >
                      {isSelected && (
                        <View style={styles.checkBadge}>
                          <FontAwesome5 name="heart" size={14} color="#ef4444" solid />
                        </View>
                      )}
                      <Image source={{ uri: equipo.escudo_url }} style={styles.equipoLogo} resizeMode="contain" />
                      <Text style={styles.equipoNombre} numberOfLines={2}>{equipo.nombre}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
        </Modal>
      )}

      {/* MODAL DE JUNTA DIRECTIVA */}
      {juntaModalVisible && (
        <Modal
          animationType="slide"
          transparent
          visible
          onRequestClose={() => setJuntaModalVisible(false)}
        >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '85%' }]}>
            
            <View style={styles.modalHeader}>
              <View style={styles.modalDragIndicator} />
              <View style={styles.modalTitleRow}>
                <TouchableOpacity onPress={() => setJuntaModalVisible(false)}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.juntaSectionTitle}>JUNTA DIRECTIVA</Text>

              {MIEMBROS_JUNTA_DIRECTIVA.map((miembro) => (
                <View key={miembro.id} style={styles.juntaCard}>
                  <Image
                    source={{ uri: miembro.fotoUrl }}
                    style={styles.juntaMemberImg}
                    resizeMode="cover"
                  />
                  <View style={styles.juntaInfoContainer}>
                    <Text style={styles.juntaRoleText}>{miembro.cargo}</Text>
                    <Text style={styles.juntaNameMain}>
                      {miembro.nombrePrincipal} {miembro.nombreSecundario}
                    </Text>
                  </View>
                </View>
              ))}

            </ScrollView>

          </View>
        </View>
        </Modal>
      )}

      {/* MODAL DE REDES SOCIALES */}
      {socialModalVisible && (
        <Modal
          animationType="slide"
          transparent
          visible
          onRequestClose={() => setSocialModalVisible(false)}
        >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '85%' }]}>
            
            <View style={styles.modalHeader}>
              <View style={styles.modalDragIndicator} />
              <View style={styles.modalTitleRow}>
                <TouchableOpacity onPress={() => setSocialModalVisible(false)}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.socialHeaderTitleContainer}>
              <Text style={styles.socialMainTitle}>REDES SOCIALES</Text>
              <Text style={styles.socialSubTitle}>Seguí a la liga en sus canales oficiales.</Text>
            </View>

            <ScrollView contentContainerStyle={styles.socialListContainer} showsVerticalScrollIndicator={false}>
              
              {/* Facebook */}
              <TouchableOpacity 
                style={styles.socialCard} 
                activeOpacity={0.8}
                onPress={() => openLink('https://facebook.com/lnfphonduras')}
              >
                <View style={styles.socialCardLeft}>
                  <View style={styles.socialIconBox}>
                    <FontAwesome5 name="facebook-f" size={20} color="#ffffff" />
                  </View>
                  <View>
                    <Text style={styles.socialCardTitle}>FACEBOOK</Text>
                    <Text style={styles.socialCardSub}>facebook.com/lnfphonduras</Text>
                  </View>
                </View>
                <Ionicons name="open-outline" size={18} color={colors.textMuted} />
              </TouchableOpacity>

              {/* X (Twitter) */}
              <TouchableOpacity 
                style={styles.socialCard} 
                activeOpacity={0.8}
                onPress={() => openLink('https://x.com/lnfphonduras')}
              >
                <View style={styles.socialCardLeft}>
                  <View style={styles.socialIconBox}>
                    <FontAwesome5 name="twitter" size={18} color="#ffffff" />
                  </View>
                  <View>
                    <Text style={styles.socialCardTitle}>X</Text>
                    <Text style={styles.socialCardSub}>x.com/lnfphonduras</Text>
                  </View>
                </View>
                <Ionicons name="open-outline" size={18} color={colors.textMuted} />
              </TouchableOpacity>

              {/* Instagram */}
              <TouchableOpacity 
                style={styles.socialCard} 
                activeOpacity={0.8}
                onPress={() => openLink('https://instagram.com/lnfphonduras')}
              >
                <View style={styles.socialCardLeft}>
                  <View style={styles.socialIconBox}>
                    <FontAwesome5 name="instagram" size={20} color="#ffffff" />
                  </View>
                  <View>
                    <Text style={styles.socialCardTitle}>INSTAGRAM</Text>
                    <Text style={styles.socialCardSub}>instagram.com/lnfphonduras</Text>
                  </View>
                </View>
                <Ionicons name="open-outline" size={18} color={colors.textMuted} />
              </TouchableOpacity>

              {/* TikTok */}
              <TouchableOpacity 
                style={styles.socialCard} 
                activeOpacity={0.8}
                onPress={() => openLink('https://tiktok.com/@lnfphonduras')}
              >
                <View style={styles.socialCardLeft}>
                  <View style={styles.socialIconBox}>
                    <FontAwesome5 name="tiktok" size={18} color="#ffffff" />
                  </View>
                  <View>
                    <Text style={styles.socialCardTitle}>TIKTOK</Text>
                    <Text style={styles.socialCardSub}>tiktok.com/@lnfphonduras</Text>
                  </View>
                </View>
                <Ionicons name="open-outline" size={18} color={colors.textMuted} />
              </TouchableOpacity>

              {/* YouTube */}
              <TouchableOpacity 
                style={[styles.socialCard, { marginBottom: 10 }]} 
                activeOpacity={0.8}
                onPress={() => openLink('https://youtube.com/@lnfphonduras')}
              >
                <View style={styles.socialCardLeft}>
                  <View style={styles.socialIconBox}>
                    <FontAwesome5 name="youtube" size={18} color="#ffffff" />
                  </View>
                  <View>
                    <Text style={styles.socialCardTitle}>YOUTUBE</Text>
                    <Text style={styles.socialCardSub}>youtube.com/@lnfphonduras</Text>
                  </View>
                </View>
                <Ionicons name="open-outline" size={18} color={colors.textMuted} />
              </TouchableOpacity>

            </ScrollView>

          </View>
        </View>
        </Modal>
      )}

      {qrModalVisible && (
        Platform.OS === 'web' ? (
          <View
            style={[
              styles.modalOverlay,
              styles.qrModalOverlay,
              styles.webQrModalOverlay,
              StyleSheet.absoluteFill,
            ]}
          >
            {qrModalContent}
          </View>
        ) : (
          <Modal
            animationType="fade"
            transparent
            visible
            onRequestClose={() => setQrModalVisible(false)}
          >
            <View style={[styles.modalOverlay, styles.qrModalOverlay]}>
              {qrModalContent}
            </View>
          </Modal>
        )
      )}

    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#060d1e', paddingTop: Platform.OS === 'android' ? 32 : 8 },
  container: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 1000 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    paddingHorizontal: 16,
    paddingBottom: 130,
  },
  header: { alignItems: 'center', paddingTop: 4, paddingBottom: 12 },
  leagueLogo: { width: 170, height: 70, marginBottom: 2 },
  headerTitle: { color: '#ffffff', fontSize: 20, fontWeight: '900', letterSpacing: 1.5 },
  yellowDivider: { height: 3, backgroundColor: '#f59e0b', width: '100%', marginTop: 10, borderRadius: 2 },
  sectionContainer: { marginTop: 16, backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', overflow: 'hidden' },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  menuItemStatic: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 },
  menuText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  rowRightEdit: { flexDirection: 'row', alignItems: 'center' },
  rowValueClub: { color: '#94a3b8', fontSize: 12, maxWidth: 110 },
  selectedClubLogo: { width: 20, height: 20, marginRight: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.75)', justifyContent: 'flex-end' },
  modalContent: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 760 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    backgroundColor: '#060d1e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    paddingHorizontal: 16,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderColor: '#1e293b',
  },
  qrModalOverlay: { justifyContent: 'center', paddingHorizontal: 16 },
  webQrModalOverlay: { zIndex: 10000 },
  qrModalContent: {
    maxWidth: 420,
    maxHeight: '90%',
    borderRadius: 20,
    borderWidth: 1,
    paddingTop: 20,
    paddingBottom: 24,
  },
  qrModalScrollContent: { alignItems: 'center', paddingTop: 12 },
  qrDescription: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  qrUrl: { fontSize: 12, marginTop: 12, textAlign: 'center', width: '100%' },
  modalHeader: { alignItems: 'center', paddingVertical: 6 },
  modalDragIndicator: { width: 40, height: 4, backgroundColor: '#64748b', borderRadius: 2, marginBottom: 4 },
  modalTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', paddingHorizontal: 4 },
  modalTitle: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  loadingContainer: { paddingVertical: 40, alignItems: 'center' },
  equiposGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingVertical: 12 },
  equipoCard: { width: '31%', backgroundColor: 'transparent', borderRadius: 12, padding: 10, alignItems: 'center', marginBottom: 16, position: 'relative' },
  equipoCardSelected: { backgroundColor: '#0f224a', borderWidth: 1, borderColor: '#2563eb' },
  checkBadge: { position: 'absolute', top: 6, right: 6, zIndex: 2 },
  equipoLogo: { width: 50, height: 50, marginBottom: 8 },
  equipoNombre: { color: '#ffffff', fontSize: 11, fontWeight: 'bold', textAlign: 'center' },
  
  /* ESTILOS PARA LA MODAL DE JUNTA DIRECTIVA */
  juntaSectionTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
    marginVertical: 12,
  },
  juntaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    marginBottom: 12,
  },
  juntaMemberImg: {
    width: 74,
    height: 86,
    flexShrink: 0,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
  },
  juntaInfoContainer: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  juntaRoleText: {
    color: '#22c55e',
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  juntaNameMain: {
    width: '100%',
    flexShrink: 1,
    textAlign: 'left',
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },

  /* ESTILOS ESPECÍFICOS PARA EL MODAL DE REDES SOCIALES */
  socialHeaderTitleContainer: {
    paddingHorizontal: 4,
    marginBottom: 16,
  },
  socialMainTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
  },
  socialSubTitle: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 4,
  },
  socialListContainer: {
    paddingBottom: 20,
  },
  socialCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  socialCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  socialIconBox: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialCardTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  socialCardSub: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2,
  },
});