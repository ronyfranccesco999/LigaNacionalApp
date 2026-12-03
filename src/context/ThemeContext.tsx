import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useApp } from './AppContext';
import { supabase } from '../services/supabase';
import { showUserMessage } from '../utils/userFeedback';

const THEME_STORAGE_KEY = '@liganacionalapp/dark-mode';

export interface ThemeColors {
  background: string;
  screenBackground: string;
  surface: string;
  surfaceAlt: string;
  surfaceRaised: string;
  border: string;
  borderSubtle: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accentGreen: string;
  accentBlue: string;
  warning: string;
  danger: string;
  switchOff: string;
  switchThumb: string;
  tabBackground: string;
  tabBorder: string;
  tabActiveBackground: string;
  tabActiveText: string;
  tabInactiveText: string;
}

interface ThemeContextValue {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  colors: ThemeColors;
}

const darkColors: ThemeColors = {
  background: '#030814',
  screenBackground: '#060d1e',
  surface: '#0f172a',
  surfaceAlt: '#0b1329',
  surfaceRaised: '#162238',
  border: '#1e293b',
  borderSubtle: 'rgba(255,255,255,0.08)',
  text: '#ffffff',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  accentGreen: '#22c55e',
  accentBlue: '#2563eb',
  warning: '#f59e0b',
  danger: '#ef4444',
  switchOff: '#1e293b',
  switchThumb: '#ffffff',
  tabBackground: '#050b14',
  tabBorder: '#10223e',
  tabActiveBackground: '#ffffff',
  tabActiveText: '#0a1527',
  tabInactiveText: '#8a99ad',
};

const lightColors: ThemeColors = {
  background: '#f1f5f9',
  screenBackground: '#f8fafc',
  surface: '#ffffff',
  surfaceAlt: '#eef2f7',
  surfaceRaised: '#e2e8f0',
  border: '#cbd5e1',
  borderSubtle: 'rgba(15,23,42,0.12)',
  text: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  accentGreen: '#15803d',
  accentBlue: '#1d4ed8',
  warning: '#b45309',
  danger: '#b91c1c',
  switchOff: '#cbd5e1',
  switchThumb: '#ffffff',
  tabBackground: '#ffffff',
  tabBorder: '#cbd5e1',
  tabActiveBackground: '#dbeafe',
  tabActiveText: '#1e3a8a',
  tabInactiveText: '#64748b',
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeContextProvider({ children }: { children: ReactNode }) {
  const { user, authLoading } = useApp();
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [loadedPreferenceKey, setLoadedPreferenceKey] = useState<string | null>(null);
  const preferenceKey = user
    ? `${THEME_STORAGE_KEY}:${user.id}`
    : THEME_STORAGE_KEY;
  const remoteDarkMode = user?.user_metadata?.dark_mode;

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const cargarPreferencia = async () => {
      try {
        const savedPreference = await AsyncStorage.getItem(preferenceKey);
        if (!active) return;
        if (typeof remoteDarkMode === 'boolean') {
          setIsDarkMode(remoteDarkMode);
        } else if (savedPreference === 'true' || savedPreference === 'false') {
          setIsDarkMode(savedPreference === 'true');
        }
      } catch (error) {
        console.error('No se pudo cargar la preferencia del tema:', error);
      } finally {
        if (active) setLoadedPreferenceKey(preferenceKey);
      }
    };
    void cargarPreferencia();

    return () => {
      active = false;
    };
  }, [authLoading, preferenceKey, remoteDarkMode]);

  useEffect(() => {
    if (authLoading || loadedPreferenceKey !== preferenceKey) return;
    const guardarPreferencia = async () => {
      try {
        await AsyncStorage.setItem(preferenceKey, String(isDarkMode));
      } catch (error) {
        console.error('No se pudo guardar la preferencia del tema localmente:', error);
        showUserMessage(
          'No se guardó la preferencia',
          'No pudimos guardar el tema en este dispositivo.',
        );
        return;
      }

      if (!user || user.user_metadata?.dark_mode === isDarkMode) return;
      try {
        const { error } = await supabase.auth.updateUser({
          data: { dark_mode: isDarkMode },
        });
        if (error) throw error;
      } catch (error) {
        console.error('No se pudo sincronizar la preferencia del tema:', error);
        showUserMessage(
          'No se sincronizó la preferencia',
          'El tema quedó guardado en este dispositivo, pero no se pudo sincronizar con tu cuenta.',
        );
      }
    };
    void guardarPreferencia();
  }, [authLoading, isDarkMode, loadedPreferenceKey, preferenceKey, user]);

  const toggleDarkMode = useCallback(() => {
    setIsDarkMode((currentValue) => !currentValue);
  }, []);

  const colors = isDarkMode ? darkColors : lightColors;
  const value = useMemo(
    () => ({ isDarkMode, toggleDarkMode, colors }),
    [colors, isDarkMode, toggleDarkMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeContext debe usarse dentro de ThemeContextProvider');
  }
  return context;
}

const lightBackgroundColors: Record<string, string> = {
  '#000': '#eef2f7',
  '#000000': '#eef2f7',
  '#030814': lightColors.background,
  '#050b14': lightColors.background,
  '#060d1e': lightColors.screenBackground,
  '#07101e': lightColors.surfaceAlt,
  '#0a1222': lightColors.surfaceAlt,
  '#0a1527': lightColors.surfaceAlt,
  '#0b1329': lightColors.surfaceAlt,
  '#0b1528': lightColors.surfaceAlt,
  '#0c182b': lightColors.surfaceAlt,
  '#0f172a': lightColors.surface,
  '#0f224a': '#e5eefc',
  '#0f2942': '#dbeafe',
  '#10223e': lightColors.border,
  '#10233a': '#e2f0e9',
  '#102d58': '#dbeafe',
  '#131e38': lightColors.surfaceAlt,
  '#14284a': lightColors.surfaceAlt,
  '#162238': lightColors.surfaceRaised,
  '#18243d': lightColors.surfaceAlt,
  '#18263f': lightColors.surfaceAlt,
  '#1e293b': lightColors.surfaceRaised,
  '#1e3558': lightColors.surfaceRaised,
  '#1e3a8a': '#dbeafe',
  '#23324d': lightColors.surfaceRaised,
  '#334155': lightColors.surfaceRaised,
  '#1d4ed8': '#bfdbfe',
  '#2563eb': '#bfdbfe',
  '#3b82f6': '#bfdbfe',
  '#ea4335': '#fee2e2',
  'rgba(3, 8, 20, 0.85)': 'rgba(248,250,252,0.9)',
  'rgba(15, 23, 42, 0.6)': 'rgba(15,23,42,0.06)',
  'rgba(15, 23, 42, 0.7)': 'rgba(15,23,42,0.08)',
  'rgba(15, 23, 42, 0.95)': 'rgba(15,23,42,0.12)',
};

const lightTextColors: Record<string, string> = {
  '#000': lightColors.text,
  '#000000': lightColors.text,
  '#64748b': lightColors.textMuted,
  '#8a99ad': '#475569',
  '#94a3b8': '#475569',
  '#cbd5e1': lightColors.textSecondary,
  '#dbeafe': '#1e3a8a',
  '#e2e8f0': lightColors.textSecondary,
  '#f8fafc': lightColors.text,
  '#ffffff': lightColors.text,
  '#1d4ed8': lightColors.accentBlue,
  '#2563eb': lightColors.accentBlue,
  '#3b82f6': lightColors.accentBlue,
  '#60a5fa': lightColors.accentBlue,
  '#22c55e': lightColors.accentGreen,
  '#4ade80': lightColors.accentGreen,
};

const borderColorProperties = new Set([
  'borderColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderRightColor',
  'borderTopColor',
  'borderStartColor',
  'borderEndColor',
]);

function mapStyleColors(value: unknown, styleName: string): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => mapStyleColors(item, styleName));
  }
  if (typeof value !== 'object' || value === null) return value;

  const mapped: Record<string, unknown> = {};
  Object.entries(value).forEach(([property, propertyValue]) => {
    if (typeof propertyValue === 'string') {
      const normalizedColor = propertyValue.toLowerCase();
      if (property === 'backgroundColor') {
        mapped[property] =
          lightBackgroundColors[normalizedColor] ?? propertyValue;
      } else if (borderColorProperties.has(property)) {
        mapped[property] =
          normalizedColor.startsWith('rgba(255, 255, 255') ||
          normalizedColor.startsWith('rgba(255,255,255')
            ? lightColors.borderSubtle
            : lightBackgroundColors[normalizedColor] ?? propertyValue;
      } else if (
        property === 'color' &&
        !/teamFormResultText/i.test(styleName)
      ) {
        mapped[property] = lightTextColors[normalizedColor] ?? propertyValue;
      } else {
        mapped[property] = propertyValue;
      }
    } else {
      mapped[property] = mapStyleColors(propertyValue, styleName);
    }
  });
  return mapped;
}

export function useThemedStyles<T extends Record<string, object>>(baseStyles: T): T {
  const { isDarkMode } = useThemeContext();
  return useMemo(() => {
    if (isDarkMode) return baseStyles;
    const mapped: Record<string, object> = {};
    Object.entries(baseStyles).forEach(([styleName, styleValue]) => {
      mapped[styleName] = mapStyleColors(styleValue, styleName) as object;
    });
    return mapped as T;
  }, [baseStyles, isDarkMode]);
}
