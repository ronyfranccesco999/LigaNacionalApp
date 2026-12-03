import { useState } from 'react';
import { FlatList, Image, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

// Los 12 equipos oficiales de la Liga Nacional de Honduras (sin datos previos, listos para la API)
const posicionesData = [
  { pos: 1, equipo: 'Real Club Deportivo España', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 2, equipo: 'Club Olimpia Deportivo', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 3, equipo: 'Club Deportivo Marathon', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 4, equipo: 'Asociación Fútbol Club Motagua', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 5, equipo: 'Olancho FC', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 6, equipo: 'Génesis FC', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 7, equipo: 'Club Atlético Independiente', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 8, equipo: 'UPNFM', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 9, equipo: 'Estrella Roja', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 10, equipo: 'Platense Futbol Club', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 11, equipo: 'Club Deportivo Choloma', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
  { pos: 12, equipo: 'Juticalpa Futbol Club', pj: 0, dg: 0, pts: 0, enVivo: false, escudo: '' },
];

export default function PosicionesScreen() {
  const [activeTab, setActiveTab] = useState('POSICIONES');

  const renderItem = ({ item }) => (
    <View style={styles.row}>
      {/* Posición con punto verde si aplica */}
      <View style={styles.posCell}>
        {item.enVivo && <View style={styles.greenDot} />}
        <Text style={styles.posText}>{item.pos}</Text>
      </View>

      {/* Escudo y Nombre del Equipo */}
      <View style={styles.teamCell}>
        {item.escudo ? (
          <Image source={{ uri: item.escudo }} style={styles.shield} />
        ) : (
          <View style={[styles.shield, styles.placeholderShield]} />
        )}
        <Text style={styles.teamName} numberOfLines={2}>{item.equipo}</Text>
      </View>

      {/* Estadísticas: PJ, DG, PTS */}
      <View style={styles.statsRow}>
        <Text style={styles.statText}>{item.pj}</Text>
        <Text style={styles.statText}>{item.dg}</Text>
        <Text style={[styles.statText, styles.ptsText]}>{item.pts}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Cabecera / Logo */}
      <View style={styles.headerContainer}>
        <Text style={styles.subLogoText}>LIGA</Text>
        <Text style={styles.mainLogoText}>HONDUBET</Text>
        <Text style={styles.screenTitle}>POSICIONES</Text>
      </View>

      {/* Pestañas de Navegación */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity 
          style={[styles.tabButton, activeTab === 'CALENDARIO' && styles.activeTab]}
          onPress={() => setActiveTab('CALENDARIO')}
        >
          <Text style={[styles.tabText, activeTab === 'CALENDARIO' && styles.activeTabText]}>CALENDARIO</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.tabButton, activeTab === 'POSICIONES' && styles.activeTab]}
          onPress={() => setActiveTab('POSICIONES')}
        >
          <Text style={[styles.tabText, activeTab === 'POSICIONES' && styles.activeTabText]}>POSICIONES</Text>
          <View style={styles.liveBadge}>
            <View style={styles.greenDotSmall} />
            <Text style={styles.liveBadgeText}>EN VIVO</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Contenedor principal de la tabla */}
      <View style={styles.tableContainer}>
        <View style={styles.liveIndicatorRow}>
          <View style={styles.greenDot} />
          <Text style={styles.liveIndicatorText}>tabla en vivo</Text>
        </View>

        {/* Cabecera de la tabla */}
        <View style={styles.tableHeader}>
          <Text style={[styles.headerCol, { width: 50, textAlign: 'center' }]}>Pos</Text>
          <Text style={[styles.headerCol, { flex: 1, paddingLeft: 10 }]}>Equipo</Text>
          <View style={styles.statsHeaderRow}>
            <Text style={styles.headerColStat}>PJ</Text>
            <Text style={styles.headerColStat}>DG</Text>
            <Text style={styles.headerColStat}>PTS</Text>
          </View>
        </View>

        {/* Lista de equipos */}
        <FlatList
          data={posicionesData}
          keyExtractor={(item) => item.pos.toString()}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A1527',
    paddingTop: 10,
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 15,
  },
  subLogoText: {
    color: '#00D2FF',
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  mainLogoText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  screenTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: 'bold',
    marginTop: 4,
    letterSpacing: 1,
  },
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 15,
    gap: 10,
  },
  tabButton: {
    flex: 1,
    backgroundColor: '#10223E',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#1D3557',
  },
  activeTab: {
    backgroundColor: '#1D4ED8',
    borderColor: '#3B82F6',
  },
  tabText: {
    color: '#8A99AD',
    fontWeight: 'bold',
    fontSize: 13,
  },
  activeTabText: {
    color: '#FFFFFF',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  greenDotSmall: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#00FF66',
    marginRight: 4,
  },
  liveBadgeText: {
    color: '#00FF66',
    fontSize: 9,
    fontWeight: 'bold',
  },
  tableContainer: {
    flex: 1,
    backgroundColor: '#0E1C33',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 12,
    paddingTop: 12,
    borderWidth: 1,
    borderColor: '#1B3152',
  },
  liveIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingLeft: 4,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#00FF66',
    marginRight: 6,
  },
  liveIndicatorText: {
    color: '#00FF66',
    fontSize: 14,
    fontWeight: '600',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#091323',
    paddingVertical: 10,
    borderRadius: 6,
    marginBottom: 4,
    alignItems: 'center',
  },
  headerCol: {
    color: '#7B8DAB',
    fontSize: 12,
    fontWeight: 'bold',
  },
  statsHeaderRow: {
    flexDirection: 'row',
    width: 140,
    justifyContent: 'space-around',
    paddingRight: 10,
  },
  headerColStat: {
    color: '#7B8DAB',
    fontSize: 12,
    fontWeight: 'bold',
    width: 35,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    backgroundColor: '#12233D',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#193054',
    alignItems: 'center',
    borderRadius: 4,
    marginBottom: 4,
  },
  posCell: {
    width: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  teamCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
  },
  shield: {
    width: 24,
    height: 24,
    resizeMode: 'contain',
    marginRight: 10,
  },
  placeholderShield: {
    backgroundColor: '#1B3152',
    borderRadius: 12,
  },
  teamName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  statsRow: {
    flexDirection: 'row',
    width: 140,
    justifyContent: 'space-around',
    paddingRight: 10,
  },
  statText: {
    color: '#C2D1E6',
    fontSize: 14,
    fontWeight: '600',
    width: 35,
    textAlign: 'center',
  },
  ptsText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
});