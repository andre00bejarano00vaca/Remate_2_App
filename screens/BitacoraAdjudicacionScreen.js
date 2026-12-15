import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  View,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import AppHeader from "../components/AppHeader";
import SideMenu from "../components/SideMenu";
import { getBitacoraAdjudicacion } from "../services/bitacoraService";
import { getAuctionsPaginado } from "../services/auctionService";
import { CattleColors, CattleShadows } from "../styles/colors";
import { isStaffRolId } from "../utils/roles";
import { SESSION_KEYS } from "../utils/loadPanelAccess";

const TIPO_META = {
  LOTE_FINALIZADO: {
    label: "Lote finalizado",
    icon: "✓",
    color: CattleColors.success,
    tint: "rgba(30, 142, 90, 0.12)",
  },
  REMATE_FINALIZADO: {
    label: "Remate finalizado",
    icon: "◆",
    color: CattleColors.primary,
    tint: "rgba(11, 61, 46, 0.10)",
  },
  LOTE_REACTIVADO: {
    label: "Lote reactivado",
    icon: "↺",
    color: CattleColors.warning,
    tint: "rgba(212, 160, 23, 0.14)",
  },
  REMATE_REABIERTO: {
    label: "Remate reabierto",
    icon: "↺",
    color: CattleColors.accent,
    tint: "rgba(201, 162, 39, 0.16)",
  },
};

function metaTipo(tipo) {
  return (
    TIPO_META[tipo] || {
      label: tipo || "Evento",
      icon: "•",
      color: CattleColors.mediumGray,
      tint: CattleColors.lightGray,
    }
  );
}

function formatFecha(fecha) {
  if (!fecha) return "—";
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return String(fecha);
  return d.toLocaleString("es-BO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatBs(value) {
  if (value == null || Number.isNaN(Number(value))) return null;
  return `${Number(value).toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} Bs`;
}

function formatPct(pct) {
  if (pct == null || Number.isNaN(Number(pct))) return null;
  return `${Number(pct).toLocaleString("es-BO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}%`;
}

function etiquetaLote(e) {
  if (e?.loteId == null) return null;
  const num = e.loteNum?.trim();
  const nombre = e.loteNombre?.trim();
  if (num && nombre) return `Lote ${num} · ${nombre}`;
  if (num) return `Lote ${num}`;
  if (nombre) return nombre;
  return `Lote #${e.loteId}`;
}

export default function BitacoraAdjudicacionScreen({ navigation, route }) {
  const remateIdParam = route?.params?.remateId;
  const [events, setEvents] = useState([]);
  const [remates, setRemates] = useState([]);
  const [remateFilter, setRemateFilter] = useState(
    remateIdParam != null ? String(remateIdParam) : ""
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const hasLoadedRef = useRef(false);

  const remateNum = remateFilter ? Number(remateFilter) : undefined;

  const load = useCallback(
    async ({ soft = false } = {}) => {
      if (soft) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const rol = await AsyncStorage.getItem("rol");
        const rolId = rol != null && rol !== "" ? Number(rol) : null;
        const staff = isStaffRolId(rolId);
        setIsStaff(staff);
        if (!staff) {
          setEvents([]);
          setError("Solo personal autorizado puede ver la bitácora.");
          return;
        }

        const [bitacora, auctionsPage] = await Promise.all([
          getBitacoraAdjudicacion({
            remateId: Number.isFinite(remateNum) ? remateNum : undefined,
          }),
          getAuctionsPaginado({ page: 0, size: 100 }).catch(() => null),
        ]);

        setEvents(
          [...bitacora].sort((a, b) => Number(b.id || 0) - Number(a.id || 0))
        );
        const content = Array.isArray(auctionsPage?.content)
          ? auctionsPage.content
          : [];
        setRemates(content);
        hasLoadedRef.current = true;
      } catch (e) {
        setError(e?.message || "No se pudo cargar la bitácora");
        setEvents([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [remateNum]
  );

  useFocusEffect(
    useCallback(() => {
      load({ soft: hasLoadedRef.current });
    }, [load])
  );

  const logout = async () => {
    await AsyncStorage.multiRemove(SESSION_KEYS);
    navigation.reset({ index: 0, routes: [{ name: "Login" }] });
  };

  const chips = useMemo(() => {
    const list = [{ id: "", label: "Todos" }];
    for (const r of remates) {
      if (r?.id == null) continue;
      list.push({
        id: String(r.id),
        label: r.nombre?.trim() || `Remate #${r.id}`,
      });
    }
    return list;
  }, [remates]);

  const renderEvent = ({ item, index }) => {
    const meta = metaTipo(item.tipo);
    const loteLabel = etiquetaLote(item);
    const monto = formatBs(item.montoAdjudicado);
    const comision = formatBs(item.comisionMonto);
    const total = formatBs(item.totalPagar);
    const pct = formatPct(item.comisionPct);
    const isLast = index === events.length - 1;
    const hasMoney =
      item.montoAdjudicado != null ||
      item.totalPagar != null ||
      item.ganadorNombre;

    return (
      <View style={styles.timelineRow}>
        <View style={styles.rail}>
          <View style={[styles.dot, { backgroundColor: meta.color }]}>
            <Text style={styles.dotIcon}>{meta.icon}</Text>
          </View>
          {!isLast ? <View style={styles.line} /> : null}
        </View>

        <View style={[styles.card, CattleShadows.card]}>
          <View style={[styles.badge, { backgroundColor: meta.tint }]}>
            <Text style={[styles.badgeText, { color: meta.color }]}>
              {meta.label}
            </Text>
          </View>

          <Text style={styles.fecha}>{formatFecha(item.fecha)}</Text>

          <Text style={styles.remateName} numberOfLines={2}>
            {item.remateNombre?.trim() ||
              (item.remateId != null ? `Remate #${item.remateId}` : "—")}
          </Text>

          {loteLabel ? <Text style={styles.lote}>{loteLabel}</Text> : null}

          {hasMoney ? (
            <View style={styles.moneyBlock}>
              {item.ganadorNombre ? (
                <View style={styles.moneyRow}>
                  <Text style={styles.moneyLabel}>Ganador</Text>
                  <Text style={styles.moneyValue} numberOfLines={1}>
                    {item.ganadorNombre}
                  </Text>
                </View>
              ) : null}
              {monto ? (
                <View style={styles.moneyRow}>
                  <Text style={styles.moneyLabel}>Adjudicado</Text>
                  <Text style={styles.moneyValue}>{monto}</Text>
                </View>
              ) : null}
              {comision || pct ? (
                <View style={styles.moneyRow}>
                  <Text style={styles.moneyLabel}>
                    Comisión{pct ? ` (${pct})` : ""}
                  </Text>
                  <Text style={styles.moneyValue}>{comision || "—"}</Text>
                </View>
              ) : null}
              {total ? (
                <View style={[styles.moneyRow, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Total a pagar</Text>
                  <Text style={styles.totalValue}>{total}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.footerRow}>
            <Text style={styles.actor}>
              {item.actorUsername?.trim() || "SYSTEM"}
            </Text>
            {item.detalle ? (
              <Text style={styles.detalle} numberOfLines={2}>
                {item.detalle}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <AppHeader
        title="Bitácora"
        onMenu={() => setMenuVisible(true)}
        onLogout={logout}
      />
      <SideMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        isAdmin={isStaff}
      />

      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>Auditoría</Text>
        <Text style={styles.heroTitle}>Bitácora de adjudicación</Text>
        <Text style={styles.heroSub}>
          Cierres, montos congelados y reaperturas — registro inmutable
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
        contentContainerStyle={styles.chipsContent}
      >
        {chips.map((c) => {
          const active = remateFilter === c.id;
          return (
            <TouchableOpacity
              key={c.id || "all"}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setRemateFilter(c.id)}
              activeOpacity={0.85}
            >
              <Text
                style={[styles.chipText, active && styles.chipTextActive]}
                numberOfLines={1}
              >
                {c.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={CattleColors.primary} />
          <Text style={styles.loadingText}>Cargando bitácora…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => load()}>
            <Text style={styles.retryText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(e) => String(e.id)}
          renderItem={renderEvent}
          contentContainerStyle={
            events.length === 0 ? styles.emptyList : styles.list
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load({ soft: true })}
              tintColor={CattleColors.primary}
              colors={[CattleColors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>◇</Text>
              <Text style={styles.emptyTitle}>Sin eventos aún</Text>
              <Text style={styles.emptySub}>
                Al finalizar o reabrir un lote/remate, aparecerán aquí con el
                snapshot de adjudicación.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CattleColors.neutral,
  },
  hero: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: CattleColors.accent,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: CattleColors.primary,
    letterSpacing: -0.3,
  },
  heroSub: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 18,
    color: CattleColors.mediumGray,
  },
  chipsScroll: {
    maxHeight: 48,
    marginBottom: 4,
  },
  chipsContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: CattleColors.white,
    borderWidth: 1,
    borderColor: CattleColors.mediumLightGray,
    marginRight: 8,
    maxWidth: 200,
  },
  chipActive: {
    backgroundColor: CattleColors.primary,
    borderColor: CattleColors.primary,
  },
  chipText: {
    fontSize: 13,
    color: CattleColors.darkGray,
    fontWeight: "500",
  },
  chipTextActive: {
    color: CattleColors.white,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    paddingTop: 8,
  },
  emptyList: {
    flexGrow: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  rail: {
    width: 28,
    alignItems: "center",
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  dotIcon: {
    color: CattleColors.white,
    fontSize: 10,
    fontWeight: "700",
  },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: CattleColors.mediumLightGray,
    marginVertical: 4,
  },
  card: {
    flex: 1,
    backgroundColor: CattleColors.white,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: CattleColors.mediumLightGray,
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  fecha: {
    fontSize: 12,
    color: CattleColors.mediumGray,
    marginBottom: 4,
  },
  remateName: {
    fontSize: 16,
    fontWeight: "600",
    color: CattleColors.charcoal,
  },
  lote: {
    marginTop: 4,
    fontSize: 13,
    color: CattleColors.secondary,
    fontWeight: "500",
  },
  moneyBlock: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: CattleColors.mediumLightGray,
  },
  moneyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
    gap: 8,
  },
  moneyLabel: {
    fontSize: 12,
    color: CattleColors.mediumGray,
    flexShrink: 0,
  },
  moneyValue: {
    fontSize: 13,
    fontWeight: "600",
    color: CattleColors.darkGray,
    textAlign: "right",
    flex: 1,
  },
  totalRow: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: CattleColors.mediumLightGray,
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: CattleColors.primary,
  },
  totalValue: {
    fontSize: 15,
    fontWeight: "700",
    color: CattleColors.accent,
  },
  footerRow: {
    marginTop: 10,
  },
  actor: {
    fontSize: 11,
    fontWeight: "600",
    color: CattleColors.mediumGray,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  detalle: {
    marginTop: 2,
    fontSize: 12,
    color: CattleColors.mediumGray,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  loadingText: {
    marginTop: 12,
    color: CattleColors.mediumGray,
    fontSize: 14,
  },
  errorText: {
    textAlign: "center",
    color: CattleColors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  retryBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: CattleColors.primary,
  },
  retryText: {
    color: CattleColors.white,
    fontWeight: "600",
    fontSize: 14,
  },
  empty: {
    alignItems: "center",
    paddingVertical: 48,
  },
  emptyIcon: {
    fontSize: 36,
    color: CattleColors.accent,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: CattleColors.primary,
    marginBottom: 8,
  },
  emptySub: {
    textAlign: "center",
    fontSize: 13,
    lineHeight: 20,
    color: CattleColors.mediumGray,
    maxWidth: 280,
  },
});
