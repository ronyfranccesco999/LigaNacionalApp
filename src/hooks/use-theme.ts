/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import type { ThemeColor } from '@/constants/theme';
import { useThemeContext } from '../context/ThemeContext';

export function useTheme(): Record<ThemeColor, string> {
  const { colors } = useThemeContext();
  return {
    text: colors.text,
    background: colors.screenBackground,
    backgroundElement: colors.surface,
    backgroundSelected: colors.surfaceRaised,
    textSecondary: colors.textSecondary,
  };
}
