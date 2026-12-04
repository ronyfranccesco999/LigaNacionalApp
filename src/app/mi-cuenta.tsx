import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { useThemeContext, useThemedStyles } from '../context/ThemeContext';
import { supabase } from '../services/supabase';
import { confirmUserAction, showUserMessage } from '../utils/userFeedback';

const COUNTRY_CODES = [
  { country: 'Honduras', code: '+504' },
  { country: 'Estados Unidos / Canadá', code: '+1' },
  { country: 'Guatemala', code: '+502' },
  { country: 'El Salvador', code: '+503' },
  { country: 'Nicaragua', code: '+505' },
  { country: 'Costa Rica', code: '+506' },
  { country: 'Panamá', code: '+507' },
  { country: 'México', code: '+52' },
  { country: 'Argentina', code: '+54' },
  { country: 'Brasil', code: '+55' },
  { country: 'Chile', code: '+56' },
  { country: 'Colombia', code: '+57' },
  { country: 'Perú', code: '+51' },
  { country: 'Ecuador', code: '+593' },
  { country: 'Reino Unido', code: '+44' },
  { country: 'Francia', code: '+33' },
  { country: 'Alemania', code: '+49' },
  { country: 'España', code: '+34' },
];

function normalizeBirthDate(value: unknown): string {
  if (typeof value !== 'string') return '';

  const trimmedValue = value.trim();
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(trimmedValue);
  const localMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmedValue);
  const year = Number(isoMatch?.[1] ?? localMatch?.[3]);
  const month = Number(isoMatch?.[2] ?? localMatch?.[2]);
  const day = Number(isoMatch?.[3] ?? localMatch?.[1]);
  if (!year || !month || !day) return '';

  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return '';
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatBirthDate(value: string): string {
  const isoDate = normalizeBirthDate(value);
  if (!isoDate) return '';
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

function dateFromBirthDate(value: string): Date | null {
  const isoDate = normalizeBirthDate(value);
  if (!isoDate) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function splitPhoneNumber(value: unknown): { countryCode: string; localNumber: string } {
  if (typeof value !== 'string' || !value.trim()) {
    return { countryCode: '+504', localNumber: '' };
  }

  const rawPhone = value.trim();
  const digits = rawPhone.replace(/\D/g, '');
  const matchedCountry = [...COUNTRY_CODES]
    .sort((left, right) => right.code.length - left.code.length)
    .find((country) => {
      const countryDigits = country.code.slice(1);
      return digits.startsWith(countryDigits) &&
        (rawPhone.startsWith('+') || digits.length > countryDigits.length + 7);
    });
  if (matchedCountry) {
    return {
      countryCode: matchedCountry.code,
      localNumber: digits.slice(matchedCountry.code.length - 1),
    };
  }

  return { countryCode: '+504', localNumber: digits };
}

function normalizePhoneNumber(localNumber: string, countryCode: string): string | null {
  const digits = localNumber.replace(/\D/g, '');
  return digits ? `${countryCode}${digits}` : null;
}

export default function MiCuentaScreen() {
  const { colors, isDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const router = useRouter();
  const {
    user,
    authLoading,
    profile,
    profileLoading,
    selectedClub,
    setSelectedClub,
    saveFavoriteClub,
    saveUserProfile,
    equipos,
    loadingEquipos,
  } = useApp();
  const isGuest = !user;
  const userId = user?.id;
  const metadataName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    [user?.user_metadata?.first_name, user?.user_metadata?.last_name || user?.user_metadata?.family_name]
      .filter((name) => typeof name === 'string' && name.trim())
      .join(' ');
  const userName = typeof metadataName === 'string' && metadataName.trim()
    ? metadataName
    : user?.email?.split('@')[0] || '';
  const authBirthDate = normalizeBirthDate(user?.user_metadata?.fecha_nacimiento);
  const authPhone = typeof user?.user_metadata?.phone === 'string'
    ? user.user_metadata.phone
    : '';
  const activeProfile = profile?.id === userId ? profile : null;
  const profileName = activeProfile?.full_name?.trim() || userName;
  const nameParts = profileName.trim() ? profileName.trim().split(/\s+/) : [];
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ');

  const [hideSensitive, setHideSensitive] = useState(false);
  const [birthDateOverride, setBirthDateOverride] = useState<{ userId: string; value: string } | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<{
    userId: string;
    countryCode: string;
    localNumber: string;
  } | null>(null);
  const currentPhoneDraft = phoneDraft?.userId === userId ? phoneDraft : null;
  const storedPhone = activeProfile ? activeProfile.phone : authPhone;
  const parsedStoredPhone = splitPhoneNumber(storedPhone);
  const countryCode = currentPhoneDraft?.countryCode ?? parsedStoredPhone.countryCode;
  const phoneLocalNumber = currentPhoneDraft?.localNumber ?? parsedStoredPhone.localNumber;
  const storedBirthDate = normalizeBirthDate(activeProfile?.fecha_nacimiento ?? authBirthDate);
  const birthDate = birthDateOverride && birthDateOverride.userId === userId
    ? birthDateOverride.value
    : storedBirthDate;
  const [clubModalVisible, setClubModalVisible] = useState(false);
  const [countryCodeModalVisible, setCountryCodeModalVisible] = useState(false);
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [datePickerVisible, setDatePickerVisible] = useState(false);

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
      setBirthDateOverride(null);
      setPhoneDraft(null);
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
      setBirthDateOverride(null);
      setPhoneDraft(null);
      showUserMessage('Cuenta eliminada', 'Tu cuenta se eliminó correctamente.');
    } catch (error) {
      console.error('No se pudo eliminar la cuenta:', error);
      if (accountDeleted) {
        setSelectedClub(null);
        setBirthDateOverride(null);
        setPhoneDraft(null);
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
    if (event.type === 'set' && selectedDate && userId) {
      setBirthDateOverride({
        userId,
        value: normalizeBirthDate(
        `${selectedDate.getFullYear()}-${selectedDate.getMonth() + 1}-${selectedDate.getDate()}`,
        ),
      });
    }
  };

  const handleSavePassword = async () => {
    if (!user || authLoading) {
      showUserMessage('Inicia sesión', 'Debes iniciar sesión para cambiar tu contraseña.');
      return;
    }
    if (newPassword.length < 8) {
      showUserMessage('Contraseña muy corta', 'La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showUserMessage('Las contraseñas no coinciden', 'Confirma que ambas contraseñas sean iguales.');
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setPasswordModalVisible(false);
      setNewPassword('');
      setConfirmPassword('');
      showUserMessage('Contraseña actualizada', 'Tu contraseña se cambió correctamente.');
    } catch (error) {
      console.error('No se pudo cambiar la contraseña:', error);
      showUserMessage(
        'No se pudo cambiar la contraseña',
        'Verifica tu conexión e inténtalo de nuevo.',
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const closePasswordModal = () => {
    if (savingPassword) return;
    setPasswordModalVisible(false);
    setNewPassword('');
    setConfirmPassword('');
  };

  const updatePhoneDraft = (nextCountryCode: string, localNumber: string) => {
    if (!userId) return;
    setPhoneDraft({ userId, countryCode: nextCountryCode, localNumber });
  };

  const handlePhoneChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (value.trim().startsWith('+')) {
      const parsedPhone = splitPhoneNumber(value);
      updatePhoneDraft(parsedPhone.countryCode, parsedPhone.localNumber);
      return;
    }
    updatePhoneDraft(countryCode, digits);
  };

  const handleSaveFanProfile = async () => {
    if (authLoading) {
      showUserMessage('Un momento', 'Estamos verificando tu sesión. Inténtalo de nuevo.');
      return;
    }
    if (profileLoading) {
      showUserMessage('Un momento', 'Estamos cargando tu perfil. Inténtalo de nuevo.');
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
    if (!activeProfile) {
      showUserMessage('Perfil no disponible', 'No se pudo cargar tu perfil. Inténtalo de nuevo más tarde.');
      return;
    }

    if (user) {
      const normalizedBirthDate = normalizeBirthDate(birthDate);
      if (birthDate && !normalizedBirthDate) {
        showUserMessage('Fecha no válida', 'Usa una fecha real con formato DD/MM/AAAA.');
        return;
      }

      setSavingProfile(true);
      try {
        await saveUserProfile({
          email: user.email ?? null,
          full_name: `${firstName} ${lastName}`.trim() || userName || 'Usuario',
          phone: normalizePhoneNumber(phoneLocalNumber, countryCode),
          fecha_nacimiento: normalizedBirthDate || null,
          favorite_club_id: selectedClub?.id ?? null,
        });
        showUserMessage('¡Éxito!', 'Tu perfil de fan se guardó correctamente.');
      } catch (error) {
        console.error('Error al guardar perfil de fan:', error);
        showUserMessage('Error al guardar', 'No se pudo guardar tu perfil. Inténtalo de nuevo.');
      } finally {
        setSavingProfile(false);
      }
    }
  };

  // Función para abrir el modal del club validando si hay sesión iniciada
  const handleOpenClubModal = () => {
    if (authLoading) {
      showUserMessage('Un momento', 'Estamos verificando tu sesión. Inténtalo de nuevo.');
      return;
    }
    if (profileLoading) {
      showUserMessage('Un momento', 'Estamos cargando tu perfil. Inténtalo de nuevo.');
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
    <SafeAreaView
      nativeID="liga-scrollbar-mi-cuenta"
      style={styles.safeArea}
      edges={['top', 'left', 'right']}
    >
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

          <View style={styles.phoneListItem}>
            <View style={styles.listLeft}>
              <Ionicons name="call-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Teléfono Móvil</Text>
            </View>
            {isGuest ? (
              <Text style={styles.value}>--</Text>
            ) : (
              <View style={styles.phoneInputRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.countryCodeButton}
                  onPress={() => setCountryCodeModalVisible(true)}
                >
                  <Text style={styles.countryCodeText}>{countryCode}</Text>
                  <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
                </TouchableOpacity>
                <TextInput
                  value={hideSensitive && phoneLocalNumber ? '••••••' : phoneLocalNumber}
                  onChangeText={handlePhoneChange}
                  editable={!hideSensitive && !savingProfile}
                  placeholder="Número local"
                  placeholderTextColor="#64748b"
                  keyboardType="phone-pad"
                  maxLength={18}
                  style={styles.phoneInput}
                />
              </View>
            )}
          </View>
        </View>

        {/* SECCIÓN SEGURIDAD */}
        {!isGuest && (
          <>
            <Text style={styles.sectionHeader}>SEGURIDAD</Text>
            <View style={styles.listGroup}>
              <TouchableOpacity
                style={styles.listItem}
                onPress={() => setPasswordModalVisible(true)}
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
                const fechaIngresada = prompt(
                  'Ingresa tu fecha de nacimiento (Formato DD/MM/YYYY):',
                  formatBirthDate(birthDate),
                );
                if (fechaIngresada !== null) {
                  const normalizedDate = normalizeBirthDate(fechaIngresada);
                  if (!normalizedDate) {
                    showUserMessage('Fecha no válida', 'Usa una fecha real con formato DD/MM/AAAA.');
                    return;
                  }
                  if (userId) setBirthDateOverride({ userId, value: normalizedDate });
                }
                return;
              }

              // Manejo para Móvil (Expo Go / Nativo)
              setDatePickerVisible(true);
            }}
          >
            <View style={styles.listLeft}>
              <Ionicons name="calendar-outline" size={20} color={colors.textMuted} />
              <Text style={styles.label}>Fecha de Nacimiento</Text>
            </View>
            <View style={styles.rowRightBtn}>
              <Text style={styles.value}>
                {isGuest ? '--' : (formatBirthDate(birthDate) || 'Seleccionar...')}
              </Text>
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
            value={dateFromBirthDate(birthDate) ?? new Date()}
            mode="date"
            display="spinner"
            maximumDate={new Date()}
            onChange={onDateChange}
          />
        )}

        {/* BOTÓN GUARDAR PERFIL DE FAN */}
        <TouchableOpacity
          style={[styles.saveFanBtn, (savingProfile || profileLoading) && styles.disabledButton]}
          onPress={handleSaveFanProfile}
          disabled={savingProfile || profileLoading}
        >
          {savingProfile ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.saveFanBtnText}>GUARDAR PERFIL DE FAN</Text>
          )}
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

      <Modal
        animationType="slide"
        transparent
        visible={countryCodeModalVisible}
        onRequestClose={() => setCountryCodeModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalDragIndicator} />
              <View style={styles.modalTitleRow}>
                <Text style={styles.modalTitle}>Código de país</Text>
                <TouchableOpacity onPress={() => setCountryCodeModalVisible(false)}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {COUNTRY_CODES.map((option) => (
                <TouchableOpacity
                  key={option.code}
                  style={styles.countryCodeOption}
                  onPress={() => {
                    updatePhoneDraft(option.code, phoneLocalNumber);
                    setCountryCodeModalVisible(false);
                  }}
                >
                  <Text style={styles.countryCodeOptionText}>{option.country}</Text>
                  <Text style={styles.countryCodeOptionValue}>{option.code}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        transparent
        visible={passwordModalVisible}
        onRequestClose={closePasswordModal}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={styles.passwordModalContent}>
            <View style={styles.passwordModalHeader}>
              <Text style={styles.modalTitle}>Cambiar contraseña</Text>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={savingPassword}
                onPress={closePasswordModal}
              >
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.passwordHint}>Usa al menos 8 caracteres.</Text>
            <TextInput
              style={styles.modalTextInput}
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Nueva contraseña"
              placeholderTextColor="#64748b"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              editable={!savingPassword}
            />
            <TextInput
              style={styles.modalTextInput}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirmar contraseña"
              placeholderTextColor="#64748b"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              editable={!savingPassword}
            />
            <View style={styles.passwordActions}>
              <TouchableOpacity
                style={styles.secondaryModalButton}
                disabled={savingPassword}
                onPress={closePasswordModal}
              >
                <Text style={styles.secondaryModalButtonText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryModalButton, savingPassword && styles.disabledButton]}
                disabled={savingPassword}
                onPress={() => void handleSavePassword()}
              >
                {savingPassword ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.primaryModalButtonText}>Guardar</Text>
                )}
              </TouchableOpacity>
            </View>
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
  phoneListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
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
  phoneInputRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    marginLeft: 8,
  },
  countryCodeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 9,
  },
  countryCodeText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  phoneInput: {
    flex: 1,
    minWidth: 72,
    maxWidth: 160,
    color: '#ffffff',
    fontSize: 14,
    textAlign: 'right',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    backgroundColor: '#0b1425',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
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
  disabledButton: { opacity: 0.6 },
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
  centeredModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  passwordModalContent: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#060d1e',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 20,
  },
  passwordModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  passwordHint: { color: '#94a3b8', fontSize: 13, marginTop: 8, marginBottom: 4 },
  modalTextInput: {
    color: '#ffffff',
    fontSize: 15,
    backgroundColor: '#0b1425',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 12,
  },
  passwordActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  secondaryModalButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 12,
  },
  secondaryModalButtonText: { color: '#cbd5e1', fontWeight: '600' },
  primaryModalButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#2563eb',
    paddingVertical: 12,
  },
  primaryModalButtonText: { color: '#ffffff', fontWeight: '700' },
  countryCodeOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  countryCodeOptionText: { color: '#ffffff', fontSize: 15 },
  countryCodeOptionValue: { color: '#94a3b8', fontSize: 14, fontWeight: '600' },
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