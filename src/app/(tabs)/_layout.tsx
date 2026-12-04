import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs, usePathname } from 'expo-router';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useThemeContext, useThemedStyles } from '../../context/ThemeContext';

export default function TabLayout() {
  const pathname = usePathname();
  const { colors } = useThemeContext();
  const styles = useThemedStyles(baseStyles);

  return (
    <Tabs
      backBehavior="history"
      detachInactiveScreens={false}
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.tabBackground,
          borderTopColor: colors.tabBorder,
          // Altura y padding dinámicos según la plataforma (Web vs Móvil)
          ...Platform.select({
            web: {
              height: 70,
              paddingBottom: 10,
              paddingTop: 10,
              width: '100%',
              maxWidth: 1200,
              alignSelf: 'center',
            },
            default: {
              height: 110,
              paddingBottom: 50,
              paddingTop: 10,
            },
          }),
        },
      }}
    >
      {/* 1. INICIO */}
      <Tabs.Screen
        name="inicio"
        options={{
          title: 'INICIO',
          tabBarButton: ({ onPress }) => {
            // Se activa si la ruta es la raíz '/' o termina en '/inicio'
            const focused = pathname === '/' || pathname.endsWith('/inicio') || pathname === '';

            return (
              <TouchableOpacity
                onPress={onPress}
                style={styles.tabButton}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
              >
                {focused && <View style={[styles.activeBackground, { backgroundColor: colors.tabActiveBackground }]} />}

                <Ionicons
                  name="football-outline"
                  size={22}
                  color={focused ? colors.tabActiveText : colors.tabInactiveText}
                />

                <Text
                  style={[
                    styles.tabText,
                    focused && styles.tabTextActive,
                    focused && { color: colors.tabActiveText },
                  ]}
                >
                  INICIO
                </Text>
              </TouchableOpacity>
            );
          },
        }}
      />

      {/* 2. PARTIDOS */}
      <Tabs.Screen
        name="partidos"
        options={{
          title: 'PARTIDOS',
          tabBarButton: ({ onPress }) => {
            const focused = pathname.endsWith('/partidos');

            return (
              <TouchableOpacity
                onPress={onPress}
                style={styles.tabButton}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
              >
                {focused && <View style={[styles.activeBackground, { backgroundColor: colors.tabActiveBackground }]} />}

                <MaterialCommunityIcons
                  name="soccer-field"
                  size={22}
                  color={focused ? colors.tabActiveText : colors.tabInactiveText}
                />

                <Text
                  style={[
                    styles.tabText,
                    focused && styles.tabTextActive,
                    focused && { color: colors.tabActiveText },
                  ]}
                >
                  PARTIDOS
                </Text>
              </TouchableOpacity>
            );
          },
        }}
      />

      {/* 3. ESTADÍSTICAS */}
      <Tabs.Screen
        name="estadisticas"
        options={{
          title: 'ESTADÍSTICAS',
          tabBarButton: ({ onPress }) => {
            const focused = pathname.endsWith('/estadisticas');

            return (
              <TouchableOpacity
                onPress={onPress}
                style={styles.tabButton}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
              >
                {focused && <View style={[styles.activeBackground, { backgroundColor: colors.tabActiveBackground }]} />}

                <Ionicons
                  name="bar-chart-outline"
                  size={22}
                  color={focused ? colors.tabActiveText : colors.tabInactiveText}
                />

                <Text
                  style={[
                    styles.tabText,
                    focused && styles.tabTextActive,
                    focused && { color: colors.tabActiveText },
                  ]}
                  numberOfLines={1}
                >
                  ESTADÍSTICAS
                </Text>
              </TouchableOpacity>
            );
          },
        }}
      />

      {/* 4. EQUIPOS */}
      <Tabs.Screen
        name="equipos"
        options={{
          title: 'EQUIPOS',
          tabBarButton: ({ onPress }) => {
            const focused = pathname.endsWith('/equipos');

            return (
              <TouchableOpacity
                onPress={onPress}
                style={styles.tabButton}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
              >
                {focused && <View style={[styles.activeBackground, { backgroundColor: colors.tabActiveBackground }]} />}

                <FontAwesome5
                  name="shield-alt"
                  size={19}
                  color={focused ? colors.tabActiveText : colors.tabInactiveText}
                />

                <Text
                  style={[
                    styles.tabText,
                    focused && styles.tabTextActive,
                    focused && { color: colors.tabActiveText },
                  ]}
                >
                  EQUIPOS
                </Text>
              </TouchableOpacity>
            );
          },
        }}
      />

      {/* 5. MÁS */}
      <Tabs.Screen
        name="mas"
        options={{
          title: 'MÁS',
          tabBarButton: ({ onPress }) => {
            const focused = pathname.endsWith('/mas');

            return (
              <TouchableOpacity
                onPress={onPress}
                style={styles.tabButton}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
              >
                {focused && <View style={[styles.activeBackground, { backgroundColor: colors.tabActiveBackground }]} />}

                <Ionicons
                  name="ellipsis-horizontal"
                  size={22}
                  color={focused ? colors.tabActiveText : colors.tabInactiveText}
                />

                <Text
                  style={[
                    styles.tabText,
                    focused && styles.tabTextActive,
                    focused && { color: colors.tabActiveText },
                  ]}
                >
                  MÁS
                </Text>
              </TouchableOpacity>
            );
          },
        }}
      />
    </Tabs>
  );
}

const baseStyles = StyleSheet.create({
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    paddingVertical: 4,
    position: 'relative',
  },

  activeBackground: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 2,
    right: 2,
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },

  tabText: {
    color: '#8a99ad',
    fontSize: 9,
    fontWeight: 'bold',
    marginTop: 4,
    textAlign: 'center',
    zIndex: 1,
  },

  tabTextActive: {
    color: '#0a1527',
    zIndex: 1,
  },
});