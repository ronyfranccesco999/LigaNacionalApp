import '@/global.css';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppProvider } from '@/context/AppContext';
import { ThemeContextProvider, useThemeContext } from '@/context/ThemeContext';

SplashScreen.preventAutoHideAsync();

function RootNavigation() {
  const { isDarkMode } = useThemeContext();

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light';

    const scrollableSelector = 'div[class*="r-overflowY"]';
    const proximityThreshold = 48;
    let activeScrollable: HTMLElement | null = null;
    let draggedScrollable: HTMLElement | null = null;

    const findScrollable = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>(scrollableSelector);
    };

    const isNearScrollbar = (
      scrollable: HTMLElement,
      clientX: number,
      clientY: number,
    ): boolean => {
      const bounds = scrollable.getBoundingClientRect();
      const distanceFromRight = bounds.right - clientX;
      return (
        distanceFromRight >= 0 &&
        distanceFromRight <= proximityThreshold &&
        clientY >= bounds.top &&
        clientY <= bounds.bottom
      );
    };

    const setActiveScrollable = (scrollable: HTMLElement | null) => {
      if (activeScrollable === scrollable) return;
      activeScrollable?.removeAttribute('data-scrollbar-near');
      activeScrollable = scrollable;
      activeScrollable?.setAttribute('data-scrollbar-near', 'true');
    };

    const handleMouseMove = (event: MouseEvent) => {
      const scrollable = draggedScrollable ?? findScrollable(event.target);
      if (
        scrollable &&
        (scrollable === draggedScrollable ||
          isNearScrollbar(scrollable, event.clientX, event.clientY))
      ) {
        setActiveScrollable(scrollable);
      } else {
        setActiveScrollable(null);
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      const scrollable = findScrollable(event.target);
      if (scrollable && isNearScrollbar(scrollable, event.clientX, event.clientY)) {
        draggedScrollable = scrollable;
        setActiveScrollable(scrollable);
      }
    };

    const handleMouseUp = (event: MouseEvent) => {
      const scrollable = findScrollable(event.target) ?? draggedScrollable;
      draggedScrollable = null;
      setActiveScrollable(
        scrollable && isNearScrollbar(scrollable, event.clientX, event.clientY)
          ? scrollable
          : null,
      );
    };

    const clearActiveScrollable = () => {
      draggedScrollable = null;
      setActiveScrollable(null);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mouseleave', clearActiveScrollable);
    window.addEventListener('blur', clearActiveScrollable);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', clearActiveScrollable);
      window.removeEventListener('blur', clearActiveScrollable);
      activeScrollable?.removeAttribute('data-scrollbar-near');
    };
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