import { User } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { supabase } from '../services/supabase';
import { showUserMessage } from '../utils/userFeedback';

interface AppContextType {
  selectedClub: any;
  setSelectedClub: (club: any) => void;
  saveFavoriteClub: (club: any) => Promise<void>;
  equipos: any[];
  loadingEquipos: boolean;
  user: User | null;
  authLoading: boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedClub, setSelectedClub] = useState<any>(null);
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

  const saveFavoriteClub = useCallback(async (club: any) => {
    if (authLoading) {
      throw new Error('Estamos verificando tu sesión. Inténtalo de nuevo en un momento.');
    }
    if (!user) throw new Error('Inicia sesión para guardar tu equipo favorito.');

    const { error } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        email: user.email,
        full_name:
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'Usuario',
        phone: user.user_metadata?.phone ?? null,
        favorite_club_id: club?.id ?? null,
      },
      { onConflict: 'id' },
    );
    if (error) throw error;
    setSelectedClub(club);
  }, [authLoading, user]);

  const userId = user?.id;
  const profileEmail = user?.email;
  const profileFullName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    profileEmail?.split('@')[0] ||
    'Usuario';
  const profilePhone = user?.user_metadata?.phone ?? null;

  useEffect(() => {
    if (authLoading || loadingEquipos || !userId) return;
    let active = true;

    const loadFavoriteClub = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('favorite_club_id')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!active) return;

      if (!data) {
        const { error: profileError } = await supabase.from('profiles').upsert(
          {
            id: userId,
            email: profileEmail,
            full_name: profileFullName,
            phone: profilePhone,
          },
          { onConflict: 'id' },
        );
        if (profileError) throw profileError;
        if (!active) return;
      }

      const favoriteClub = data?.favorite_club_id == null
        ? null
        : equipos.find((team) => Number(team.id) === Number(data.favorite_club_id)) ?? null;
      setSelectedClub(favoriteClub);
    };

    void loadFavoriteClub().catch((error: unknown) => {
      console.error('No se pudo restaurar el perfil del usuario:', error);
      showUserMessage(
        'No se pudo sincronizar tu perfil',
        'Revisa tu conexión e inténtalo de nuevo desde la configuración de cuenta.',
      );
    });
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
    userId,
  ]);

  return (
    <AppContext.Provider
      value={{
        selectedClub,
        setSelectedClub,
        saveFavoriteClub,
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
