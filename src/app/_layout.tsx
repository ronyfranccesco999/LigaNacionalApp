import '@/global.css';

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  usePathname,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppProvider } from '@/context/AppContext';
import { ThemeContextProvider, useThemeContext } from '@/context/ThemeContext';
import { useWebScrollbars } from '@/hooks/useWebScrollbars';

SplashScreen.preventAutoHideAsync();

function RootNavigation() {
  const { isDarkMode } = useThemeContext();
  const pathname = usePathname();
  useWebScrollbars(pathname);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  return (
    <ThemeProvider value={isDarkMode ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="mi-cuenta" options={{ headerShown: false, animation: 'slide_from_right' }} />
        <Stack.Screen name="login" options={{ headerShown: false, animation: 'slide_from_right' }} />
        <Stack.Screen name="campeones" options={{ headerShown: false, animation: 'slide_from_right' }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppProvider>
      <ThemeContextProvider>
        <RootNavigation />
      </ThemeContextProvider>
    </AppProvider>
  );
}