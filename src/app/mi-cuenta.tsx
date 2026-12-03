import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { useThemeContext, useThemedStyles } from '../context/ThemeContext';
import { supabase } from '../services/supabase';
import { confirmUserAction, showUserMessage } from '../utils/userFeedback';

export default function MiCuentaScreen() {
  const { colors, isDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const router = useRouter();
  const {
    user,
    authLoading,
    selectedClub,
    setSelectedClub,
    saveFavoriteClub,
    equipos,
    loadingEquipos,
  } = useApp();
  const isGuest = !user;
  const userId = user?.id;
  const userName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.user_metadata?.first_name ||
    '';

  const [hideSensitive, setHideSensitive] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [clubModalVisible, setClubModalVisible] = useState(false);
  
  // Estado para el selector de fecha nativo (Móvil)
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [dateValue, setDateValue] = useState(new Date());

  // Sincronizar datos del usuario y perfil desde Supabase cuando cambia el usuario o la lista de equipos
  useEffect(() => {
    async function syncUserData() {
      if (authLoading) return;
      if (isGuest) {
        setFirstName('');
        setLastName('');
        setBirthDate('');
        return;
      }

      if (!userId) return;

      const nameParts = userName.trim().split(' ');
      setFirstName(nameParts[0] || '');
      setLastName(nameParts.slice(1).join(' ') || '');
      setBirthDate('');

      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('full_name, fecha_nacimiento, favorite_club_id')
          .eq('id', userId)
          .maybeSingle();

        if (error) throw error;
        if (data) {
          if (data.full_name) {
            const parts = data.full_name.trim().split(' ');
            setFirstName(parts[0] || '');
            setLastName(parts.slice(1).join(' ') || '');
          }
          if (data.fecha_nacimiento) {
            setBirthDate(data.fecha_nacimiento);
          }
        }
      } catch (e) {
        console.error('Error al sincronizar perfil:', e);
        showUserMessage(
          'No se pudo cargar el perfil',
          'Tus datos de cuenta siguen disponibles, pero no se pudo cargar el perfil sincronizado.',
        );
      }
    }
    void syncUserData();
  }, [authLoading, isGuest, userId, userName]);

  // Generar iniciales
  const getInitials = () => {
    if (isGuest) return 'IN';
    const f = firstName ? firstName[0] : user?.email ? user.email[0] : 'U';
    const l = lastName ? lastName[0] : '';
    return (f + l).toUpperCase();
  };

  const formatValue = (text: string) => {
    if (hideSensitive) return '••••••••';
    return text;
  };

  const handleConfirmSignOut = async () => {
    if (authLoading) return;
    const confirmed = await confirmUserAction(
      'Cerrar Sesión',
      '¿Seguro que quieres cerrar sesión de tu cuenta?',
      { confirmLabel: 'Sí, cerrar sesión', destructive: true },
    );
    if (!confirmed) return;

    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      setSelectedClub(null);
      setBirthDate('');
      showUserMessage('Sesión cerrada', 'Has vuelto al modo invitado.');
    } catch (error) {
      console.error('No se pudo cerrar la sesión:', error);
      showUserMessage('Error', 'No se pudo cerrar la sesión. Inténtalo de nuevo.');
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (authLoading || !user) return;
    const firstConfirmation = await confirmUserAction(
      'Eliminar Cuenta',
      '¿Seguro que quieres eliminar tu cuenta? Esta acción es irreversible y perderás todos tus datos sincronizados.',
      { confirmLabel: 'Continuar', destructive: true },
    );
    if (!firstConfirmation) return;

    const finalConfirmation = await confirmUserAction(
      'Confirmación final',
      'La eliminación no se puede deshacer. ¿Eliminar definitivamente tu cuenta?',
      { confirmLabel: 'Eliminar definitivamente', destructive: true },
    );
    if (!finalConfirmation) return;

    let accountDeleted = false;
    try {
      const { error: deleteError } = await supabase.rpc('delete_user_account');
      if (deleteError) throw deleteError;
      accountDeleted = true;

      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
      if (signOutError) throw signOutError;

      setSelectedClub(null);
      setBirthDate('');
      showUserMessage('Cuenta eliminada', 'Tu cuenta se eliminó correctamente.');
    } catch (error) {
      console.error('No se pudo eliminar la cuenta:', error);
      if (accountDeleted) {
        setSelectedClub(null);
        setBirthDate('');
        showUserMessage(
          'Cuenta eliminada',
          'La cuenta fue eliminada, pero no se pudo confirmar el cierre de sesión local.',
        );
      } else {
        showUserMessage(
          'No se pudo eliminar la cuenta',
          'Ocurrió un error al eliminar tu cuenta. Tu sesión sigue activa; inténtalo de nuevo.',
        );
      }
    }
  };

  // Manejar cambio de fecha desde el DateTimePicker nativo (Móvil)
  const onDateChange = (event: any, selectedDate?: Date) => {
    setDatePickerVisible(false);
    if (event.type === 'set' && selectedDate) {
      setDateValue(selectedDate);
      const day = String(selectedDate.getDate()).padStart(2, '0');
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const year = selectedDate.getFullYear();
      setBirthDate(`${day}/${month}/${year}`);
    }
  };

  const handleSaveFanProfile = async () => {
    if (authLoading) {
      showUserMessage('Un momento', 'Estamos verificando tu sesión. Inténtalo de nuevo.');
      return;
    }
    if (isGuest) {
      const shouldLogin = await confirmUserAction(
        'Inicia sesión',
        'Debes iniciar sesión para guardar tu perfil de fan.',
        { confirmLabel: 'Iniciar sesión' },
      );
      if (shouldLogin) router.push('/login');
      return;
    }

    if (user) {
      try {
        const { error } = await supabase
          .from('profiles')
          .upsert(
            {
              id: user.id,
              email: user.email,
              full_name: `${firstName} ${lastName}`.trim() ||
                user.user_metadata?.full_name ||
                user.user_metadata?.name ||
                'Usuario',
              favorite_club_id: selectedClub ? selectedClub.id : null,
              fecha_nacimiento: birthDate || null,
            },
            { onConflict: 'id' },
          );

        if (error) throw error;
        showUserMessage('¡Éxito!', 'Tu perfil de fan se guardó correctamente.');
      } catch (error) {
        console.error('Error al guardar perfil de fan:', error);
        showUserMessage('Error al guardar', 'No se pudo guardar tu perfil. Inténtalo de nuevo.');
      }
    }
  };

  // Función para abrir el modal del club validando si hay sesión iniciada
  const handleOpenClubModal = () => {
    if (authLoading) {
      showUserMessage('Un momento', 'Estamos verificando tu sesión. Inténtalo de nuevo.');
      return;
    }
    if (isGuest) {
      void confirmUserAction(
        'Inicia sesión',
        'Debes iniciar sesión o registrarte para elegir tu equipo favorito.',
        { confirmLabel: 'Iniciar sesión' },
      ).then((shouldLogin) => {
        if (shouldLogin) router.push('/login');
      });
      return;
    }
    setClubModalVisible(true);
  };

  const handleSelectClub = async (equipo: any) => {
    const nextClub = selectedClub?.id === equipo.id ? null : equipo;
    try {
      await saveFavoriteClub(nextClub);
      setClubModalVisible(false);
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {/* HEADER SUPERIOR */}
      <View style={styles.topHeader}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
          <Text style={styles.backText}>Volver</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mi Cuenta</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        
        {/* AVATAR CON INICIALES Y BOTÓN OCULTAR */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{getInitials()}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileNameText}>
              {formatValue(isGuest ? 'Invitado' : `${firstName} ${lastName}`.trim() || 'Usuario')}
            </Text>
            <Text style={styles.profileSubText}>
              {formatValue(isGuest ? 'No registrado' : user?.email || '')}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setHideSensitive(!hideSensitive)}
          >
            <Ionicons
              name={hideSensitive ? 'eye-off-outline' : 'eye-outline'}
              size={24}
              color={colors.text}
            />
          </TouchableOpacity>
        </View>

        {/* SECCIÓN CUENTA */}
        <Text style={styles.sectionHeader}>CUENTA</Text>
        <View style={styles.listGroup}>
          <View style={styles.listItem}>
            <View style={styles.listLeft}>
              <Ionicons name="mail-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Correo Electrónico</Text>
            </View>
            <Text style={styles.value}>
              {isGuest ? 'No registrado' : formatValue(user?.email || '')}
            </Text>
          </View>

          <View style={styles.listItem}>
            <View style={styles.listLeft}>
              <Ionicons name="person-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Nombre/s</Text>
            </View>
            <Text style={styles.value}>
              {isGuest ? '--' : formatValue(firstName || 'Usuario')}
            </Text>
          </View>

          <View style={styles.listItem}>
            <View style={styles.listLeft}>
              <Ionicons name="person-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Apellido/s</Text>
            </View>
            <Text style={styles.value}>
              {isGuest ? '--' : formatValue(lastName || '--')}
            </Text>
          </View>

          <View style={styles.listItem}>
            <View style={styles.listLeft}>
              <Ionicons name="call-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Teléfono Móvil</Text>
            </View>
            <TouchableOpacity style={styles.rowRightBtn}>
              <Text style={styles.rowBtnText}>{formatValue('Agregar')}</Text>
              <Ionicons name="create-outline" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* SECCIÓN SEGURIDAD */}
        {!isGuest && (
          <>
            <Text style={styles.sectionHeader}>SEGURIDAD</Text>
            <View style={styles.listGroup}>
              <TouchableOpacity
                style={styles.listItem}
                onPress={() => showUserMessage('Cambiar contraseña', 'Esta opción estará disponible próximamente.')}
              >
                <View style={styles.listLeft}>
                  <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} />
                  <Text style={styles.label}>Cambiar contraseña</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#059669" />
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* SECCIÓN PERFIL DE FAN */}
        <View style={styles.fanHeaderRow}>
          <Text style={styles.sectionHeader}>PERFIL DE FAN</Text>
          <View style={styles.fanBadge}>
            <Text style={styles.fanBadgeText}>FAN</Text>
          </View>
        </View>

        <View style={styles.listGroup}>
          {/* FECHA DE NACIMIENTO MULTIPLATAFORMA (WEB / MÓVIL) */}
          <TouchableOpacity
            style={styles.listItem}
            onPress={async () => {
              if (authLoading) {
                showUserMessage('Un momento', 'Estamos verificando tu sesión. Inténtalo de nuevo.');
                return;
              }
              if (isGuest) {
                const shouldLogin = await confirmUserAction(
                  'Inicia sesión',
                  'Inicia sesión para registrar tu fecha de nacimiento.',
                  { confirmLabel: 'Iniciar sesión' },
                );
                if (shouldLogin) router.push('/login');
                return;
              }

              // Manejo seguro para Web (PC)
              if (Platform.OS === 'web') {
                const fechaIngresada = prompt('Ingresa tu fecha de nacimiento (Formato DD/MM/YYYY):', birthDate || '15/05/2004');
                if (fechaIngresada !== null) {
                  setBirthDate(fechaIngresada);
                }
                return;
              }

              // Manejo para Móvil (Expo Go / Nativo)
              if (birthDate) {
                const parts = birthDate.split('/');
                if (parts.length === 3) {
                  setDateValue(new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0])));
                }
              }
              setDatePickerVisible(true);
            }}
          >
            <View style={styles.listLeft}>
              <Ionicons name="calendar-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Fecha de Nacimiento</Text>
            </View>
            <View style={styles.rowRightBtn}>
              <Text style={styles.value}>{isGuest ? '--' : (birthDate || 'Seleccionar...')}</Text>
              {!isGuest && <Ionicons name="create-outline" size={16} color={colors.accentBlue} style={{ marginLeft: 6 }} />}
            </View>
          </TouchableOpacity>

          {/* ELEGIR CLUB FAVORITO */}
          <TouchableOpacity style={styles.listItem} onPress={handleOpenClubModal}>
            <View style={styles.listLeft}>
              <Ionicons name="trophy-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Club Favorito</Text>
            </View>
            <View style={styles.rowRightBtn}>
              {selectedClub && !isGuest ? (
                <>
                  <Image source={{ uri: selectedClub.escudo_url }} style={styles.clubLogoInline} resizeMode="contain" />
                  <Text style={styles.valueActive}>{selectedClub.nombre}</Text>
                </>
              ) : (
                <Text style={styles.valuePlaceholder}>Seleccionar equipo...</Text>
              )}
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} style={{ marginLeft: 4 }} />
            </View>
          </TouchableOpacity>
        </View>

        {/* COMPONENTE NATIVO DEL CALENDARIO (Solo se ejecuta en dispositivos móviles) */}
        {datePickerVisible && Platform.OS !== 'web' && (
          <DateTimePicker
            value={dateValue}
            mode="date"
            display="spinner"
            maximumDate={new Date()}
            onChange={onDateChange}
          />
        )}

        {/* BOTÓN GUARDAR PERFIL DE FAN */}
        <TouchableOpacity
          style={styles.saveFanBtn}
          onPress={handleSaveFanProfile}
        >
          <Text style={styles.saveFanBtnText}>GUARDAR PERFIL DE FAN</Text>
        </TouchableOpacity>

        {/* SECCIÓN SESIÓN */}
        <Text style={styles.sectionHeader}>SESIÓN</Text>
        <View style={styles.listGroup}>
          {isGuest ? (
            <TouchableOpacity
              style={styles.loginActionBtn}
              onPress={() => router.push('/login')}
            >
              <Ionicons name="log-in-outline" size={20} color={colors.text} style={{ marginRight: 8 }} />
              <Text style={styles.loginActionBtnText}>Iniciar Sesión / Registrarse</Text>
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity style={styles.listItem} onPress={handleConfirmSignOut}>
                <View style={styles.listLeft}>
                  <Ionicons name="log-out-outline" size={20} color={colors.textMuted} />
                  <Text style={styles.label}>Cerrar Sesión</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.listItem, { borderBottomWidth: 0 }]} onPress={handleConfirmDeleteAccount}>
                <View style={styles.listLeft}>
                  <Ionicons name="trash-outline" size={20} color="#ef4444" />
                  <Text style={[styles.label, { color: '#ef4444' }]}>Eliminar Cuenta</Text>
                </View>
              </TouchableOpacity>
            </>
          )}
        </View>

      </ScrollView>

      {/* MODAL PARA ELEGIR EQUIPO FAVORITO */}
      <Modal animationType="slide" transparent={true} visible={clubModalVisible} onRequestClose={() => setClubModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalDragIndicator} />
              <View style={styles.modalTitleRow}>
                <Text style={styles.modalTitle}>Elegí tu club favorito</Text>
                <TouchableOpacity onPress={() => setClubModalVisible(false)}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>

            {loadingEquipos ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#2563eb" />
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
                      onPress={() => void handleSelectClub(equipo)}
                    >
                      {isSelected && (
                        <View style={styles.checkBadge}>
                          <Ionicons name="checkmark-circle" size={18} color={colors.accentBlue} />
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

    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#030814', paddingTop: Platform.OS === 'android' ? 32 : 8 },
  topHeader: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 960 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: { flexDirection: 'row', alignItems: 'center' },
  backText: { color: '#ffffff', fontSize: 16, fontWeight: '600', marginLeft: 4 },
  headerTitle: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
  container: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 960 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    paddingHorizontal: 20,
    paddingBottom: 60,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#ffffff', fontSize: 20, fontWeight: 'bold' },
  profileInfo: { flex: 1, marginLeft: 16 },
  profileNameText: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
  profileSubText: { color: '#64748b', fontSize: 13, marginTop: 2 },
  eyeButton: { padding: 8 },
  sectionHeader: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 10,
    marginTop: 16,
  },
  listGroup: { marginBottom: 10 },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  listLeft: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  label: { color: '#ffffff', fontSize: 15, fontWeight: '500' },
  value: { color: '#94a3b8', fontSize: 14 },
  valuePlaceholder: { color: '#64748b', fontSize: 14 },
  valueActive: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  clubLogoInline: { width: 20, height: 20, marginRight: 6 },
  rowRightBtn: { flexDirection: 'row', alignItems: 'center' },
  rowBtnText: { color: '#94a3b8', fontSize: 14 },
  fanHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fanBadge: {
    backgroundColor: '#0f2942',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  fanBadgeText: { color: '#2563eb', fontSize: 11, fontWeight: 'bold' },
  saveFanBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginVertical: 20,
  },
  saveFanBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 0.8,
  },
  loginActionBtn: {
    flexDirection: 'row',
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginActionBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 0.8,
  },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#060d1e', borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '80%', paddingHorizontal: 16, paddingBottom: 30, borderTopWidth: 1, borderColor: '#1e293b' },
  modalHeader: { alignItems: 'center', paddingVertical: 10 },
  modalDragIndicator: { width: 40, height: 4, backgroundColor: '#64748b', borderRadius: 2, marginBottom: 12 },
  modalTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', paddingHorizontal: 4 },
  modalTitle: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
  loadingContainer: { paddingVertical: 40, alignItems: 'center' },
  equiposGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingVertical: 16 },
  equipoCard: { width: '31%', backgroundColor: 'transparent', borderRadius: 12, padding: 10, alignItems: 'center', marginBottom: 16, position: 'relative' },
  equipoCardSelected: { backgroundColor: '#0f224a', borderWidth: 1, borderColor: '#2563eb' },
  checkBadge: { position: 'absolute', top: 6, right: 6, zIndex: 2 },
  equipoLogo: { width: 48, height: 48, marginBottom: 8 },
  equipoNombre: { color: '#ffffff', fontSize: 11, fontWeight: 'bold', textAlign: 'center' },
});