import { Ionicons } from '@expo/vector-icons';
import { makeRedirectUri } from 'expo-auth-session';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import {
  ActivityIndicator,
  Image,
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
import { obtenerMensajeErrorAuth } from '../utils/authMessages';
import { showUserMessage } from '../utils/userFeedback';

const LOGO_LIGA_URL = 'https://fzsslrjywpwztqlflznr.supabase.co/storage/v1/object/public/escudos/hondubet.jpeg';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { colors, isDarkMode } = useThemeContext();
  const styles = useThemedStyles(baseStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ oauth?: string; error_description?: string }>();
  const { user, authLoading } = useApp();

  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [telefono, setTelefono] = useState('');
  
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (params.error_description) {
      showUserMessage('Error con Google', params.error_description);
      router.replace('/login');
      return;
    }
    if (authLoading || params.oauth !== 'google' || !user) return;
    showUserMessage('¡Bienvenido!', 'Sesión iniciada correctamente con Google.');
    router.replace('/(tabs)/mas');
  }, [authLoading, params.error_description, params.oauth, router, user]);

  const handleAuth = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password.trim()) {
      showUserMessage('Datos incompletos', 'Ingresa tu correo y contraseña.');
      return;
    }
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      showUserMessage('Correo no válido', 'Ingresa un correo electrónico válido.');
      return;
    }

    if (isRegisterMode) {
      if (normalizedEmail !== confirmEmail.trim().toLowerCase()) {
        showUserMessage('Revisa el correo', 'Los correos electrónicos no coinciden.');
        return;
      }
      if (password !== confirmPassword) {
        showUserMessage('Revisa la contraseña', 'Las contraseñas no coinciden.');
        return;
      }
      if (password.length < 8) {
        showUserMessage(
          'Contraseña muy corta',
          'La contraseña debe tener al menos 8 caracteres.',
        );
        return;
      }
      if (!nombre.trim() || !apellido.trim()) {
        showUserMessage('Datos incompletos', 'Ingresa tu nombre y apellido.');
        return;
      }
    }

    setLoading(true);
    try {
      if (isRegisterMode) {
        const fullName = `${nombre.trim()} ${apellido.trim()}`;
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              full_name: fullName,
              phone: telefono.trim(),
            },
          },
        });

        if (error) throw error;

        if (data.user && data.session) {
          const { error: profileError } = await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              email: data.user.email,
              full_name: fullName,
              phone: telefono.trim(),
            },
            { onConflict: 'id' },
          );
          if (profileError) {
            throw new Error(
              'La cuenta se creó, pero no se pudo guardar el perfil. Inicia sesión y vuelve a intentarlo.',
            );
          }
        }

        if (data.session) {
          showUserMessage('Cuenta creada', 'Tu cuenta está lista. Ya iniciaste sesión.');
          router.replace('/(tabs)/mas');
        } else {
          showUserMessage(
            'Verifica tu correo',
            'Te enviamos un correo con las instrucciones para activar tu cuenta antes de iniciar sesión.',
          );
          setIsRegisterMode(false);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (error) throw error;

        if (data?.session) {
          showUserMessage('¡Bienvenido!', 'Sesión iniciada correctamente.');
          router.replace('/(tabs)/mas');
        } else {
          showUserMessage(
            'Verifica tu correo',
            'Tu cuenta aún necesita verificar el correo antes de iniciar sesión.',
          );
        }
      }
    } catch (error) {
      console.error('Error en autenticación por correo:', error);
      const profileSaveError =
        error instanceof Error && error.message.startsWith('La cuenta se creó, pero');
      showUserMessage(
        profileSaveError
          ? 'Cuenta creada parcialmente'
          : isRegisterMode
            ? 'No se pudo crear la cuenta'
            : 'No se pudo iniciar sesión',
        profileSaveError ? error.message : obtenerMensajeErrorAuth(error),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      const redirectTo = Platform.OS === 'web'
        ? `${window.location.origin}/login?oauth=google`
        : makeRedirectUri({
            scheme: 'liganacionalapp',
            path: 'login',
          });
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: Platform.OS !== 'web',
        },
      });
      if (error) throw error;
      if (!data.url) throw new Error('Supabase no devolvió la URL de autenticación.');

      if (Platform.OS === 'web') return;

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') return;

      const callbackUrl = new URL(result.url);
      const oauthError =
        callbackUrl.searchParams.get('error_description') ??
        new URLSearchParams(callbackUrl.hash.slice(1)).get('error_description');
      if (oauthError) throw new Error(oauthError);

      const code = callbackUrl.searchParams.get('code');
      if (!code) {
        throw new Error('Google no devolvió el código de autenticación.');
      }

      const { data: sessionData, error: exchangeError } =
        await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw exchangeError;

      if (sessionData.user) {
        const fullName =
          sessionData.user.user_metadata?.full_name ||
          sessionData.user.user_metadata?.name ||
          'Usuario';
        const { error: profileError } = await supabase.from('profiles').upsert(
          {
            id: sessionData.user.id,
            email: sessionData.user.email,
            full_name: fullName,
          },
          { onConflict: 'id' },
        );
        if (profileError) {
          console.error('No se pudo guardar el perfil de Google:', profileError);
          showUserMessage(
            'Perfil pendiente',
            'La sesión inició, pero no se pudo sincronizar el perfil. Puedes reintentarlo desde Mi Cuenta.',
          );
        } else {
          showUserMessage('¡Bienvenido!', 'Sesión iniciada correctamente con Google.');
        }
        router.replace('/(tabs)/mas');
      }
    } catch (error) {
      console.error('Error al iniciar sesión con Google:', error);
      showUserMessage('Error con Google', obtenerMensajeErrorAuth(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      
      {/* BOTÓN VOLVER */}
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Ionicons name="chevron-back" size={24} color={colors.text} />
        <Text style={styles.backText}>Volver</Text>
      </TouchableOpacity>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        
        {/* ENCABEZADO Y LOGO */}
        <View style={styles.header}>
          <Image source={{ uri: LOGO_LIGA_URL }} style={styles.leagueLogo} resizeMode="contain" />
          <Text style={styles.headerTitle}>{isRegisterMode ? 'REGISTRO' : 'INGRESAR'}</Text>
          <Text style={styles.subTitle}>
            {isRegisterMode ? 'Creá tu cuenta para disfrutar de todas las funciones' : 'Iniciá sesión para acceder a todas las funciones'}
          </Text>
        </View>

        {/* TARJETA DE FORMULARIO */}
        <View style={styles.formCard}>
          
          {isRegisterMode && (
            <Text style={styles.groupLabel}>CORREO ELECTRÓNICO</Text>
          )}

          <View style={styles.inputRow}>
            <Ionicons name="mail-outline" size={20} color={colors.textMuted} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Correo Electrónico"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          {isRegisterMode && (
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={20} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Confirmá tu correo electrónico"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                value={confirmEmail}
                onChangeText={setConfirmEmail}
              />
            </View>
          )}

          {isRegisterMode && (
            <Text style={styles.groupLabel}>CONTRASEÑA</Text>
          )}

          <View style={styles.inputRow}>
            <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Contraseña"
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
              <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.accentBlue} />
            </TouchableOpacity>
          </View>

          {isRegisterMode && (
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Confirmar contraseña"
                placeholderTextColor={colors.textMuted}
                secureTextEntry={!showConfirmPassword}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
              <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeIcon}>
                <Ionicons name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.accentBlue} />
              </TouchableOpacity>
            </View>
          )}

          {isRegisterMode && (
            <Text style={styles.groupLabel}>DATOS PERSONALES</Text>
          )}

          {isRegisterMode && (
            <>
              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={20} color={colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Nombre/s"
                  placeholderTextColor={colors.textMuted}
                  value={nombre}
                  onChangeText={setNombre}
                />
              </View>

              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={20} color={colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Apellido/s"
                  placeholderTextColor={colors.textMuted}
                  value={apellido}
                  onChangeText={setApellido}
                />
              </View>

              <View style={styles.inputRow}>
                <Ionicons name="call-outline" size={20} color={colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Teléfono Móvil"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="phone-pad"
                  value={telefono}
                  onChangeText={setTelefono}
                />
              </View>
            </>
          )}

          {/* BOTÓN PRINCIPAL ACCIÓN */}
          <TouchableOpacity style={styles.btnPrimary} onPress={handleAuth} disabled={loading}>
            {loading ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <Text style={styles.btnPrimaryText}>{isRegisterMode ? 'CREAR CUENTA' : 'INGRESAR'}</Text>
            )}
          </TouchableOpacity>

          {!isRegisterMode && (
            <TouchableOpacity style={styles.forgotBtn}>
              <Text style={styles.forgotText}>¿OLVIDASTE TU CONTRASEÑA?</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* BOTÓN GOOGLE */}
        <TouchableOpacity style={styles.btnGoogle} onPress={handleGoogleSignIn} disabled={loading}>
          <Ionicons name="logo-google" size={18} color={colors.text} style={{ marginRight: 10 }} />
          <Text style={styles.btnGoogleText}>Continuar con Google</Text>
        </TouchableOpacity>

        {/* CAMBIO ENTRE LOGIN Y REGISTRO */}
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>
            {isRegisterMode ? 'Ya tienes una cuenta ?' : 'Aún no posees una cuenta ?'}
          </Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity style={styles.btnSecondary} onPress={() => setIsRegisterMode(!isRegisterMode)}>
          <Ionicons name={isRegisterMode ? 'log-in-outline' : 'person-add-outline'} size={18} color={colors.text} style={{ marginRight: 8 }} />
          <Text style={styles.btnSecondaryText}>
            {isRegisterMode ? 'INGRESAR' : 'REGÍSTRATE AQUÍ'}
          </Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#030814', paddingTop: Platform.OS === 'android' ? 32 : 8 },
  backButton: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 760 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backText: { color: '#ffffff', fontSize: 16, fontWeight: '600', marginLeft: 4 },
  container: {
    width: Platform.OS === 'web' ? '100%' : undefined,
    maxWidth: Platform.OS === 'web' ? 760 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : undefined,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  header: { alignItems: 'center', marginTop: 4, marginBottom: 20 },
  leagueLogo: { width: 130, height: 55, marginBottom: 6 },
  headerTitle: { color: '#ffffff', fontSize: 22, fontWeight: '900', letterSpacing: 1.5 },
  subTitle: { color: '#94a3b8', fontSize: 13, marginTop: 4, textAlign: 'center' },
  formCard: { backgroundColor: '#0f172a', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#1e293b' },
  groupLabel: { color: '#64748b', fontSize: 11, fontWeight: 'bold', letterSpacing: 1, marginBottom: 10, marginTop: 14 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#1e293b', paddingVertical: 10, marginBottom: 8 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, color: '#ffffff', fontSize: 14, paddingVertical: 4 },
  eyeIcon: { padding: 4 },
  btnPrimary: { backgroundColor: '#2563eb', paddingVertical: 14, borderRadius: 8, alignItems: 'center', marginTop: 20 },
  btnPrimaryText: { color: '#ffffff', fontWeight: 'bold', fontSize: 14, letterSpacing: 1 },
  forgotBtn: { alignItems: 'center', marginTop: 16 },
  forgotText: { color: '#94a3b8', fontSize: 11, fontWeight: 'bold', letterSpacing: 0.5 },
  btnGoogle: { flexDirection: 'row', backgroundColor: '#ea4335', paddingVertical: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  btnGoogleText: { color: '#ffffff', fontWeight: 'bold', fontSize: 14 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#1e293b' },
  dividerText: { color: '#64748b', fontSize: 11, paddingHorizontal: 10 },
  btnSecondary: { borderWidth: 1, borderColor: '#1e293b', backgroundColor: '#060d1e', borderRadius: 8, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  btnSecondaryText: { color: '#ffffff', fontWeight: 'bold', fontSize: 13, letterSpacing: 1 },
});