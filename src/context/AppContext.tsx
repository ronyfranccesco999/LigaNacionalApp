import { User } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { supabase } from '../services/supabase';
import { showUserMessage } from '../utils/userFeedback';

export interface UserProfile {
  id: string;
  email: string | null;
  full_name: string;
  phone: string | null;
  fecha_nacimiento: string | null;
  favorite_club_id: number | string | null;
  updated_at: string | null;
}

export type UserProfileInput = Omit<UserProfile, 'id' | 'updated_at'>;

interface AppContextType {
  selectedClub: any;
  setSelectedClub: (club: any) => void;
  saveFavoriteClub: (club: any) => Promise<void>;
  profile: UserProfile | null;
  profileLoading: boolean;
  saveUserProfile: (profile: UserProfileInput) => Promise<UserProfile>;
  equipos: any[];
  loadingEquipos: boolean;
  user: User | null;
  authLoading: boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedClub, setSelectedClub] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [equipos, setEquipos] = useState<any[]>([]);
  const [loadingEquipos, setLoadingEquipos] = useState<boolean>(true);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const cargarEquipos = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('equipos').select('*').order('id', { ascending: true });
      if (!error && data) {
        setEquipos(data);
      }
    } catch (error) {
      console.log('Error al cargar equipos en AppContext:', error);
    } finally {
      setLoadingEquipos(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;
    let previousUserId: string | null = null;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      receivedAuthEvent = true;
      const nextUser = session?.user ?? null;
      const nextUserId = nextUser?.id ?? null;
      if (previousUserId !== nextUserId) {
        previousUserId = nextUserId;
        setSelectedClub(null);
        setProfile(null);
        setProfileLoading(Boolean(nextUserId));
      }
      setUser(nextUser);
      setAuthLoading(false);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (!active || receivedAuthEvent) return;
      const initialUser = data.session?.user ?? null;
      previousUserId = initialUser?.id ?? null;
      setUser(initialUser);
      setProfileLoading(Boolean(initialUser));
      setAuthLoading(false);
    }).catch((error: unknown) => {
      console.error('No se pudo restaurar la sesión de Supabase:', error);
      if (active && !receivedAuthEvent) setAuthLoading(false);
    });

    void Promise.resolve().then(cargarEquipos);

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [cargarEquipos]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const updateRefreshState = (state: string | null) => {
      const refreshTask = state === 'active'
        ? supabase.auth.startAutoRefresh()
        : supabase.auth.stopAutoRefresh();
      void refreshTask.catch((error: unknown) => {
        console.error('No se pudo actualizar la renovación de sesión:', error);
      });
    };

    updateRefreshState(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', updateRefreshState);
    return () => {
      subscription.remove();
      void supabase.auth.stopAutoRefresh().catch((error: unknown) => {
        console.error('No se pudo detener la renovación de sesión:', error);
      });
    };
  }, []);

  const userId = user?.id;
  const profileEmail = user?.email ?? null;
  const profileFullName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    [user?.user_metadata?.first_name, user?.user_metadata?.last_name || user?.user_metadata?.family_name]
      .filter((name) => typeof name === 'string' && name.trim())
      .join(' ') ||
    profileEmail?.split('@')[0] ||
    'Usuario';
  const profilePhone = user?.user_metadata?.phone ?? null;

  const saveUserProfile = useCallback(async (profileInput: UserProfileInput) => {
    if (authLoading) {
      throw new Error('Estamos verificando tu sesión. Inténtalo de nuevo en un momento.');
    }
    if (!user) throw new Error('Inicia sesión para guardar tu equipo favorito.');

    const savedProfile: UserProfile = {
      id: user.id,
      email: profileInput.email ?? user.email ?? null,
      full_name: profileInput.full_name.trim() || profileFullName,
      phone: profileInput.phone?.trim() || null,
      fecha_nacimiento: profileInput.fecha_nacimiento || null,
      favorite_club_id: profileInput.favorite_club_id ?? null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('profiles').upsert(
      savedProfile,
      { onConflict: 'id' },
    );
    if (error) throw error;

    setProfile(savedProfile);
    const favoriteClub = savedProfile.favorite_club_id == null
      ? null
      : equipos.find((team) => Number(team.id) === Number(savedProfile.favorite_club_id)) ?? null;
    setSelectedClub(favoriteClub);
    return savedProfile;
  }, [authLoading, equipos, profileFullName, user]);

  const saveFavoriteClub = useCallback(async (club: any) => {
    if (profileLoading) {
      throw new Error('Estamos cargando tu perfil. Inténtalo de nuevo en un momento.');
    }
    if (!profile) {
      throw new Error('No se pudo cargar tu perfil para guardar el equipo favorito.');
    }

    const currentProfile = profile;
    await saveUserProfile({
      email: currentProfile ? currentProfile.email : profileEmail,
      full_name: currentProfile?.full_name || profileFullName,
      phone: currentProfile ? currentProfile.phone : profilePhone,
      fecha_nacimiento: currentProfile?.fecha_nacimiento ?? null,
      favorite_club_id: club?.id ?? null,
    });
    setSelectedClub(club);
  }, [profile, profileEmail, profileFullName, profileLoading, profilePhone, saveUserProfile]);

  useEffect(() => {
    if (authLoading || loadingEquipos) return;
    if (!userId) return;

    let active = true;

    const loadProfile = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, email, full_name, phone, fecha_nacimiento, favorite_club_id, updated_at')
          .eq('id', userId)
          .maybeSingle();
        if (error) throw error;
        if (!active) return;

        if (!data) {
          await saveUserProfile({
            email: profileEmail,
            full_name: profileFullName,
            phone: profilePhone,
            fecha_nacimiento: null,
            favorite_club_id: null,
          });
          return;
        }

        const loadedProfile: UserProfile = {
          id: userId,
          email: typeof data.email === 'string' ? data.email : profileEmail,
          full_name: typeof data.full_name === 'string' && data.full_name.trim()
            ? data.full_name
            : profileFullName,
          phone: typeof data.phone === 'string' && data.phone.trim() ? data.phone : null,
          fecha_nacimiento: typeof data.fecha_nacimiento === 'string' ? data.fecha_nacimiento : null,
          favorite_club_id:
            typeof data.favorite_club_id === 'number' || typeof data.favorite_club_id === 'string'
              ? data.favorite_club_id
              : null,
          updated_at: typeof data.updated_at === 'string' ? data.updated_at : null,
        };
        setProfile(loadedProfile);

        const favoriteClub = loadedProfile.favorite_club_id == null
          ? null
          : equipos.find((team) => Number(team.id) === Number(loadedProfile.favorite_club_id)) ?? null;
        setSelectedClub(favoriteClub);
      } catch (error) {
        if (!active) return;
        console.error('No se pudo restaurar el perfil del usuario:', error);
        showUserMessage(
          'No se pudo sincronizar tu perfil',
          'Revisa tu conexión e inténtalo de nuevo desde la configuración de cuenta.',
        );
      } finally {
        if (active) setProfileLoading(false);
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [
    authLoading,
    equipos,
    loadingEquipos,
    profileEmail,
    profileFullName,
    profilePhone,
    saveUserProfile,
    userId,
  ]);

  return (
    <AppContext.Provider
      value={{
        selectedClub,
        setSelectedClub,
        saveFavoriteClub,
        profile,
        profileLoading,
        saveUserProfile,
        equipos,
        loadingEquipos,
        user,
        authLoading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp debe ser usado dentro de un AppProvider');
  }
  return context;
};
